import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
import { TradeEntity } from './trade.entity';
import { AccountEntity } from '../account/account.entity';
import { EconomicEvent } from '../economic-calendar/entities/economic-event.entity';
import {
    AutoStrategyClassification,
    classifyTradeStrategy,
    MinimalEconomicEvent,
    MinimalSiblingTrade,
} from './trade-strategy-classifier.util';

export interface AutoStrategyClusterSummary {
    signatureKey: string;
    labelPt: string;
    labelEn: string;
    executionSource: 'MANUAL' | 'EA';
    style: string;
    structurePattern: string | null;
    isNewsTrade: boolean;
    confidence: string;
    trades: number;
    wins: number;
    winRate: number;
    netPnl: number;
    avgR: number | null;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class TradeStrategyClassifierService {
    private readonly logger = new Logger(TradeStrategyClassifierService.name);

    constructor(
        @InjectRepository(TradeEntity)
        private readonly tradeRepo: Repository<TradeEntity>,
        @InjectRepository(AccountEntity)
        private readonly accountRepo: Repository<AccountEntity>,
        @Optional()
        @InjectRepository(EconomicEvent)
        private readonly economicEventRepo?: Repository<EconomicEvent>,
    ) {}

    /**
     * Classifies trades in memory using batch-loaded sibling trades (for Martingale/Grid/Hedging)
     * and high-impact EconomicEvents (±15 min). Mutates `trade.qualityFlags.autoStrategy` cleanly
     * without overwriting any existing flag or manual `trade.setup`.
     */
    async classifyTradesInMemory(
        trades: TradeEntity[],
        accountId?: string,
    ): Promise<number> {
        if (!trades.length) return 0;

        let minOpenMs = Infinity;
        let maxOpenMs = -Infinity;
        let maxCloseMs = -Infinity;

        for (const t of trades) {
            const oMs = t.openTime ? new Date(t.openTime).getTime() : NaN;
            const cMs = t.closeTime ? new Date(t.closeTime).getTime() : oMs;
            if (Number.isFinite(oMs)) {
                if (oMs < minOpenMs) minOpenMs = oMs;
                if (oMs > maxOpenMs) maxOpenMs = oMs;
            }
            if (Number.isFinite(cMs) && cMs > maxCloseMs) {
                maxCloseMs = cMs;
            }
        }

        const siblings: MinimalSiblingTrade[] = [...trades];
        if (accountId && Number.isFinite(minOpenMs) && Number.isFinite(maxCloseMs)) {
            try {
                const winStart = new Date(minOpenMs - 24 * 60 * 60 * 1000);
                const winEnd = new Date(maxCloseMs + 24 * 60 * 60 * 1000);
                const dbSiblings = await this.tradeRepo.find({
                    where: {
                        accountId,
                        openTime: Between(winStart, winEnd),
                    },
                    select: ['id', 'ticket', 'symbol', 'type', 'volume', 'openTime', 'closeTime'],
                    take: 1000,
                });
                siblings.push(...dbSiblings);
            } catch (err: any) {
                this.logger.warn(`Sibling lookup skipped during strategy classification: ${err?.message || err}`);
            }
        }

        let economicEvents: MinimalEconomicEvent[] = [];
        if (this.economicEventRepo && Number.isFinite(minOpenMs) && Number.isFinite(maxOpenMs)) {
            try {
                const evStart = new Date(minOpenMs - 15 * 60 * 1000);
                const evEnd = new Date(maxOpenMs + 15 * 60 * 1000);
                economicEvents = await this.economicEventRepo.find({
                    where: {
                        impact: 'HIGH' as any,
                        eventDate: Between(evStart, evEnd),
                    },
                    select: ['title', 'currency', 'impact', 'eventDate'],
                    take: 500,
                });
            } catch (err: any) {
                this.logger.warn(`EconomicEvent lookup skipped during strategy classification: ${err?.message || err}`);
            }
        }

        let classified = 0;
        const now = new Date();
        for (const t of trades) {
            const autoStrategy = classifyTradeStrategy({
                trade: t,
                siblings,
                economicEvents,
                now,
            });
            const existingFlags =
                t.qualityFlags && typeof t.qualityFlags === 'object' ? t.qualityFlags : {};
            t.qualityFlags = {
                ...existingFlags,
                autoStrategy,
            };
            classified += 1;
        }
        return classified;
    }

    private async resolveScopedAccountIds(userId: string, accountId?: string): Promise<string[]> {
        const cleanAccountId = accountId && UUID_REGEX.test(accountId.trim()) ? accountId.trim() : undefined;
        const accounts = await this.accountRepo.find({
            where: cleanAccountId
                ? { id: cleanAccountId, userId, isArchived: false }
                : { userId, isArchived: false },
            select: ['id'],
        });
        return accounts.map((a) => a.id);
    }

    async backfillAccountStrategies(
        userId: string,
        accountId?: string,
        limit = 500,
    ): Promise<{ classifiedCount: number; summary: AutoStrategyClusterSummary[] }> {
        const accountIds = await this.resolveScopedAccountIds(userId, accountId);
        if (!accountIds.length) {
            return { classifiedCount: 0, summary: [] };
        }

        const safeLimit = Math.max(1, Math.min(2000, Math.trunc(Number(limit) || 500)));
        let totalClassified = 0;

        for (const accId of accountIds) {
            const trades = await this.tradeRepo.find({
                where: { accountId: accId, status: 'CLOSED' },
                order: { closeTime: 'DESC' },
                take: safeLimit,
            });
            if (!trades.length) continue;

            totalClassified += await this.classifyTradesInMemory(trades, accId);

            // Persist only qualityFlags in safe chunks (never overwrites manual trade.setup)
            const CHUNK_SIZE = 100;
            for (let i = 0; i < trades.length; i += CHUNK_SIZE) {
                const chunk = trades.slice(i, i + CHUNK_SIZE);
                await Promise.all(
                    chunk.map((tr) =>
                        this.tradeRepo.update(
                            { id: tr.id },
                            { qualityFlags: tr.qualityFlags },
                        ),
                    ),
                );
            }
        }

        const summary = await this.getAutoStrategySummary(userId, accountId);
        return { classifiedCount: totalClassified, summary };
    }

    async getAutoStrategySummary(
        userId: string,
        accountId?: string,
    ): Promise<AutoStrategyClusterSummary[]> {
        const accountIds = await this.resolveScopedAccountIds(userId, accountId);
        if (!accountIds.length) return [];

        const trades = await this.tradeRepo.find({
            where: {
                accountId: In(accountIds),
                status: 'CLOSED',
            },
            select: ['id', 'profit', 'commission', 'swap', 'rMultiple', 'qualityFlags'],
            order: { closeTime: 'DESC' },
            take: 2500,
        });

        const buckets = new Map<
            string,
            {
                meta: AutoStrategyClassification;
                trades: number;
                wins: number;
                netPnl: number;
                rSum: number;
                rCount: number;
            }
        >();

        for (const t of trades) {
            const qf = t.qualityFlags && typeof t.qualityFlags === 'object' ? t.qualityFlags : null;
            const auto = qf?.autoStrategy as AutoStrategyClassification | undefined;
            if (!auto || !auto.signatureKey) continue;

            const pnl = (Number(t.profit) || 0) + (Number(t.commission) || 0) + (Number(t.swap) || 0);
            const rVal =
                t.rMultiple !== null && t.rMultiple !== undefined && Number.isFinite(Number(t.rMultiple))
                    ? Number(t.rMultiple)
                    : null;

            const cur = buckets.get(auto.signatureKey) || {
                meta: auto,
                trades: 0,
                wins: 0,
                netPnl: 0,
                rSum: 0,
                rCount: 0,
            };
            cur.trades += 1;
            if (pnl > 0.001) cur.wins += 1;
            cur.netPnl += pnl;
            if (rVal !== null) {
                cur.rSum += rVal;
                cur.rCount += 1;
            }
            buckets.set(auto.signatureKey, cur);
        }

        return Array.from(buckets.values())
            .sort((a, b) => b.trades - a.trades || b.netPnl - a.netPnl)
            .map((b) => ({
                signatureKey: b.meta.signatureKey,
                labelPt: b.meta.labelPt,
                labelEn: b.meta.labelEn,
                executionSource: b.meta.executionSource,
                style: b.meta.style,
                structurePattern: b.meta.structurePattern,
                isNewsTrade: Boolean(b.meta.isNewsTrade),
                confidence: b.meta.confidence,
                trades: b.trades,
                wins: b.wins,
                winRate: b.trades > 0 ? Number(((b.wins / b.trades) * 100).toFixed(2)) : 0,
                netPnl: Number(b.netPnl.toFixed(2)),
                avgR: b.rCount > 0 ? Number((b.rSum / b.rCount).toFixed(2)) : null,
            }));
    }
}
