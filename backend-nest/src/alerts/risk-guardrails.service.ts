import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AccountEntity } from '../account/account.entity';
import { PositionEntity } from '../mt5/position.entity';
import { TradeEntity } from '../mt5/trade.entity';
import { AlertsService } from './alerts.service';
import { AlertSeverity, AlertType } from './alert.entity';
import { RedisSecurityService } from '../common/security/redis-security.service';
import { EconomicEvent, EconomicEventImpact } from '../economic-calendar/entities/economic-event.entity';
import {
    computePlannedRiskUsd,
    getDateKeyInTimezone,
    normalizePrice,
    normalizeSide,
    PositionModificationEvent,
} from '../mt5/trade-lifecycle-tracker.service';

export interface LiveGuardrailInput {
    account: AccountEntity;
    positions: PositionEntity[];
    eventsByTicket: Map<string, PositionModificationEvent[]>;
    newlyOpenedTickets: string[];
    now?: Date;
}

@Injectable()
export class RiskGuardrailsService {
    private readonly logger = new Logger(RiskGuardrailsService.name);
    private readonly memDedup = new Map<string, number>();

    constructor(
        private readonly alertsService: AlertsService,
        @Optional() private readonly redisSecurity?: RedisSecurityService,
        @Optional()
        @InjectRepository(EconomicEvent)
        private readonly economicEventRepo?: Repository<EconomicEvent>,
        @Optional()
        @InjectRepository(TradeEntity)
        private readonly tradeRepo?: Repository<TradeEntity>,
        @Optional() private readonly eventEmitter?: EventEmitter2,
    ) {}

    private async acquireDedup(key: string, ttlMs: number): Promise<boolean> {
        const now = Date.now();
        const cached = this.memDedup.get(key);
        if (cached && cached > now) return false;
        this.memDedup.set(key, now + ttlMs);

        if (this.redisSecurity) {
            try {
                return await this.redisSecurity.setIfAbsent(`guardrail:${key}`, '1', ttlMs);
            } catch {
                return true;
            }
        }
        return true;
    }

    private resolveUtcSession(date: Date): 'ASIA' | 'LONDON' | 'NY' {
        const h = date.getUTCHours();
        if (h >= 0 && h < 7) return 'ASIA';
        if (h >= 7 && h < 13) return 'LONDON';
        return 'NY';
    }

    async evaluateLiveGuardrails(input: LiveGuardrailInput): Promise<number> {
        const { account, positions, eventsByTicket, newlyOpenedTickets } = input;
        const now = input.now || new Date();
        if (!account?.userId) return 0;

        const userId = account.userId;
        const rules = account.propFirmRules || {};
        const dateKey = getDateKeyInTimezone(now, account.dayResetTimezone);
        let createdCount = 0;

        // 1. Live SL Widened / Removed & Martingale Scale-In Events
        for (const pos of positions) {
            const ticket = String(pos.ticket || '');
            const events = eventsByTicket.get(ticket) || [];

            for (const ev of events) {
                if (ev.classification === 'SL_WIDENED' || ev.classification === 'SL_REMOVED') {
                    const ok = await this.acquireDedup(
                        `sl_breach:${account.id}:${ticket}:${ev.classification}:${Math.floor(now.getTime() / 60_000)}`,
                        30 * 60_000,
                    );
                    if (ok) {
                        const isRemoved = ev.classification === 'SL_REMOVED';
                        await this.alertsService.create(userId, {
                            type: AlertType.DISCIPLINE,
                            severity: AlertSeverity.CRITICAL,
                            title: isRemoved
                                ? `Stop Loss Removido em ${pos.symbol}`
                                : `Stop Loss Alargado em ${pos.symbol}`,
                            description: isRemoved
                                ? `O Stop Loss da posição #${ticket} (${pos.symbol}) foi removido (anterior: ${ev.from}). Operar sem proteção após abrir o trade aumenta severamente o risco de perda catastrófica.`
                                : `O Stop Loss da posição #${ticket} (${pos.symbol}) foi afastado de ${ev.from} para ${ev.to} enquanto o trade estava em curso (PnL: $${Number(pos.profit || 0).toFixed(2)}).`,
                            metadata: {
                                accountId: account.id,
                                ticket,
                                symbol: pos.symbol,
                                patternCode: isRemoved ? 'sl_removed' : 'sl_widened',
                                fromSl: ev.from,
                                toSl: ev.to,
                                unrealizedPnl: pos.profit,
                            },
                        });
                        this.eventEmitter?.emit('guardrail.triggered', {
                            userId,
                            accountId: account.id,
                            accountName: account.name || account.mt5Id || 'Principal',
                            ticket,
                            symbol: pos.symbol,
                            patternCode: isRemoved ? 'sl_removed' : 'sl_widened',
                            fromSl: ev.from,
                            toSl: ev.to,
                            unrealizedPnl: Number(pos.profit || 0),
                        });
                        createdCount++;
                    }
                } else if (ev.classification === 'SCALE_IN_LOSS') {
                    const ok = await this.acquireDedup(
                        `scale_in_loss:${account.id}:${ticket}`,
                        60 * 60_000,
                    );
                    if (ok) {
                        await this.alertsService.create(userId, {
                            type: AlertType.RISK,
                            severity: AlertSeverity.CRITICAL,
                            title: `Aumento de Lote em Prejuízo (${pos.symbol})`,
                            description: `O volume da posição #${ticket} aumentou de ${ev.from} para ${ev.to} lotes enquanto estava negativa ($${Number(pos.profit || 0).toFixed(2)}). Padrão clássico de Martingale / Averaging Down.`,
                            metadata: {
                                accountId: account.id,
                                ticket,
                                symbol: pos.symbol,
                                patternCode: 'martingale_scale_in',
                                fromVolume: ev.from,
                                toVolume: ev.to,
                            },
                        });
                        createdCount++;
                    }
                }
            }

            // 2. Open position WITHOUT Stop Loss (default enabled with 60s grace unless explicitly false)
            const requireSl = rules.requireStopLoss !== false;
            const graceSec = Number.isFinite(Number(rules.noSlGraceSec))
                ? Math.max(0, Number(rules.noSlGraceSec))
                : 60;
            const hasSl = normalizePrice(pos.sl) !== null;
            const ageSec = pos.openTime ? (now.getTime() - new Date(pos.openTime).getTime()) / 1000 : 0;

            if (requireSl && !hasSl && ageSec >= graceSec) {
                const ok = await this.acquireDedup(`no_sl:${account.id}:${ticket}`, 12 * 60 * 60_000);
                if (ok) {
                    await this.alertsService.create(userId, {
                        type: AlertType.RISK,
                        severity: AlertSeverity.WARNING,
                        title: `Posição sem Stop Loss (${pos.symbol})`,
                        description: `A posição #${ticket} em ${pos.symbol} (${pos.volume} lotes) está aberta há mais de ${Math.round(ageSec)}s sem Stop Loss definido.`,
                        metadata: {
                            accountId: account.id,
                            ticket,
                            symbol: pos.symbol,
                            patternCode: 'open_position_no_sl',
                            volume: pos.volume,
                        },
                    });
                    createdCount++;
                }
            }

            // 3. Planned risk % above maxRiskPerTradePct
            const maxRiskPct = Number(rules.maxRiskPerTradePct);
            const balanceBase = Number(pos.balanceAtOpen || account.balance || 0);
            if (Number.isFinite(maxRiskPct) && maxRiskPct > 0 && hasSl && balanceBase > 0) {
                const riskUsd = computePlannedRiskUsd({
                    openPrice: pos.openPrice,
                    initialSl: normalizePrice(pos.initialSl) ?? normalizePrice(pos.sl),
                    volume: pos.volume,
                    symbol: pos.symbol,
                    specs: pos.symbolSpecs,
                });
                if (riskUsd !== null) {
                    const riskPct = (riskUsd / balanceBase) * 100;
                    if (riskPct > maxRiskPct + 0.05) {
                        const ok = await this.acquireDedup(`risk_exceeded:${account.id}:${ticket}`, 12 * 60 * 60_000);
                        if (ok) {
                            await this.alertsService.create(userId, {
                                type: AlertType.RISK,
                                severity: riskPct >= maxRiskPct * 1.5 ? AlertSeverity.CRITICAL : AlertSeverity.WARNING,
                                title: `Risco Acima do Plano em ${pos.symbol} (${riskPct.toFixed(2)}%)`,
                                description: `A posição #${ticket} arrisca ~$${riskUsd.toFixed(2)} (${riskPct.toFixed(2)}% do saldo), ultrapassando o limite configurado de ${maxRiskPct}% por operação.`,
                                metadata: {
                                    accountId: account.id,
                                    ticket,
                                    symbol: pos.symbol,
                                    patternCode: 'risk_exceeded_plan',
                                    plannedRiskUsd: riskUsd,
                                    plannedRiskPct: Number(riskPct.toFixed(2)),
                                    maxRiskPerTradePct: maxRiskPct,
                                },
                            });
                            createdCount++;
                        }
                    }
                }
            }

            // 4. Context checks on newly opened positions (Allowed Symbols / Sessions / News Blackout / Multi-entry Martingale)
            if (newlyOpenedTickets.includes(ticket)) {
                const sameSideNegative = positions.some(
                    (other) =>
                        String(other.ticket) !== ticket &&
                        other.symbol === pos.symbol &&
                        normalizeSide(other.type) === normalizeSide(pos.type) &&
                        Number(other.profit || 0) < 0,
                );
                if (sameSideNegative) {
                    const ok = await this.acquireDedup(`multi_entry_loss:${account.id}:${ticket}`, 6 * 60 * 60_000);
                    if (ok) {
                        await this.alertsService.create(userId, {
                            type: AlertType.RISK,
                            severity: AlertSeverity.CRITICAL,
                            title: `Nova Entrada Contra Prejuízo em ${pos.symbol}`,
                            description: `Abriu a posição #${ticket} na mesma direção de outra posição já negativa em ${pos.symbol} (Averaging Down).`,
                            metadata: {
                                accountId: account.id,
                                ticket,
                                symbol: pos.symbol,
                                patternCode: 'martingale_scale_in',
                            },
                        });
                        createdCount++;
                    }
                }

                if (Array.isArray(rules.allowedSymbols) && rules.allowedSymbols.length > 0) {
                    const cleanSym = String(pos.symbol || '').toUpperCase();
                    const allowed = rules.allowedSymbols.some((s: string) =>
                        cleanSym.includes(String(s || '').trim().toUpperCase()),
                    );
                    if (!allowed) {
                        const ok = await this.acquireDedup(`symbol_rule:${account.id}:${ticket}`, 12 * 60 * 60_000);
                        if (ok) {
                            await this.alertsService.create(userId, {
                                type: AlertType.DISCIPLINE,
                                severity: AlertSeverity.WARNING,
                                title: `Ativo Fora do Plano (${pos.symbol})`,
                                description: `A operação #${ticket} foi aberta em ${pos.symbol}, fora da lista de ativos autorizados (${rules.allowedSymbols.join(', ')}).`,
                                metadata: {
                                    accountId: account.id,
                                    ticket,
                                    symbol: pos.symbol,
                                    patternCode: 'symbol_outside_plan',
                                },
                            });
                            createdCount++;
                        }
                    }
                }

                if (Array.isArray(rules.allowedSessions) && rules.allowedSessions.length > 0) {
                    const currentSession = this.resolveUtcSession(pos.openTime || now);
                    const normalizedAllowed = rules.allowedSessions.map((s: string) => String(s || '').toUpperCase());
                    if (!normalizedAllowed.includes(currentSession)) {
                        const ok = await this.acquireDedup(`session_rule:${account.id}:${ticket}`, 12 * 60 * 60_000);
                        if (ok) {
                            await this.alertsService.create(userId, {
                                type: AlertType.DISCIPLINE,
                                severity: AlertSeverity.WARNING,
                                title: `Operação Fora da Sessão (${currentSession})`,
                                description: `A posição #${ticket} (${pos.symbol}) foi aberta na sessão ${currentSession}, fora das sessões permitidas (${normalizedAllowed.join(', ')}).`,
                                metadata: {
                                    accountId: account.id,
                                    ticket,
                                    symbol: pos.symbol,
                                    patternCode: 'session_outside_plan',
                                    session: currentSession,
                                },
                            });
                            createdCount++;
                        }
                    }
                }

                const blackoutMin = Number(rules.newsBlackoutMinutes);
                if (this.economicEventRepo && Number.isFinite(blackoutMin) && blackoutMin > 0) {
                    const openMs = (pos.openTime ? new Date(pos.openTime) : now).getTime();
                    const windowStart = new Date(openMs - blackoutMin * 60_000);
                    const windowEnd = new Date(openMs + blackoutMin * 60_000);
                    const highImpact = await this.economicEventRepo
                        .findOne({
                            where: {
                                impact: EconomicEventImpact.HIGH,
                                eventDate: Between(windowStart, windowEnd),
                            },
                        })
                        .catch(() => null);
                    if (highImpact) {
                        const ok = await this.acquireDedup(`news_blackout:${account.id}:${ticket}`, 12 * 60 * 60_000);
                        if (ok) {
                            await this.alertsService.create(userId, {
                                type: AlertType.RISK,
                                severity: AlertSeverity.WARNING,
                                title: `Trade em Janela de Notícia HIGH (${highImpact.title})`,
                                description: `Abriu #${ticket} (${pos.symbol}) dentro da janela de bloqueio (±${blackoutMin} min) do evento ${highImpact.title} (${highImpact.currency}).`,
                                metadata: {
                                    accountId: account.id,
                                    ticket,
                                    symbol: pos.symbol,
                                    patternCode: 'news_blackout_violation',
                                    eventTitle: highImpact.title,
                                    eventCurrency: highImpact.currency,
                                },
                            });
                            this.eventEmitter?.emit('guardrail.triggered', {
                                userId,
                                accountId: account.id,
                                accountName: account.name || account.mt5Id || 'Principal',
                                ticket,
                                symbol: pos.symbol,
                                patternCode: 'news_blackout_violation',
                                eventTitle: highImpact.title,
                                eventCurrency: String(highImpact.currency || 'USD').toUpperCase(),
                                eventTime:
                                    new Date(highImpact.eventDate).toLocaleTimeString('pt-PT', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                        timeZone: 'UTC',
                                    }) + ' UTC',
                            });
                            createdCount++;
                        }
                    }
                }
            }
        }

        // 5. Max Open Positions rule
        const maxOpenPos = Number(rules.maxOpenPositions);
        if (Number.isFinite(maxOpenPos) && maxOpenPos > 0 && positions.length > maxOpenPos) {
            const ok = await this.acquireDedup(`max_open_pos:${account.id}:${dateKey}`, 60 * 60_000);
            if (ok) {
                await this.alertsService.create(userId, {
                    type: AlertType.RISK,
                    severity: AlertSeverity.WARNING,
                    title: `Limite de Posições Simultâneas Excedido (${positions.length}/${maxOpenPos})`,
                    description: `Existem ${positions.length} posições abertas na conta ${account.name}, acima do limite configurado de ${maxOpenPos}.`,
                    metadata: {
                        accountId: account.id,
                        patternCode: 'max_open_positions_exceeded',
                        openCount: positions.length,
                        limit: maxOpenPos,
                    },
                });
                createdCount++;
            }
        }

        // 6. Daily Loss Threshold (75% WARNING / 90% CRITICAL) using dayStartEquity
        const dailyLimit = Number(rules.dailyLossLimit);
        const dayAnchor = Number(account.dayStartEquity ?? account.dayStartBalance ?? account.balance ?? 0);
        const currentEquity = Number(account.equity ?? account.balance ?? 0);
        if (Number.isFinite(dailyLimit) && dailyLimit > 0 && dayAnchor > 0) {
            const dailyLoss = Math.max(0, dayAnchor - currentEquity);
            const usagePct = (dailyLoss / dailyLimit) * 100;
            if (usagePct >= 75) {
                const band = usagePct >= 90 ? '90' : '75';
                const ok = await this.acquireDedup(`daily_dd:${account.id}:${dateKey}:${band}`, 18 * 60 * 60_000);
                if (ok) {
                    await this.alertsService.create(userId, {
                        type: AlertType.RISK,
                        severity: usagePct >= 90 ? AlertSeverity.CRITICAL : AlertSeverity.WARNING,
                        title:
                            usagePct >= 90
                                ? `CRÍTICO: ${usagePct.toFixed(0)}% do Limite de Perda Diária Atingido`
                                : `Atenção: ${usagePct.toFixed(0)}% do Limite de Perda Diária Usado`,
                        description: `A conta ${account.name} acumula -$${dailyLoss.toFixed(2)} hoje face ao limite diário de $${dailyLimit.toFixed(2)} (âncora diária: $${dayAnchor.toFixed(2)}).`,
                        metadata: {
                            accountId: account.id,
                            patternCode: 'daily_loss_threshold',
                            dailyLoss: Number(dailyLoss.toFixed(2)),
                            dailyLimit,
                            usagePct: Number(usagePct.toFixed(1)),
                        },
                    });
                    createdCount++;
                }
            }
        }

        // 7. Max Drawdown Threshold respecting drawdownMode (STATIC | TRAILING_BALANCE | TRAILING_EQUITY)
        const maxDdLimit = Number(rules.maxDrawdown);
        if (Number.isFinite(maxDdLimit) && maxDdLimit > 0) {
            const mode = account.drawdownMode || 'STATIC';
            const anchor =
                mode === 'TRAILING_EQUITY'
                    ? Number(account.highWaterMarkEquity || account.initialBalance || account.balance || 0)
                    : mode === 'TRAILING_BALANCE'
                      ? Math.max(Number(account.initialBalance || 0), Number(account.balance || 0))
                      : Number(account.initialBalance || account.dayStartBalance || account.balance || 0);
            if (anchor > 0) {
                const totalDd = Math.max(0, anchor - currentEquity);
                const ddPct = (totalDd / maxDdLimit) * 100;
                if (ddPct >= 75) {
                    const band = ddPct >= 90 ? '90' : '75';
                    const ok = await this.acquireDedup(`max_dd:${account.id}:${dateKey}:${band}`, 18 * 60 * 60_000);
                    if (ok) {
                        await this.alertsService.create(userId, {
                            type: AlertType.RISK,
                            severity: ddPct >= 90 ? AlertSeverity.CRITICAL : AlertSeverity.WARNING,
                            title:
                                ddPct >= 90
                                    ? `CRÍTICO: Drawdown Máximo em ${ddPct.toFixed(0)}% (${mode})`
                                    : `Alerta de Drawdown Máximo em ${ddPct.toFixed(0)}%`,
                            description: `Drawdown atual de -$${totalDd.toFixed(2)} contra o limite de $${maxDdLimit.toFixed(2)} (referência ${mode}: $${anchor.toFixed(2)}).`,
                            metadata: {
                                accountId: account.id,
                                patternCode: 'max_drawdown_threshold',
                                drawdownUsd: Number(totalDd.toFixed(2)),
                                maxDrawdown: maxDdLimit,
                                drawdownMode: mode,
                                usagePct: Number(ddPct.toFixed(1)),
                            },
                        });
                        createdCount++;
                    }
                }
            }
        }

        return createdCount;
    }

    async evaluateClosedTradesGuardrails(
        account: AccountEntity,
        closedTrades: TradeEntity[],
    ): Promise<number> {
        if (!account?.userId || !closedTrades || closedTrades.length === 0) return 0;
        const userId = account.userId;
        const rules = account.propFirmRules || {};
        let createdCount = 0;

        for (const trade of closedTrades) {
            const lifecycle = trade.qualityFlags?.lifecycle;
            const exitEff = typeof lifecycle?.exitEfficiencyPct === 'number' ? lifecycle.exitEfficiencyPct : null;
            const mfe = trade.mfe !== null && trade.mfe !== undefined ? Number(trade.mfe) : null;
            const plannedRisk = trade.plannedRiskUsd !== null && trade.plannedRiskUsd !== undefined ? Number(trade.plannedRiskUsd) : null;

            // 8. Profit giveback / premature manual exit
            if (
                trade.closeReason === 'MANUAL' &&
                mfe !== null &&
                mfe > 0 &&
                exitEff !== null &&
                exitEff < 35 &&
                (plannedRisk === null || mfe >= plannedRisk * 1.5)
            ) {
                const ok = await this.acquireDedup(`giveback:${account.id}:${trade.ticket || trade.id}`, 24 * 60 * 60_000);
                if (ok) {
                    await this.alertsService.create(userId, {
                        type: AlertType.COACHING,
                        severity: AlertSeverity.INFO,
                        title: `Devolução de Lucro em ${trade.symbol} (Eficiência ${exitEff}%)`,
                        description: `O trade #${trade.ticket || trade.id} atingiu +$${mfe.toFixed(2)} de lucro flutuante (MFE), mas fechou manualmente em $${Number(trade.netPnl ?? trade.profit ?? 0).toFixed(2)}.`,
                        tradeId: trade.id,
                        metadata: {
                            accountId: account.id,
                            patternCode: 'profit_giveback',
                            mfe,
                            netPnl: trade.netPnl ?? trade.profit,
                            exitEfficiencyPct: exitEff,
                        },
                    });
                    createdCount++;
                }
            }
        }

        // Max trades per day check
        const maxTradesPerDay = Number(rules.maxTradesPerDay);
        if (this.tradeRepo && Number.isFinite(maxTradesPerDay) && maxTradesPerDay > 0) {
            const now = new Date();
            const startOfDay = new Date(now);
            startOfDay.setUTCHours(0, 0, 0, 0);
            const todayCount = await this.tradeRepo
                .createQueryBuilder('t')
                .where('t.account_id = :accountId', { accountId: account.id })
                .andWhere('t.open_time >= :startOfDay', { startOfDay })
                .getCount()
                .catch(() => 0);

            if (todayCount > maxTradesPerDay) {
                const dateKey = getDateKeyInTimezone(now, account.dayResetTimezone);
                const ok = await this.acquireDedup(`max_trades_day:${account.id}:${dateKey}`, 18 * 60 * 60_000);
                if (ok) {
                    await this.alertsService.create(userId, {
                        type: AlertType.DISCIPLINE,
                        severity: AlertSeverity.WARNING,
                        title: `Limite Diário de Operações Excedido (${todayCount}/${maxTradesPerDay})`,
                        description: `Realizou ${todayCount} operações hoje na conta ${account.name}, ultrapassando o teto diário de ${maxTradesPerDay} (risco de overtrading).`,
                        metadata: {
                            accountId: account.id,
                            patternCode: 'max_trades_per_day_exceeded',
                            todayCount,
                            maxTradesPerDay,
                        },
                    });
                    createdCount++;
                }
            }
        }

        return createdCount;
    }
}
