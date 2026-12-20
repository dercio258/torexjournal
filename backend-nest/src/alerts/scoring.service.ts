import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In, MoreThanOrEqual } from 'typeorm';
import { AlertEntity, AlertSeverity } from './alert.entity';
import { TradeEntity } from '../mt5/trade.entity';
import { AccountEntity } from '../account/account.entity';
import { TradeNoteEntity } from '../dashboard/journal-notes.entity';
import { hasSlTelemetryForTrade } from '../mt5/manual-trade-enrichment.util';

export interface ConsistencyPillars {
    riskDiscipline: number;
    executionIntegrity: number;
    journalSync: number;
    behavioralStability: number;
}

export interface ConsistencyScoreResult {
    score: number;
    grade: 'A+' | 'A' | 'B' | 'C' | 'D';
    pillars: ConsistencyPillars;
    metrics: {
        tradesEvaluated: number;
        slUsagePct: number;
        slRespectedPct: number;
        slWidenedTrades: number;
        slRemovedTrades: number;
        martingaleTrades: number;
        journalCompletionPct: number;
        avgRMultiple: number | null;
        avgExitEfficiencyPct: number | null;
        slViolationCostUsd: number;
    };
    details: {
        totalAlerts: number;
        penalties: {
            critical: number;
            warning: number;
            info: number;
        };
        period: string;
    };
}

@Injectable()
export class ScoringService {
    private readonly logger = new Logger(ScoringService.name);

    constructor(
        @InjectRepository(AlertEntity)
        private alertRepo: Repository<AlertEntity>,
        @Optional()
        @InjectRepository(TradeEntity)
        private tradeRepo?: Repository<TradeEntity>,
        @Optional()
        @InjectRepository(AccountEntity)
        private accountRepo?: Repository<AccountEntity>,
        @Optional()
        @InjectRepository(TradeNoteEntity)
        private tradeNoteRepo?: Repository<TradeNoteEntity>,
    ) {}

    private computeGrade(score: number): 'A+' | 'A' | 'B' | 'C' | 'D' {
        if (score >= 90) return 'A+';
        if (score >= 80) return 'A';
        if (score >= 68) return 'B';
        if (score >= 52) return 'C';
        return 'D';
    }

    async calculateHealthScore(
        userId: string,
        options: { accountId?: string; days?: number } = {},
    ): Promise<ConsistencyScoreResult> {
        const days = Math.max(7, Math.min(90, Number(options.days) || 14));
        const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

        const alerts = await this.alertRepo.find({
            where: {
                userId,
                createdAt: Between(since, new Date()),
                resolved: false,
            },
        });

        const penalties = { critical: 0, warning: 0, info: 0 };
        let alertScore = 100;
        for (const alert of alerts) {
            if (options.accountId && alert.metadata?.accountId && alert.metadata.accountId !== options.accountId) {
                continue;
            }
            if (alert.severity === AlertSeverity.CRITICAL) {
                alertScore -= 15;
                penalties.critical++;
            } else if (alert.severity === AlertSeverity.WARNING) {
                alertScore -= 5;
                penalties.warning++;
            } else {
                alertScore -= 2;
                penalties.info++;
            }
        }
        const behavioralStability = Math.max(0, Math.min(100, alertScore));

        // Fetch closed trades in window for the 3 operational pillars
        let trades: TradeEntity[] = [];
        if (this.tradeRepo) {
            let accountIds: string[] = [];
            if (options.accountId) {
                accountIds = [options.accountId];
            } else if (this.accountRepo) {
                const accounts = await this.accountRepo
                    .find({ where: { userId, isArchived: false }, select: ['id'] })
                    .catch(() => [] as AccountEntity[]);
                accountIds = accounts.map((a) => a.id);
            }

            if (accountIds.length > 0) {
                trades = await this.tradeRepo
                    .find({
                        where: {
                            accountId: In(accountIds),
                            status: 'CLOSED',
                            closeTime: MoreThanOrEqual(since),
                        },
                        order: { closeTime: 'DESC' },
                        take: 200,
                    })
                    .catch(() => [] as TradeEntity[]);
            }
        }

        // If no trades yet in window, keep behavior-only score gracefully
        if (trades.length === 0) {
            const fallbackScore = behavioralStability;
            return {
                score: fallbackScore,
                grade: this.computeGrade(fallbackScore),
                pillars: {
                    riskDiscipline: 100,
                    executionIntegrity: 100,
                    journalSync: 100,
                    behavioralStability,
                },
                metrics: {
                    tradesEvaluated: 0,
                    slUsagePct: 100,
                    slRespectedPct: 100,
                    slWidenedTrades: 0,
                    slRemovedTrades: 0,
                    martingaleTrades: 0,
                    journalCompletionPct: 100,
                    avgRMultiple: null,
                    avgExitEfficiencyPct: null,
                    slViolationCostUsd: 0,
                },
                details: {
                    totalAlerts: penalties.critical + penalties.warning + penalties.info,
                    penalties,
                    period: `últimos ${days} dias`,
                },
            };
        }

        const noteKeys = new Set<string>();
        if (this.tradeNoteRepo) {
            const lookupIds = Array.from(
                new Set(trades.flatMap((t) => [String(t.id), t.ticket ? String(t.ticket) : '']).filter(Boolean)),
            );
            if (lookupIds.length > 0) {
                const notes = await this.tradeNoteRepo
                    .find({ where: { userId, tradeId: In(lookupIds) } })
                    .catch(() => [] as TradeNoteEntity[]);
                for (const n of notes) {
                    if (
                        n.setup ||
                        (n.content && n.content.trim().length > 0) ||
                        n.mistakes ||
                        n.lessons ||
                        (n.psychCheck && Object.keys(n.psychCheck).length > 0)
                    ) {
                        noteKeys.add(String(n.tradeId));
                    }
                }
            }
        }

        let withSl = 0;
        let slTelemetryTotal = 0;
        let slRespected = 0;
        let slWidenedTrades = 0;
        let slRemovedTrades = 0;
        let martingaleTrades = 0;
        let riskViolations = 0;
        let journaledTrades = 0;
        let slViolationCostUsd = 0;
        const rValues: number[] = [];
        const effValues: number[] = [];

        for (const t of trades) {
            const lc = t.qualityFlags?.lifecycle;
            const hasSl = Boolean(
                (t.initialSl && Number(t.initialSl) > 0) ||
                    (t.sl && Number(t.sl) > 0) ||
                    lc?.disciplineChecks?.usedSl,
            );
            if (hasSlTelemetryForTrade(t)) {
                slTelemetryTotal++;
                if (hasSl) withSl++;
            }

            const widened = Number(lc?.slWidenedCount || 0) > 0;
            const removed = Boolean(lc?.slRemoved);
            const martingale = Boolean(lc?.scaledInAgainstLoss);
            if (widened) slWidenedTrades++;
            if (removed) slRemovedTrades++;
            if (martingale) martingaleTrades++;
            if (!widened && !removed) {
                slRespected++;
            } else {
                const pnl = Number(t.netPnl ?? t.profit ?? 0);
                if (pnl < 0) slViolationCostUsd += pnl;
            }

            if (lc?.disciplineChecks?.withinRiskLimit === false) {
                riskViolations++;
            }

            const hasJournal =
                Boolean(t.setup || t.lesson || t.mood || (Array.isArray(t.tags) && t.tags.length > 0)) ||
                noteKeys.has(String(t.id)) ||
                (t.ticket ? noteKeys.has(String(t.ticket)) : false);
            if (hasJournal) journaledTrades++;

            if (t.rMultiple !== null && t.rMultiple !== undefined && Number.isFinite(Number(t.rMultiple))) {
                rValues.push(Number(t.rMultiple));
            }
            if (typeof lc?.exitEfficiencyPct === 'number' && Number.isFinite(lc.exitEfficiencyPct)) {
                effValues.push(lc.exitEfficiencyPct);
            }
        }

        const total = trades.length;
        const slUsagePct = slTelemetryTotal > 0 ? Math.round((withSl / slTelemetryTotal) * 100) : 100;
        const slRespectedPct = Math.round((slRespected / total) * 100);
        const journalCompletionPct = Math.round((journaledTrades / total) * 100);

        const riskDiscipline = Math.max(
            0,
            Math.min(100, Math.round(slUsagePct * 0.7 + Math.max(0, 100 - (riskViolations / total) * 150) * 0.3)),
        );
        const executionIntegrity = Math.max(
            0,
            Math.min(
                100,
                Math.round(
                    100 -
                        ((slWidenedTrades * 18 + slRemovedTrades * 25 + martingaleTrades * 20) /
                            Math.max(1, total)) *
                            3.5,
                ),
            ),
        );
        const journalSync = Math.max(0, Math.min(100, journalCompletionPct));

        // Weighted 4-pillar Consistency Score (35% Risk + 30% Execution + 20% Journal + 15% Stability)
        const compositeScore = Math.max(
            0,
            Math.min(
                100,
                Math.round(
                    riskDiscipline * 0.35 +
                        executionIntegrity * 0.3 +
                        journalSync * 0.2 +
                        behavioralStability * 0.15,
                ),
            ),
        );

        const avgRMultiple =
            rValues.length > 0
                ? Number((rValues.reduce((a, b) => a + b, 0) / rValues.length).toFixed(2))
                : null;
        const avgExitEfficiencyPct =
            effValues.length > 0
                ? Number((effValues.reduce((a, b) => a + b, 0) / effValues.length).toFixed(1))
                : null;

        return {
            score: compositeScore,
            grade: this.computeGrade(compositeScore),
            pillars: {
                riskDiscipline,
                executionIntegrity,
                journalSync,
                behavioralStability,
            },
            metrics: {
                tradesEvaluated: total,
                slUsagePct,
                slRespectedPct,
                slWidenedTrades,
                slRemovedTrades,
                martingaleTrades,
                journalCompletionPct,
                avgRMultiple,
                avgExitEfficiencyPct,
                slViolationCostUsd: Number(slViolationCostUsd.toFixed(2)),
            },
            details: {
                totalAlerts: penalties.critical + penalties.warning + penalties.info,
                penalties,
                period: `últimos ${days} dias`,
            },
        };
    }
}
