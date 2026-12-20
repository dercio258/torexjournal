import { Injectable, Logger, Optional } from '@nestjs/common';
import { AccountEntity } from '../account/account.entity';
import { PositionEntity } from './position.entity';
import { TradeEntity } from './trade.entity';
import { RedisSecurityService } from '../common/security/redis-security.service';

export interface PositionModificationEvent {
    at: string;
    field: 'sl' | 'tp' | 'volume';
    from: number | null;
    to: number | null;
    marketPrice?: number | null;
    unrealizedPnl?: number | null;
    classification?: string;
}

export interface SymbolSpecSnapshot {
    contractSize?: number;
    tickValue?: number;
    tickSize?: number;
    point?: number;
    digits?: number;
}

export interface StashedPositionLifecycle {
    ticket: string;
    symbol: string;
    type: string;
    openPrice: number;
    initialSl: number | null;
    initialTp: number | null;
    finalSl: number | null;
    finalTp: number | null;
    initialVolume: number | null;
    balanceAtOpen: number | null;
    equityAtOpen: number | null;
    mfe: number | null;
    mae: number | null;
    mfePrice: number | null;
    maePrice: number | null;
    modifications: PositionModificationEvent[];
    symbolSpecs: SymbolSpecSnapshot | null;
    stashedAt: string;
}

export interface TradeLifecycleSummary {
    initialSl: number | null;
    initialTp: number | null;
    finalSl: number | null;
    finalTp: number | null;
    slMovedCount: number;
    slWidenedCount: number;
    slRemoved: boolean;
    movedToBreakevenAt: string | null;
    tpExtendedCount: number;
    partialClosesCount: number;
    scaledInAgainstLoss: boolean;
    exitEfficiencyPct: number | null;
    modifications: PositionModificationEvent[];
    disciplineChecks: {
        usedSl: boolean;
        respectedSl: boolean;
        withinRiskLimit: boolean | null;
        noMartingale: boolean;
    };
}

const EPSILON = 1e-6;
const STASH_TTL_MS = 24 * 60 * 60 * 1000;

export function normalizeSide(rawType?: string | null): 'BUY' | 'SELL' {
    const upper = String(rawType || '').toUpperCase();
    return upper.includes('SELL') || upper === '1' ? 'SELL' : 'BUY';
}

export function normalizePrice(val: any): number | null {
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? n : null;
}

export function classifySlChange(
    side: 'BUY' | 'SELL',
    openPrice: number,
    fromSl: number | null,
    toSl: number | null,
): string | null {
    if (fromSl === null && toSl === null) return null;
    if (fromSl !== null && toSl !== null && Math.abs(fromSl - toSl) < EPSILON) return null;

    if (fromSl === null && toSl !== null) return 'SL_SET';
    if (fromSl !== null && toSl === null) return 'SL_REMOVED';

    // Both present and different
    const f = fromSl!;
    const t = toSl!;
    if (side === 'BUY') {
        if (t < f - EPSILON) return 'SL_WIDENED';
        if (openPrice > 0 && t >= openPrice - EPSILON && f < openPrice - EPSILON) return 'SL_MOVED_TO_BE';
        if (openPrice > 0 && t > openPrice + EPSILON) return 'SL_TRAILED_PROFIT';
        return 'SL_TIGHTENED';
    } else {
        if (t > f + EPSILON) return 'SL_WIDENED';
        if (openPrice > 0 && t <= openPrice + EPSILON && f > openPrice + EPSILON) return 'SL_MOVED_TO_BE';
        if (openPrice > 0 && t < openPrice - EPSILON) return 'SL_TRAILED_PROFIT';
        return 'SL_TIGHTENED';
    }
}

export function classifyTpChange(
    side: 'BUY' | 'SELL',
    fromTp: number | null,
    toTp: number | null,
): string | null {
    if (fromTp === null && toTp === null) return null;
    if (fromTp !== null && toTp !== null && Math.abs(fromTp - toTp) < EPSILON) return null;
    if (fromTp === null && toTp !== null) return 'TP_SET';
    if (fromTp !== null && toTp === null) return 'TP_REMOVED';
    const f = fromTp!;
    const t = toTp!;
    if (side === 'BUY') {
        return t > f + EPSILON ? 'TP_EXTENDED' : 'TP_REDUCED';
    }
    return t < f - EPSILON ? 'TP_EXTENDED' : 'TP_REDUCED';
}

export function classifyVolumeChange(
    fromVol: number | null,
    toVol: number | null,
    unrealizedPnl?: number | null,
): string | null {
    if (fromVol === null || toVol === null) return null;
    if (Math.abs(fromVol - toVol) < 0.0001) return null;
    if (toVol < fromVol) return 'PARTIAL_CLOSE';
    return typeof unrealizedPnl === 'number' && unrealizedPnl < 0
        ? 'SCALE_IN_LOSS'
        : 'SCALE_IN_PROFIT';
}

export function computePlannedRiskUsd(params: {
    openPrice?: number | null;
    initialSl?: number | null;
    volume?: number | null;
    symbol?: string | null;
    specs?: SymbolSpecSnapshot | null;
}): number | null {
    const open = normalizePrice(params.openPrice);
    const sl = normalizePrice(params.initialSl);
    const vol = Number(params.volume);
    if (!open || !sl || !Number.isFinite(vol) || vol <= 0) return null;

    const distance = Math.abs(open - sl);
    if (distance <= EPSILON) return null;

    const specs = params.specs;
    if (
        specs &&
        typeof specs.tickValue === 'number' &&
        specs.tickValue > 0 &&
        typeof specs.tickSize === 'number' &&
        specs.tickSize > 0
    ) {
        const ticks = distance / specs.tickSize;
        const usd = ticks * specs.tickValue * vol;
        return Number.isFinite(usd) && usd > 0 ? Number(usd.toFixed(2)) : null;
    }

    if (specs && typeof specs.contractSize === 'number' && specs.contractSize > 0) {
        const rawUsd = distance * specs.contractSize * vol;
        const sym = String(params.symbol || '').toUpperCase();
        const converted = sym.endsWith('JPY') && open > 1 ? rawUsd / open : rawUsd;
        return Number.isFinite(converted) && converted > 0 ? Number(converted.toFixed(2)) : null;
    }

    // Institutional fallback by asset class when symbol_info was not sent (legacy EAs / CSV)
    const sym = String(params.symbol || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    let contractSize = 100_000;
    if (sym.includes('XAU') || sym.includes('GOLD')) {
        contractSize = 100;
    } else if (sym.includes('XAG') || sym.includes('SILVER')) {
        contractSize = 5_000;
    } else if (
        sym.includes('US30') ||
        sym.includes('NAS100') ||
        sym.includes('USTEC') ||
        sym.includes('SPX') ||
        sym.includes('US500') ||
        sym.includes('GER40') ||
        sym.includes('DAX') ||
        sym.includes('BTC') ||
        sym.includes('ETH') ||
        sym.includes('BOOM') ||
        sym.includes('CRASH') ||
        sym.includes('VOLATILITY') ||
        sym.includes('STEP')
    ) {
        contractSize = 1;
    }

    let riskUsd = distance * contractSize * vol;
    if (sym.includes('JPY') && open > 10) {
        riskUsd = riskUsd / open;
    } else if (sym.startsWith('USD') && !sym.endsWith('USD') && open > 0.2 && contractSize === 100_000) {
        riskUsd = riskUsd / open;
    }
    return Number.isFinite(riskUsd) && riskUsd > 0 ? Number(riskUsd.toFixed(2)) : null;
}

export function getDateKeyInTimezone(date: Date, timeZone?: string | null): string {
    const tz = (timeZone || 'UTC').trim() || 'UTC';
    try {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: tz,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).formatToParts(date);
        const y = parts.find((p) => p.type === 'year')?.value;
        const m = parts.find((p) => p.type === 'month')?.value;
        const d = parts.find((p) => p.type === 'day')?.value;
        if (y && m && d) return `${y}-${m}-${d}`;
    } catch {
        // Invalid timezone falls back to UTC
    }
    return date.toISOString().slice(0, 10);
}

export function updateAccountDayAnchorsAndPeak(
    account: AccountEntity,
    balance: number,
    equity: number,
    now: Date = new Date(),
): boolean {
    let changed = false;
    const todayKey = getDateKeyInTimezone(now, account.dayResetTimezone);
    const safeBalance = Number.isFinite(balance) ? Number(balance.toFixed(2)) : 0;
    const safeEquity = Number.isFinite(equity) ? Number(equity.toFixed(2)) : safeBalance;

    if (account.dayStartDate !== todayKey || account.dayStartEquity === null || account.dayStartEquity === undefined) {
        account.dayStartDate = todayKey;
        account.dayStartBalance = safeBalance;
        account.dayStartEquity = safeEquity;
        changed = true;
    }

    const currentPeak = Number(account.highWaterMarkEquity ?? 0);
    const candidatePeak = Math.max(
        currentPeak,
        Number(account.initialBalance || 0),
        safeBalance,
        safeEquity,
    );
    if (candidatePeak > currentPeak + 0.005) {
        account.highWaterMarkEquity = Number(candidatePeak.toFixed(2));
        changed = true;
    }

    return changed;
}

@Injectable()
export class TradeLifecycleTrackerService {
    private readonly logger = new Logger(TradeLifecycleTrackerService.name);
    private readonly memoryStash = new Map<string, { value: StashedPositionLifecycle; expiresAt: number }>();

    constructor(@Optional() private readonly redisSecurity?: RedisSecurityService) {}

    private stashKey(accountId: string, ticket: string): string {
        return `mt5:pos_lifecycle:${accountId}:${ticket}`;
    }

    applyLivePositionDiff(
        existing: PositionEntity | undefined,
        incoming: {
            ticket: string;
            symbol: string;
            type: string;
            volume: number;
            openPrice: number;
            currentPrice: number;
            profit: number;
            sl?: number | null;
            tp?: number | null;
            openTime: Date;
            contractSize?: number;
            tickValue?: number;
            tickSize?: number;
            point?: number;
            digits?: number;
        },
        accountSnapshot: { balance: number; equity: number },
        now: Date = new Date(),
    ): {
        entityPatch: Partial<PositionEntity>;
        newEvents: PositionModificationEvent[];
        isNew: boolean;
    } {
        const side = normalizeSide(incoming.type);
        const nextSl = normalizePrice(incoming.sl);
        const nextTp = normalizePrice(incoming.tp);
        const nextVol = Number(incoming.volume) || 0;
        const nextProfit = Number(incoming.profit) || 0;
        const nextPrice = Number(incoming.currentPrice) || Number(incoming.openPrice) || 0;
        const specs: SymbolSpecSnapshot | null =
            incoming.contractSize || incoming.tickValue || incoming.tickSize || incoming.point
                ? {
                      ...(incoming.contractSize ? { contractSize: Number(incoming.contractSize) } : {}),
                      ...(incoming.tickValue ? { tickValue: Number(incoming.tickValue) } : {}),
                      ...(incoming.tickSize ? { tickSize: Number(incoming.tickSize) } : {}),
                      ...(incoming.point ? { point: Number(incoming.point) } : {}),
                      ...(incoming.digits !== undefined ? { digits: Number(incoming.digits) } : {}),
                  }
                : null;

        if (!existing) {
            return {
                isNew: true,
                newEvents: [],
                entityPatch: {
                    ticket: incoming.ticket,
                    symbol: incoming.symbol,
                    type: incoming.type,
                    volume: nextVol,
                    openPrice: Number(incoming.openPrice) || 0,
                    currentPrice: nextPrice,
                    profit: nextProfit,
                    sl: nextSl ?? 0,
                    tp: nextTp ?? 0,
                    initialSl: nextSl,
                    initialTp: nextTp,
                    initialVolume: nextVol,
                    balanceAtOpen: Number.isFinite(accountSnapshot.balance) ? accountSnapshot.balance : null,
                    equityAtOpen: Number.isFinite(accountSnapshot.equity) ? accountSnapshot.equity : null,
                    mfe: nextProfit > 0 ? nextProfit : 0,
                    mae: nextProfit < 0 ? nextProfit : 0,
                    mfePrice: nextProfit > 0 ? nextPrice : Number(incoming.openPrice) || nextPrice,
                    maePrice: nextProfit < 0 ? nextPrice : Number(incoming.openPrice) || nextPrice,
                    modifications: [],
                    symbolSpecs: specs,
                    openTime: incoming.openTime,
                },
            };
        }

        const prevSl = normalizePrice(existing.sl);
        const prevTp = normalizePrice(existing.tp);
        const prevVol = Number(existing.volume) || 0;
        const openPrice = Number(existing.openPrice) || Number(incoming.openPrice) || 0;
        const nowIso = now.toISOString();

        const newEvents: PositionModificationEvent[] = [];

        const slClass = classifySlChange(side, openPrice, prevSl, nextSl);
        if (slClass) {
            newEvents.push({
                at: nowIso,
                field: 'sl',
                from: prevSl,
                to: nextSl,
                marketPrice: nextPrice,
                unrealizedPnl: nextProfit,
                classification: slClass,
            });
        }

        const tpClass = classifyTpChange(side, prevTp, nextTp);
        if (tpClass) {
            newEvents.push({
                at: nowIso,
                field: 'tp',
                from: prevTp,
                to: nextTp,
                marketPrice: nextPrice,
                unrealizedPnl: nextProfit,
                classification: tpClass,
            });
        }

        const volClass = classifyVolumeChange(prevVol, nextVol, nextProfit);
        if (volClass) {
            newEvents.push({
                at: nowIso,
                field: 'volume',
                from: prevVol,
                to: nextVol,
                marketPrice: nextPrice,
                unrealizedPnl: nextProfit,
                classification: volClass,
            });
        }

        const prevMods = Array.isArray(existing.modifications) ? existing.modifications : [];
        const combinedMods = newEvents.length > 0 ? [...prevMods, ...newEvents].slice(-60) : prevMods;

        const prevMfe = existing.mfe !== null && existing.mfe !== undefined ? Number(existing.mfe) : nextProfit;
        const prevMae = existing.mae !== null && existing.mae !== undefined ? Number(existing.mae) : nextProfit;
        const isNewMfe = nextProfit > prevMfe;
        const isNewMae = nextProfit < prevMae;

        // Preserve first known initialSl/initialTp if the position was created right before SL was attached
        const resolvedInitialSl =
            existing.initialSl !== null && existing.initialSl !== undefined
                ? Number(existing.initialSl)
                : prevSl ?? (slClass === 'SL_SET' && prevMods.length === 0 ? nextSl : null);
        const resolvedInitialTp =
            existing.initialTp !== null && existing.initialTp !== undefined
                ? Number(existing.initialTp)
                : prevTp ?? (tpClass === 'TP_SET' && prevMods.length === 0 ? nextTp : null);

        return {
            isNew: false,
            newEvents,
            entityPatch: {
                symbol: incoming.symbol || existing.symbol,
                type: incoming.type || existing.type,
                volume: nextVol,
                openPrice,
                currentPrice: nextPrice,
                profit: nextProfit,
                sl: nextSl ?? 0,
                tp: nextTp ?? 0,
                initialSl: resolvedInitialSl,
                initialTp: resolvedInitialTp,
                initialVolume: existing.initialVolume ?? prevVol,
                balanceAtOpen: existing.balanceAtOpen ?? (Number.isFinite(accountSnapshot.balance) ? accountSnapshot.balance : null),
                equityAtOpen: existing.equityAtOpen ?? (Number.isFinite(accountSnapshot.equity) ? accountSnapshot.equity : null),
                mfe: isNewMfe ? nextProfit : prevMfe,
                mae: isNewMae ? nextProfit : prevMae,
                mfePrice: isNewMfe ? nextPrice : existing.mfePrice ?? nextPrice,
                maePrice: isNewMae ? nextPrice : existing.maePrice ?? nextPrice,
                modifications: combinedMods,
                symbolSpecs: specs || existing.symbolSpecs || null,
            },
        };
    }

    async stashClosedPosition(accountId: string, pos: PositionEntity): Promise<void> {
        if (!accountId || !pos?.ticket) return;
        const ticket = String(pos.ticket).trim();
        const snapshot: StashedPositionLifecycle = {
            ticket,
            symbol: pos.symbol,
            type: pos.type,
            openPrice: Number(pos.openPrice) || 0,
            initialSl: normalizePrice(pos.initialSl) ?? normalizePrice(pos.sl),
            initialTp: normalizePrice(pos.initialTp) ?? normalizePrice(pos.tp),
            finalSl: normalizePrice(pos.sl),
            finalTp: normalizePrice(pos.tp),
            initialVolume: pos.initialVolume !== null && pos.initialVolume !== undefined ? Number(pos.initialVolume) : Number(pos.volume) || null,
            balanceAtOpen: pos.balanceAtOpen !== null && pos.balanceAtOpen !== undefined ? Number(pos.balanceAtOpen) : null,
            equityAtOpen: pos.equityAtOpen !== null && pos.equityAtOpen !== undefined ? Number(pos.equityAtOpen) : null,
            mfe: pos.mfe !== null && pos.mfe !== undefined ? Number(pos.mfe) : null,
            mae: pos.mae !== null && pos.mae !== undefined ? Number(pos.mae) : null,
            mfePrice: pos.mfePrice !== null && pos.mfePrice !== undefined ? Number(pos.mfePrice) : null,
            maePrice: pos.maePrice !== null && pos.maePrice !== undefined ? Number(pos.maePrice) : null,
            modifications: Array.isArray(pos.modifications) ? pos.modifications : [],
            symbolSpecs: pos.symbolSpecs || null,
            stashedAt: new Date().toISOString(),
        };

        const key = this.stashKey(accountId, ticket);
        this.memoryStash.set(key, { value: snapshot, expiresAt: Date.now() + STASH_TTL_MS });
        if (this.redisSecurity) {
            await this.redisSecurity
                .setValue(key, JSON.stringify(snapshot), STASH_TTL_MS)
                .catch((err) => this.logger.debug(`Failed stashing position lifecycle ${key}: ${err?.message || err}`));
        }
    }

    async getStashedPosition(accountId: string, ticket?: string | null): Promise<StashedPositionLifecycle | null> {
        if (!accountId || !ticket) return null;
        const key = this.stashKey(accountId, String(ticket).trim());

        const mem = this.memoryStash.get(key);
        if (mem && mem.expiresAt > Date.now()) {
            return mem.value;
        }
        if (mem) {
            this.memoryStash.delete(key);
        }

        if (this.redisSecurity) {
            const raw = await this.redisSecurity.getValue(key).catch(() => null);
            if (raw) {
                try {
                    return JSON.parse(raw) as StashedPositionLifecycle;
                } catch {
                    return null;
                }
            }
        }
        return null;
    }

    enrichTradeWithLifecycle(
        trade: Partial<TradeEntity>,
        snapshot: StashedPositionLifecycle | null,
        account?: AccountEntity | null,
    ): {
        fields: Partial<TradeEntity>;
        summary: TradeLifecycleSummary;
    } {
        const finalSl = normalizePrice(trade.sl) ?? snapshot?.finalSl ?? null;
        const finalTp = normalizePrice(trade.tp) ?? snapshot?.finalTp ?? null;
        const initialSl = normalizePrice(trade.initialSl) ?? snapshot?.initialSl ?? finalSl;
        const initialTp = normalizePrice(trade.initialTp) ?? snapshot?.initialTp ?? finalTp;
        const balanceAtOpen =
            trade.balanceAtOpen ??
            snapshot?.balanceAtOpen ??
            (account && Number(account.balance) > 0 ? Number(account.balance) : null);

        const mods = Array.isArray(snapshot?.modifications) ? snapshot!.modifications : [];
        const slMovedCount = mods.filter((m) => m.field === 'sl').length;
        const slWidenedCount = mods.filter((m) => m.classification === 'SL_WIDENED').length;
        const slRemoved = mods.some((m) => m.classification === 'SL_REMOVED');
        const beEvent = mods.find((m) => m.classification === 'SL_MOVED_TO_BE');
        const tpExtendedCount = mods.filter((m) => m.classification === 'TP_EXTENDED').length;
        const partialClosesCount = mods.filter((m) => m.classification === 'PARTIAL_CLOSE').length;
        const scaledInAgainstLoss = mods.some((m) => m.classification === 'SCALE_IN_LOSS');

        const mfe =
            trade.mfe !== null && trade.mfe !== undefined
                ? Number(trade.mfe)
                : snapshot?.mfe !== null && snapshot?.mfe !== undefined
                  ? Number(snapshot.mfe)
                  : null;
        const mae =
            trade.mae !== null && trade.mae !== undefined
                ? Number(trade.mae)
                : snapshot?.mae !== null && snapshot?.mae !== undefined
                  ? Number(snapshot.mae)
                  : null;

        const plannedRiskUsd =
            trade.plannedRiskUsd ??
            computePlannedRiskUsd({
                openPrice: trade.openPrice,
                initialSl,
                volume: snapshot?.initialVolume ?? trade.volume,
                symbol: trade.symbol,
                specs: snapshot?.symbolSpecs,
            });

        const plannedRiskPct =
            plannedRiskUsd !== null && balanceAtOpen && balanceAtOpen > 0
                ? Number(((plannedRiskUsd / balanceAtOpen) * 100).toFixed(4))
                : null;

        const netPnl = Number(trade.netPnl ?? trade.profit ?? 0);
        const rMultiple =
            plannedRiskUsd !== null && plannedRiskUsd > 0
                ? Number((netPnl / plannedRiskUsd).toFixed(3))
                : null;

        const exitEfficiencyPct =
            mfe !== null && mfe > 0
                ? Number(Math.max(-200, Math.min(200, (netPnl / mfe) * 100)).toFixed(1))
                : null;

        const maxRiskRule = Number(account?.propFirmRules?.maxRiskPerTradePct);
        const withinRiskLimit =
            plannedRiskPct !== null && Number.isFinite(maxRiskRule) && maxRiskRule > 0
                ? plannedRiskPct <= maxRiskRule + 0.05
                : null;

        const summary: TradeLifecycleSummary = {
            initialSl,
            initialTp,
            finalSl,
            finalTp,
            slMovedCount,
            slWidenedCount,
            slRemoved,
            movedToBreakevenAt: beEvent?.at || null,
            tpExtendedCount,
            partialClosesCount,
            scaledInAgainstLoss,
            exitEfficiencyPct,
            modifications: mods,
            disciplineChecks: {
                usedSl: initialSl !== null || finalSl !== null,
                respectedSl: slWidenedCount === 0 && !slRemoved,
                withinRiskLimit,
                noMartingale: !scaledInAgainstLoss,
            },
        };

        const existingQf =
            trade.qualityFlags && typeof trade.qualityFlags === 'object' ? trade.qualityFlags : {};

        return {
            summary,
            fields: {
                sl: finalSl as any,
                tp: finalTp as any,
                initialSl,
                initialTp,
                balanceAtOpen,
                plannedRiskUsd,
                plannedRiskPct,
                rMultiple,
                mfe,
                mae,
                qualityFlags: {
                    ...existingQf,
                    lifecycle: summary,
                },
            },
        };
    }
}
