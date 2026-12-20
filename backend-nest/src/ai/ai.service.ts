import {
    Injectable,
    Logger,
    HttpException,
    HttpStatus,
    Optional,
    Inject,
    OnModuleInit,
    OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import { Cron } from '@nestjs/schedule';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { firstValueFrom } from 'rxjs';
import { AiInsightEntity, AiInsightTriggerType } from './ai-insight.entity';
import {
    getInsightSystemPrompt,
    buildUserPrompt,
    normalizeInsightsPayload,
    buildDeterministicDashboardInsights,
    NormalizedAiInsightsPayload,
    JournalBehaviorMetrics,
    AiInsightLocale,
} from './prompts';
import { PlanTier, PlanPermissionService } from '../payment/plan-permission.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PushProducerService } from '../notifications/push/push-producer.service';
import { ScoringService } from '../alerts/scoring.service';
import {
    AiTradeAnalyzerService,
    TraderPerformanceSnapshot,
} from './ai-trade-analyzer.service';
import { AccountEntity } from '../account/account.entity';
import { TradeEntity } from '../mt5/trade.entity';
import { DailyNoteEntity, TradeNoteEntity } from '../dashboard/journal-notes.entity';
import { UserEntity } from '../users/user.entity';

interface PendingImportBatch {
    userId: string;
    accountId?: string;
    count: number;
    symbols: Set<string>;
    logId?: number;
    timer?: NodeJS.Timeout;
}

interface PendingJournalBatch {
    userId: string;
    accountId?: string;
    kind: string;
    timer?: NodeJS.Timeout;
}

export interface DashboardAiInsightResponse {
    insight: AiInsightEntity | null;
    isGenerating: boolean;
    canRefresh: boolean;
    cooldownRemainingSec: number;
    totalTrades: number;
    accountCount: number;
}

const IMPORT_DEBOUNCE_MS = 8_000;
const JOURNAL_DEBOUNCE_MS = 25_000;
const JOURNAL_AUTO_COOLDOWN_MS = 2 * 3600_000;
const MANUAL_REFRESH_COOLDOWN_MS = 5 * 60_000;
const PERIODIC_NOTIFY_COOLDOWN_MS = 24 * 3600_000;
const DASHBOARD_CACHE_TTL_MS = 60_000;

@Injectable()
export class AiService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(AiService.name);

    private readonly pendingImports = new Map<string, PendingImportBatch>();
    private readonly pendingJournals = new Map<string, PendingJournalBatch>();
    private readonly inFlightKeys = new Set<string>();
    private readonly lastJournalAutoRunAt = new Map<string, number>();
    private readonly lastManualRefreshAt = new Map<string, number>();
    private readonly lastPeriodicNotifyAt = new Map<string, number>();

    constructor(
        private readonly configService: ConfigService,
        private readonly httpService: HttpService,
        @InjectRepository(AiInsightEntity)
        private readonly aiInsightRepo: Repository<AiInsightEntity>,
        private readonly notificationsService: NotificationsService,
        private readonly planPermissionService: PlanPermissionService,
        @Optional() private readonly aiTradeAnalyzer?: AiTradeAnalyzerService,
        @Optional()
        @InjectRepository(AccountEntity)
        private readonly accountRepo?: Repository<AccountEntity>,
        @Optional()
        @InjectRepository(TradeEntity)
        private readonly tradeRepo?: Repository<TradeEntity>,
        @Optional()
        @InjectRepository(DailyNoteEntity)
        private readonly dailyNoteRepo?: Repository<DailyNoteEntity>,
        @Optional()
        @InjectRepository(TradeNoteEntity)
        private readonly tradeNoteRepo?: Repository<TradeNoteEntity>,
        @Optional()
        @InjectRepository(UserEntity)
        private readonly userRepo?: Repository<UserEntity>,
        @Optional() private readonly pushProducer?: PushProducerService,
        @Optional()
        @Inject(CACHE_MANAGER)
        private readonly cacheManager?: Cache,
        @Optional() private readonly scoringService?: ScoringService,
    ) {}

    async onModuleInit() {
        if (typeof (this.aiInsightRepo as any)?.query !== 'function') {
            return;
        }
        try {
            await this.aiInsightRepo.query(
                `ALTER TABLE "ai_insights" ADD COLUMN IF NOT EXISTS "user_id" character varying(64)`,
            );
            await this.aiInsightRepo.query(
                `ALTER TABLE "ai_insights" ADD COLUMN IF NOT EXISTS "trigger_type" character varying(32) DEFAULT 'MANUAL'`,
            );
            await this.aiInsightRepo.query(
                `ALTER TABLE "ai_insights" ADD COLUMN IF NOT EXISTS "locale" character varying(8) DEFAULT 'pt'`,
            );
            await this.aiInsightRepo.query(
                `ALTER TABLE "ai_insights" ADD COLUMN IF NOT EXISTS "metadata" jsonb`,
            );
            await this.aiInsightRepo.query(
                `CREATE INDEX IF NOT EXISTS "idx_ai_insights_user_created" ON "ai_insights" ("user_id", "created_at" DESC)`,
            );
            await this.aiInsightRepo.query(
                `CREATE INDEX IF NOT EXISTS "idx_ai_insights_account_created" ON "ai_insights" ("account_id", "created_at" DESC)`,
            );
        } catch (err: any) {
            this.logger.warn(
                `Idempotent schema check warning on ai_insights: ${err?.message || err}`,
            );
        }
    }

    onModuleDestroy() {
        for (const batch of this.pendingImports.values()) {
            if (batch.timer) clearTimeout(batch.timer);
        }
        this.pendingImports.clear();
        for (const batch of this.pendingJournals.values()) {
            if (batch.timer) clearTimeout(batch.timer);
        }
        this.pendingJournals.clear();
    }

    private cacheKey(userId: string, accountId: string | undefined, locale: AiInsightLocale) {
        return `ai:dashboard-insight:v1:${userId}:${accountId || 'all'}:${locale}`;
    }

    private async invalidateInsightCaches(userId: string, accountId?: string) {
        if (!this.cacheManager) return;
        const keys = [
            this.cacheKey(userId, accountId, 'pt'),
            this.cacheKey(userId, accountId, 'en'),
            this.cacheKey(userId, undefined, 'pt'),
            this.cacheKey(userId, undefined, 'en'),
        ];
        await Promise.all(
            keys.map((k) => this.cacheManager!.del(k).catch(() => {})),
        );
    }

    private async resolveUserLocale(
        userId: string,
        requestedLocale?: string,
    ): Promise<AiInsightLocale> {
        if (requestedLocale === 'en') return 'en';
        if (requestedLocale === 'pt') return 'pt';
        if (!this.userRepo || typeof this.userRepo.findOne !== 'function') {
            return 'pt';
        }
        try {
            const user = await this.userRepo.findOne({
                where: { id: userId },
                select: ['id', 'preferredLocale'],
            });
            return user?.preferredLocale === 'en' ? 'en' : 'pt';
        } catch {
            return 'pt';
        }
    }

    private async resolveTargetAccount(
        userId: string,
        preferredAccountId?: string,
    ): Promise<AccountEntity | null> {
        if (!this.accountRepo || typeof this.accountRepo.find !== 'function') {
            return null;
        }
        const accounts = await this.accountRepo.find({
            where: { userId, isArchived: false },
            order: { isPrimary: 'DESC', lastSeen: 'DESC', createdAt: 'DESC' },
        });
        if (accounts.length === 0) return null;
        if (preferredAccountId) {
            const matched = accounts.find((a) => a.id === preferredAccountId);
            if (matched) return matched;
        }
        return accounts[0];
    }

    async computeJournalBehavior(
        userId: string,
        accountId: string,
        snapshot?: Partial<TraderPerformanceSnapshot> | null,
    ): Promise<JournalBehaviorMetrics> {
        const activeDaysCount = Number(snapshot?.activeDaysCount || 0);
        const dailyNotesCount = Number(snapshot?.dailyNotesCount || 0);
        const tradeNotesCount = Number(snapshot?.tradeNotesCount || 0);
        const journalCoveragePct = Number(snapshot?.journalCoveragePct || 0);

        let daysSinceLastJournal: number | null = null;
        let unjournaledRecentTradesCount = 0;
        let journaledDaysWinRate: number | null = null;
        let unjournaledDaysWinRate: number | null = null;
        let journaledDaysNetPnl: number | null = null;
        let unjournaledDaysNetPnl: number | null = null;

        try {
            const since60d = new Date(Date.now() - 60 * 86_400_000);
            const since14d = new Date(Date.now() - 14 * 86_400_000);

            const [latestDailyNotes, recentTradeNotes, recentTrades] = await Promise.all([
                this.dailyNoteRepo && typeof this.dailyNoteRepo.find === 'function'
                    ? this.dailyNoteRepo.find({
                          where: { userId },
                          order: { date: 'DESC' },
                          take: 90,
                      })
                    : Promise.resolve([] as DailyNoteEntity[]),
                this.tradeNoteRepo && typeof this.tradeNoteRepo.find === 'function'
                    ? this.tradeNoteRepo.find({
                          where: { userId },
                          order: { updatedAt: 'DESC' },
                          take: 150,
                      })
                    : Promise.resolve([] as TradeNoteEntity[]),
                this.tradeRepo && typeof this.tradeRepo.find === 'function'
                    ? this.tradeRepo.find({
                          where: {
                              accountId,
                              status: 'CLOSED',
                              closeTime: MoreThanOrEqual(since60d),
                          },
                          order: { closeTime: 'DESC' },
                          take: 250,
                      })
                    : Promise.resolve([] as TradeEntity[]),
            ]);

            const relevantDailyNotes = latestDailyNotes.filter(
                (n) =>
                    (n.accountKey === accountId || n.accountKey === 'all') &&
                    ((n.content && n.content.trim().length > 0) ||
                        Boolean(n.mood) ||
                        Boolean(n.marketBias)),
            );

            const notedDateSet = new Set(
                relevantDailyNotes.map((n) => String(n.date).slice(0, 10)),
            );
            const notedTradeIdSet = new Set(
                recentTradeNotes
                    .filter((tn) => (tn.content && tn.content.trim().length > 0) || Boolean(tn.setup) || Boolean(tn.lessons))
                    .map((tn) => tn.tradeId),
            );

            let latestEntryMs: number | null = null;
            if (relevantDailyNotes.length > 0) {
                const topDateStr = String(relevantDailyNotes[0].date).slice(0, 10);
                const parsed = Date.parse(`${topDateStr}T12:00:00Z`);
                if (Number.isFinite(parsed)) latestEntryMs = parsed;
            }
            if (recentTradeNotes.length > 0 && recentTradeNotes[0].updatedAt) {
                const tnMs = new Date(recentTradeNotes[0].updatedAt).getTime();
                if (Number.isFinite(tnMs) && (latestEntryMs === null || tnMs > latestEntryMs)) {
                    latestEntryMs = tnMs;
                }
            }
            if (latestEntryMs !== null) {
                daysSinceLastJournal = Math.max(
                    0,
                    Math.floor((Date.now() - latestEntryMs) / 86_400_000),
                );
            }

            if (recentTrades.length > 0) {
                let jTrades = 0;
                let jWins = 0;
                let jPnl = 0;
                let uTrades = 0;
                let uWins = 0;
                let uPnl = 0;

                for (const t of recentTrades) {
                    const closeDt = t.closeTime ? new Date(t.closeTime) : null;
                    if (!closeDt) continue;
                    const dateStr = closeDt.toISOString().slice(0, 10);
                    const pnl =
                        t.netPnl !== null && t.netPnl !== undefined
                            ? Number(t.netPnl)
                            : Number(t.profit || 0) +
                              Number(t.commission || 0) +
                              Number(t.swap || 0) +
                              Number(t.fees || 0);

                    const hasJournalForTrade = notedTradeIdSet.has(t.id) || notedDateSet.has(dateStr);
                    if (closeDt >= since14d && !hasJournalForTrade) {
                        unjournaledRecentTradesCount += 1;
                    }

                    if (notedDateSet.has(dateStr)) {
                        jTrades += 1;
                        if (pnl > 0) jWins += 1;
                        jPnl += pnl;
                    } else {
                        uTrades += 1;
                        if (pnl > 0) uWins += 1;
                        uPnl += pnl;
                    }
                }

                if (jTrades >= 2) {
                    journaledDaysWinRate = Number(((jWins / jTrades) * 100).toFixed(1));
                    journaledDaysNetPnl = Number(jPnl.toFixed(2));
                }
                if (uTrades >= 2) {
                    unjournaledDaysWinRate = Number(((uWins / uTrades) * 100).toFixed(1));
                    unjournaledDaysNetPnl = Number(uPnl.toFixed(2));
                }
            }
        } catch (err: any) {
            this.logger.warn(
                `Failed to compute extended journal behavior for account ${accountId}: ${err?.message || err}`,
            );
        }

        let journalStatus: JournalBehaviorMetrics['journalStatus'] = 'MODERATE';
        if (dailyNotesCount === 0 && tradeNotesCount === 0) {
            journalStatus = 'EMPTY';
        } else if (
            (daysSinceLastJournal !== null && daysSinceLastJournal >= 3) ||
            journalCoveragePct < 35
        ) {
            journalStatus = 'NEGLECTED';
        } else if (journalCoveragePct >= 65 && (daysSinceLastJournal ?? 0) <= 2) {
            journalStatus = 'STRONG';
        }

        return {
            daysSinceLastJournal,
            unjournaledRecentTradesCount,
            journaledDaysWinRate,
            unjournaledDaysWinRate,
            journaledDaysNetPnl,
            unjournaledDaysNetPnl,
            journalCoveragePct,
            dailyNotesCount,
            tradeNotesCount,
            activeDaysCount,
            journalStatus,
        };
    }

    private async invokeLlmForInsights(
        systemPrompt: string,
        userPrompt: string,
        accountId: string,
    ): Promise<NormalizedAiInsightsPayload | null> {
        const geminiToken =
            this.configService.get<string>('GEMINI_API_KEY') ||
            this.configService.get<string>('api_token_gemin');

        if (geminiToken) {
            try {
                const body = {
                    systemInstruction: {
                        parts: [{ text: systemPrompt }],
                    },
                    contents: [
                        {
                            parts: [{ text: userPrompt }],
                        },
                    ],
                    generationConfig: {
                        temperature: 0.15,
                        responseMimeType: 'application/json',
                        responseSchema: {
                            type: 'object',
                            properties: {
                                headline: { type: 'string' },
                                insights: {
                                    type: 'array',
                                    items: {
                                        type: 'object',
                                        properties: {
                                            title: { type: 'string' },
                                            category: {
                                                type: 'string',
                                                enum: ['RISK', 'EDGE', 'JOURNAL', 'DISCIPLINE', 'PSYCHOLOGY'],
                                            },
                                            text: { type: 'string' },
                                            severity: {
                                                type: 'string',
                                                enum: ['green', 'yellow', 'red'],
                                            },
                                            evidence: { type: 'string' },
                                            ctaPath: { type: 'string' },
                                            ctaLabel: { type: 'string' },
                                        },
                                        required: ['text', 'severity'],
                                    },
                                },
                                actions: {
                                    type: 'array',
                                    items: { type: 'string' },
                                },
                                notify: { type: 'boolean' },
                            },
                            required: ['headline', 'insights', 'actions', 'notify'],
                        },
                    },
                };

                const configuredModel = (
                    this.configService.get<string>('GEMINI_MODEL') || ''
                ).trim();
                const remappedConfigured =
                    configuredModel.toLowerCase() === 'gemini-2.5-flash-lite'
                        ? 'gemini-3.5-flash-lite'
                        : configuredModel;
                const safeConfiguredModel =
                    remappedConfigured.toLowerCase().startsWith('gemini') &&
                    remappedConfigured.toLowerCase() !== 'gemini-3.8-flash' &&
                    remappedConfigured.toLowerCase() !== 'gemini-3.1-flash-lite'
                        ? remappedConfigured
                        : 'gemini-2.5-flash';
                const candidates = [
                    safeConfiguredModel,
                    'gemini-2.5-flash',
                    'gemini-3.5-flash-lite',
                ].filter((m, idx, arr) => arr.indexOf(m) === idx);

                let response: any = null;
                let lastErr: any = null;
                for (let i = 0; i < candidates.length; i++) {
                    const candidateModel = candidates[i];
                    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent`;
                    try {
                        this.logger.log(
                            `Requesting insights from Gemini API (${candidateModel}) for account ${accountId}...`,
                        );
                        response = await firstValueFrom(
                            this.httpService.post(url, body, {
                                headers: {
                                    'Content-Type': 'application/json',
                                    'x-goog-api-key': geminiToken,
                                },
                                timeout: 45000,
                            }),
                        );
                        break;
                    } catch (err: any) {
                        lastErr = err;
                        const status = Number(err?.response?.status);
                        if (status === 400 || status === 401 || status === 403) {
                            throw err;
                        }
                        const retryable =
                            status === 404 ||
                            status === 503 ||
                            status === 429 ||
                            err?.code === 'ECONNABORTED';
                        if (!retryable || i === candidates.length - 1) {
                            throw err;
                        }
                        this.logger.warn(
                            `Gemini API (${candidateModel}) unavailable (${status || err?.code || err?.message}). Retrying with ${candidates[i + 1]}...`,
                        );
                    }
                }
                if (!response) {
                    throw lastErr || new Error('No response returned from Gemini API');
                }

                const candidate = response.data?.candidates?.[0];
                const contentText = candidate?.content?.parts?.[0]?.text;
                if (!contentText) {
                    throw new Error('No text content returned from Gemini API');
                }

                const cleanJson = contentText
                    .replace(/```json/gi, '')
                    .replace(/```/g, '')
                    .trim();
                const parsed = JSON.parse(cleanJson);
                const result = normalizeInsightsPayload(parsed);
                if (result) {
                    return result;
                }
            } catch (geminiErr: any) {
                this.logger.warn(
                    `Gemini API insight generation skipped/failed: ${geminiErr?.message || geminiErr}`,
                );
            }
        }

        // --- Optional Fallback Remote/Local LLaMA endpoint (only if explicitly configured) ---
        const iaEndpoint = this.configService.get<string>('IA_ENDPOINT');
        const iaApiKey = this.configService.get<string>('IA_API_KEY');
        if (!iaEndpoint) {
            return null;
        }

        const isProd = this.configService.get<string>('NODE_ENV') === 'production';
        const isLocal =
            iaEndpoint.startsWith('http://127.0.0.1') ||
            iaEndpoint.startsWith('http://localhost');
        if (isProd && iaEndpoint.startsWith('http://') && !isLocal) {
            throw new HttpException(
                'IA_ENDPOINT deve utilizar HTTPS em produção para proteger dados financeiros em trânsito.',
                HttpStatus.BAD_GATEWAY,
            );
        }

        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (iaApiKey) {
            headers['Authorization'] = `Bearer ${iaApiKey}`;
        }

        const body = {
            model: 'mistral',
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt },
            ],
            temperature: 0.25,
            n_predict: 700,
            max_tokens: 700,
            response_format: { type: 'json_object' },
        };

        try {
            this.logger.log(
                `Requesting insights from Remote IA Endpoint at ${iaEndpoint} for account ${accountId}...`,
            );
            const response = await firstValueFrom(
                this.httpService.post(iaEndpoint, body, {
                    headers,
                    timeout: 60000,
                }),
            );
            const contentString = response.data?.choices?.[0]?.message?.content || '{}';
            const cleanString = contentString
                .replace(/```json/gi, '')
                .replace(/```/g, '')
                .trim();
            const parsed = JSON.parse(cleanString);
            return normalizeInsightsPayload(parsed);
        } catch (err: any) {
            this.logger.warn(
                `Remote IA Endpoint insight fallback failed: ${err?.message || err}`,
            );
            return null;
        }
    }

    async generateDashboardInsight(options: {
        userId: string;
        accountId: string;
        triggerType: AiInsightTriggerType;
        importCount?: number;
        importSymbols?: string[];
        logId?: number;
        locale?: AiInsightLocale;
        metricsOverride?: any;
        notifyUser?: boolean;
    }): Promise<AiInsightEntity | null> {
        const { userId, accountId, triggerType } = options;
        const lockKey = `${userId}:${accountId}`;
        if (this.inFlightKeys.has(lockKey)) {
            this.logger.debug(`Insight generation already in flight for ${lockKey}`);
            return null;
        }
        this.inFlightKeys.add(lockKey);

        try {
            const locale = await this.resolveUserLocale(userId, options.locale);
            const userPlan = await this.planPermissionService.getUserPlan(userId);
            const isAdvancedPlan =
                userPlan === PlanTier.PREMIUM || userPlan === PlanTier.PRO;

            let snapshot: TraderPerformanceSnapshot | null = null;
            if (this.aiTradeAnalyzer && !options.metricsOverride) {
                snapshot = await this.aiTradeAnalyzer.buildSnapshot(userId, accountId);
            }

            const effectiveMetrics: any = snapshot || options.metricsOverride || {};
            const journalBehavior = await this.computeJournalBehavior(
                userId,
                accountId,
                snapshot || effectiveMetrics,
            );
            const consistency = this.scoringService
                ? await this.scoringService
                      .calculateHealthScore(userId, { accountId: accountId || undefined, days: 14 })
                      .catch(() => null)
                : null;

            // Compute compact Trend Alignment summary from recent closed trades for deep-study charts & LLM
            let trendSummary: {
                withTrendTrades: number;
                withTrendWr: number;
                withTrendPnl: number;
                counterTrendTrades: number;
                counterTrendWr: number;
                counterTrendPnl: number;
                rangeTrades: number;
                rangePnl: number;
            } | null = null;
            if (this.tradeRepo) {
                try {
                    const targetAccountIds = accountId
                        ? [accountId]
                        : this.accountRepo
                          ? (
                                await this.accountRepo.find({
                                    where: { userId, isArchived: false },
                                    select: ['id'],
                                })
                            ).map((a) => a.id)
                          : [];
                    if (targetAccountIds.length > 0) {
                        const recentForTrend = await this.tradeRepo.find({
                            where: { accountId: In(targetAccountIds), status: 'CLOSED' },
                            order: { closeTime: 'DESC' },
                            take: 80,
                            select: ['id', 'profit', 'commission', 'swap', 'netPnl', 'trendAlignment'],
                        });
                        const tagged = recentForTrend.filter((t) => Boolean(t.trendAlignment));
                        if (tagged.length >= 2) {
                            const agg = { wt: 0, wtw: 0, wtp: 0, ct: 0, ctw: 0, ctp: 0, rt: 0, rp: 0 };
                            for (const tr of tagged) {
                                const net = Number(tr.netPnl ?? (Number(tr.profit || 0) + Number(tr.commission || 0) + Number(tr.swap || 0)));
                                if (tr.trendAlignment === 'WITH_TREND') {
                                    agg.wt++;
                                    if (net > 0) agg.wtw++;
                                    agg.wtp += net;
                                } else if (tr.trendAlignment === 'COUNTER_TREND') {
                                    agg.ct++;
                                    if (net > 0) agg.ctw++;
                                    agg.ctp += net;
                                } else if (tr.trendAlignment === 'RANGE_MARKET') {
                                    agg.rt++;
                                    agg.rp += net;
                                }
                            }
                            trendSummary = {
                                withTrendTrades: agg.wt,
                                withTrendWr: agg.wt > 0 ? Number(((agg.wtw / agg.wt) * 100).toFixed(1)) : 0,
                                withTrendPnl: Number(agg.wtp.toFixed(2)),
                                counterTrendTrades: agg.ct,
                                counterTrendWr: agg.ct > 0 ? Number(((agg.ctw / agg.ct) * 100).toFixed(1)) : 0,
                                counterTrendPnl: Number(agg.ctp.toFixed(2)),
                                rangeTrades: agg.rt,
                                rangePnl: Number(agg.rp.toFixed(2)),
                            };
                        }
                    }
                } catch {
                    trendSummary = null;
                }
            }

            const totalTrades = Number(effectiveMetrics?.totalTrades || 0);
            if (totalTrades === 0 && !options.metricsOverride && triggerType !== 'MANUAL') {
                return null;
            }

            const promptInput = {
                triggerType,
                importContext:
                    triggerType === 'IMPORT'
                        ? {
                              importedTradesCount: options.importCount || 1,
                              importedSymbols: (options.importSymbols || []).slice(0, 6),
                          }
                        : undefined,
                tier: userPlan,
                performance: snapshot
                    ? {
                          accountLabel: snapshot.accountLabel,
                          currency: snapshot.currency,
                          totalTrades: snapshot.totalTrades,
                          wins: snapshot.wins,
                          losses: snapshot.losses,
                          winRate: snapshot.winRate,
                          netPnl: snapshot.netPnl,
                          profitFactor: snapshot.profitFactor,
                          expectancy: snapshot.expectancy,
                          payoffRatio: snapshot.payoffRatio,
                          maxDrawdown: snapshot.maxDrawdown,
                          slDisciplinePct: snapshot.slDisciplinePct,
                          currentStreak: snapshot.currentStreak,
                          maxLossStreak: snapshot.maxLossStreak,
                          recent7d: snapshot.recent7d,
                          recent14d: snapshot.recent14d,
                          bestSymbol: snapshot.bestSymbol,
                          worstSymbol: snapshot.worstSymbol,
                          bestSession: snapshot.bestSession,
                          worstSession: snapshot.worstSession,
                          topSetups: snapshot.topSetups,
                          topLessons: snapshot.topLessons,
                          overtradingDaysCount: snapshot.overtradingDays.length,
                          adversePsychSummary: snapshot.adversePsychSummary,
                          torexScore: snapshot.torexScore,
                          healthScore: snapshot.healthScore,
                      }
                    : effectiveMetrics,
                journalBehavior,
                consistency: consistency
                    ? {
                          score: consistency.score,
                          grade: consistency.grade,
                          pillars: consistency.pillars,
                          metrics: consistency.metrics,
                      }
                    : undefined,
                trendSummary: trendSummary || undefined,
            };

            const systemPrompt = getInsightSystemPrompt(isAdvancedPlan, locale);
            const userPrompt = buildUserPrompt(JSON.stringify(promptInput, null, 2), locale);

            let generatedBy: 'llm' | 'deterministic' = 'llm';
            let result = await this.invokeLlmForInsights(systemPrompt, userPrompt, accountId);

            if (!result) {
                generatedBy = 'deterministic';
                result = buildDeterministicDashboardInsights(
                    snapshot || effectiveMetrics,
                    journalBehavior,
                    locale,
                    triggerType,
                );
            }

            const activeDaysCount = Number(
                journalBehavior.activeDaysCount || snapshot?.activeDaysCount || 0,
            );
            const eligibility = await this.evaluateDashboardEligibility({
                userId,
                totalTrades,
                activeDaysCount,
                recent14dTrades: Number(snapshot?.recent14d?.trades || 0),
                dailyNotesCount: Number(journalBehavior.dailyNotesCount || 0),
            });
            const hasAlertOccasion = Boolean(
                result.notify ||
                    result.insights.some((i) => i.severity === 'red' || i.severity === 'yellow') ||
                    (consistency?.metrics?.slWidenedTrades ?? 0) > 0 ||
                    (consistency?.metrics?.slRemovedTrades ?? 0) > 0 ||
                    (consistency && consistency.score < 78) ||
                    (trendSummary && trendSummary.counterTrendPnl < -50),
            );

            const metadata = {
                generatedBy,
                journalCoveragePct: journalBehavior.journalCoveragePct,
                daysSinceLastJournal: journalBehavior.daysSinceLastJournal,
                unjournaledRecentTradesCount: journalBehavior.unjournaledRecentTradesCount,
                journalStatus: journalBehavior.journalStatus,
                journaledDaysWinRate: journalBehavior.journaledDaysWinRate,
                unjournaledDaysWinRate: journalBehavior.unjournaledDaysWinRate,
                totalTrades,
                activeDaysCount,
                winRate: Number(effectiveMetrics?.winRate || 0),
                profitFactor: Number(effectiveMetrics?.profitFactor || 0),
                netPnl: Number(effectiveMetrics?.netPnl || 0),
                torexScore: effectiveMetrics?.torexScore ?? null,
                consistencyScore: consistency?.score ?? null,
                consistencyGrade: consistency?.grade ?? null,
                consistencyPillars: consistency?.pillars ?? null,
                slWidenedTrades: consistency?.metrics?.slWidenedTrades ?? 0,
                slRemovedTrades: consistency?.metrics?.slRemovedTrades ?? 0,
                slViolationCostUsd: consistency?.metrics?.slViolationCostUsd ?? 0,
                avgRMultiple: consistency?.metrics?.avgRMultiple ?? null,
                avgExitEfficiencyPct: consistency?.metrics?.avgExitEfficiencyPct ?? null,
                trendSummary,
                deepStudyVerified: eligibility.curatedDataReady && result.insights.length > 0,
                consistentUserAccess: eligibility.consistentUserAccess,
                eligibleForDashboard:
                    eligibility.eligible && hasAlertOccasion && result.insights.length > 0,
                hasAlertOccasion,
                currency: effectiveMetrics?.currency || 'USD',
                accountLabel: effectiveMetrics?.accountLabel || null,
                importCount: options.importCount ?? null,
                importSymbols: options.importSymbols?.slice(0, 6) ?? null,
                notifyRequested: Boolean(result.notify),
            };

            const insightEntity = this.aiInsightRepo.create({
                userId,
                accountId,
                importLogId: options.logId,
                triggerType,
                locale,
                headline: result.headline,
                insights: result.insights,
                actions: result.actions,
                metadata,
            });

            const saved = await this.aiInsightRepo.save(insightEntity);
            await this.invalidateInsightCaches(userId, accountId);
            this.logger.log(
                `AI Insights (${generatedBy}, ${triggerType}) saved for user=${userId} account=${accountId}`,
            );

            const hasRedSeverity = result.insights.some((i) => i.severity === 'red');
            const shouldNotify =
                Boolean(options.notifyUser) ||
                (triggerType === 'IMPORT' && result.notify);

            if (shouldNotify) {
                await this.dispatchInsightNotifications({
                    userId,
                    triggerType,
                    locale,
                    headline: result.headline,
                    hasRedSeverity,
                    importCount: options.importCount,
                    journalBehavior,
                    insightId: saved.id,
                });
            }

            return saved;
        } finally {
            this.inFlightKeys.delete(lockKey);
        }
    }

    private async dispatchInsightNotifications(params: {
        userId: string;
        triggerType: AiInsightTriggerType;
        locale: AiInsightLocale;
        headline: string;
        hasRedSeverity: boolean;
        importCount?: number;
        journalBehavior: JournalBehaviorMetrics;
        insightId: string;
    }) {
        const {
            userId,
            triggerType,
            locale,
            headline,
            hasRedSeverity,
            importCount,
            journalBehavior,
            insightId,
        } = params;
        const isEn = locale === 'en';
        const notifType = hasRedSeverity ? 'WARNING' : 'INFO';

        let inAppTitle: string;
        let inAppMessage: string;
        let pushTitle: string;
        let pushBody: string;
        let pushTag: string;

        if (triggerType === 'IMPORT') {
            const countLabel = Math.max(1, Number(importCount) || 1);
            inAppTitle = isEn
                ? `✨ Torex AI analyzed ${countLabel} imported trade${countLabel > 1 ? 's' : ''}`
                : `✨ Torex AI analisou ${countLabel} operação${countLabel > 1 ? 'ões' : ''} importada${countLabel > 1 ? 's' : ''}`;
            inAppMessage = headline;
            pushTag = 'ai-import-insight';
            pushTitle = isEn
                ? 'New AI insight after trade sync'
                : 'Novo insight da Torex AI pós-importação';
            pushBody = isEn
                ? `${countLabel} new execution${countLabel > 1 ? 's' : ''} analyzed. Open your Dashboard to inspect edge & journal signals.`
                : `${countLabel} nova${countLabel > 1 ? 's' : ''} operação${countLabel > 1 ? 'ões' : ''} analisada${countLabel > 1 ? 's' : ''}. Veja os novos sinais no Dashboard.`;
        } else {
            const neglectedJournal =
                journalBehavior.journalStatus === 'NEGLECTED' ||
                journalBehavior.journalStatus === 'EMPTY';
            inAppTitle = neglectedJournal
                ? isEn
                    ? '📓 Torex AI: note on your Journal & consistency'
                    : '📓 Torex AI: novo insight sobre o seu Diário e consistência'
                : isEn
                  ? '🧠 New Torex AI insights'
                  : '🧠 Novos insights da Torex AI';
            inAppMessage = headline;
            pushTag = 'ai-periodic-insight';
            pushTitle = neglectedJournal
                ? isEn
                    ? 'Torex AI · Journal check-in'
                    : 'Torex AI · Dica sobre o seu Diário'
                : isEn
                  ? 'Torex AI · New insight ready'
                  : 'Torex AI · Novo insight pronto';
            pushBody = neglectedJournal
                ? isEn
                    ? 'Your recent trades need a quick Journal note. Open your Dashboard to see what Torex AI noticed.'
                    : 'Suas operações recentes pedem uma nota rápida no Diário. Abra o Dashboard para ver o que a Torex AI notou.'
                : isEn
                  ? 'Torex AI prepared new insights based on your recent trades. Tap to view.'
                  : 'A Torex AI preparou novos insights com base nas suas operações recentes. Toque para ver.';
        }

        try {
            await this.notificationsService.create(
                userId,
                {
                    title: inAppTitle,
                    message: inAppMessage,
                    type: notifType as any,
                    actionUrl: '/dashboard#ai-insights',
                    actionLabel: isEn ? 'View Torex AI Insights' : 'Ver Insights da Torex AI',
                    metadata: {
                        category: 'ai_dashboard_insight',
                        insightId,
                        triggerType,
                    },
                },
                { skipEmail: true },
            );
        } catch (err: any) {
            this.logger.warn(
                `Failed to create in-app AI notification for ${userId}: ${err?.message || err}`,
            );
        }

        if (this.pushProducer) {
            try {
                const canPush = await this.pushProducer.reservePushQuota(userId, pushTag);
                if (canPush) {
                    await this.pushProducer.enqueueRawPush(
                        {
                            userId,
                            title: pushTitle,
                            body: pushBody,
                            url: '/dashboard?from=ai_insight#ai-insights',
                            tag: pushTag,
                            actionLabel: isEn ? 'Open Dashboard' : 'Ver no Dashboard',
                            priority: hasRedSeverity ? 'high' : 'normal',
                        },
                        {
                            jobId: `${pushTag}:${userId}:${Math.floor(Date.now() / 60_000)}`,
                        },
                    );
                }
            } catch (err: any) {
                this.logger.warn(
                    `Failed to enqueue Web Push for AI insight (${userId}): ${err?.message || err}`,
                );
            }
        }
    }

    /**
     * Legacy entrypoint preserved for backward compatibility with POST /ai/generate.
     */
    async generateInsights(accountId: string, userId: string, metrics: any, logId?: number) {
        return this.generateDashboardInsight({
            userId,
            accountId,
            triggerType: 'MANUAL',
            metricsOverride: metrics,
            logId,
            notifyUser: false,
        });
    }

    async getInsightsByAccount(accountId: string) {
        return this.aiInsightRepo.find({
            where: { accountId },
            order: { createdAt: 'DESC' },
            take: 10,
        });
    }

    @OnEvent('trades.imported', { async: true })
    handleTradesImportedEvent(event: {
        userId?: string;
        accountId?: string;
        count?: number;
        symbols?: string[];
        trades?: Array<{ symbol?: string }>;
        logId?: number;
    }) {
        const userId = String(event?.userId || '').trim();
        if (!userId) return;

        const accountKey = event?.accountId ? String(event.accountId).trim() : 'primary';
        const batchKey = `${userId}:${accountKey}`;
        const existing = this.pendingImports.get(batchKey);

        const eventTrades = Array.isArray(event.trades) ? event.trades : [];
        const addCount =
            eventTrades.length > 0
                ? eventTrades.length
                : Math.max(1, Number(event.count) || 1);

        const symbols = existing?.symbols || new Set<string>();
        if (Array.isArray(event.symbols)) {
            for (const s of event.symbols) {
                if (s) symbols.add(String(s).trim());
            }
        }
        for (const t of eventTrades) {
            if (t?.symbol) symbols.add(String(t.symbol).trim());
        }

        if (existing?.timer) {
            clearTimeout(existing.timer);
        }

        const timer = setTimeout(() => {
            this.processPendingImportInsight(batchKey).catch((err) => {
                this.logger.warn(
                    `Failed processing post-import AI insight (${batchKey}): ${err?.message || err}`,
                );
            });
        }, IMPORT_DEBOUNCE_MS);
        timer.unref?.();

        this.pendingImports.set(batchKey, {
            userId,
            accountId: event?.accountId,
            count: (existing?.count || 0) + addCount,
            symbols,
            logId: event.logId ?? existing?.logId,
            timer,
        });
    }

    async processPendingImportInsight(batchKey: string): Promise<AiInsightEntity | null> {
        const batch = this.pendingImports.get(batchKey);
        if (!batch) return null;
        if (batch.timer) clearTimeout(batch.timer);
        this.pendingImports.delete(batchKey);

        const account = await this.resolveTargetAccount(batch.userId, batch.accountId);
        const resolvedAccountId = account?.id || batch.accountId;
        if (!resolvedAccountId) return null;

        return this.generateDashboardInsight({
            userId: batch.userId,
            accountId: resolvedAccountId,
            triggerType: 'IMPORT',
            importCount: batch.count,
            importSymbols: Array.from(batch.symbols),
            logId: batch.logId,
            notifyUser: true,
        });
    }

    @OnEvent('journal.updated', { async: true })
    handleJournalUpdatedEvent(event: {
        userId?: string;
        accountId?: string;
        kind?: string;
    }) {
        const userId = String(event?.userId || '').trim();
        if (!userId) return;

        const accountKey = event?.accountId ? String(event.accountId).trim() : 'primary';
        const batchKey = `${userId}:${accountKey}`;
        const lastRun = this.lastJournalAutoRunAt.get(batchKey) || 0;
        if (Date.now() - lastRun < JOURNAL_AUTO_COOLDOWN_MS) {
            return;
        }

        const existing = this.pendingJournals.get(batchKey);
        if (existing?.timer) clearTimeout(existing.timer);

        const timer = setTimeout(() => {
            this.processPendingJournalInsight(batchKey).catch((err) => {
                this.logger.warn(
                    `Failed processing journal-triggered AI insight (${batchKey}): ${err?.message || err}`,
                );
            });
        }, JOURNAL_DEBOUNCE_MS);
        timer.unref?.();

        this.pendingJournals.set(batchKey, {
            userId,
            accountId: event?.accountId,
            kind: event?.kind || 'journal',
            timer,
        });
    }

    async processPendingJournalInsight(batchKey: string): Promise<AiInsightEntity | null> {
        const batch = this.pendingJournals.get(batchKey);
        if (!batch) return null;
        if (batch.timer) clearTimeout(batch.timer);
        this.pendingJournals.delete(batchKey);

        const account = await this.resolveTargetAccount(batch.userId, batch.accountId);
        const resolvedAccountId = account?.id || batch.accountId;
        if (!resolvedAccountId) return null;

        this.lastJournalAutoRunAt.set(batchKey, Date.now());

        return this.generateDashboardInsight({
            userId: batch.userId,
            accountId: resolvedAccountId,
            triggerType: 'JOURNAL',
            notifyUser: false,
        });
    }

    @Cron('0 */6 * * *')
    async runPeriodicBehavioralInsights(): Promise<number> {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return 0;
        if (!this.tradeRepo || !this.accountRepo) return 0;

        let generatedCount = 0;
        try {
            const since14d = new Date(Date.now() - 14 * 86_400_000);
            const activeAccountRows = await this.tradeRepo
                .createQueryBuilder('t')
                .select('t.account_id', 'accountId')
                .addSelect('MAX(t.close_time)', 'latestTradeAt')
                .where('t.status = :status', { status: 'CLOSED' })
                .andWhere('t.close_time >= :since', { since: since14d })
                .groupBy('t.account_id')
                .orderBy('MAX(t.close_time)', 'DESC')
                .limit(40)
                .getRawMany<{ accountId: string; latestTradeAt: string }>();

            if (activeAccountRows.length === 0) return 0;

            const accounts = await this.accountRepo.find({
                where: {
                    id: In(activeAccountRows.map((r) => r.accountId)),
                    isArchived: false,
                },
            });
            const accountMap = new Map(accounts.map((a) => [a.id, a]));

            for (const row of activeAccountRows) {
                const account = accountMap.get(row.accountId);
                if (!account?.userId) continue;

                try {
                    const hasAccess = await this.planPermissionService.checkPermission(
                        account.userId,
                        PlanTier.BASIC,
                    );
                    if (!hasAccess) continue;

                    const lastInsight = await this.aiInsightRepo.findOne({
                        where: { accountId: account.id },
                        order: { createdAt: 'DESC' },
                    });

                    const now = Date.now();
                    const lastCreatedMs = lastInsight?.createdAt
                        ? new Date(lastInsight.createdAt).getTime()
                        : 0;
                    const ageMs = now - lastCreatedMs;
                    const latestTradeMs = row.latestTradeAt
                        ? new Date(row.latestTradeAt).getTime()
                        : 0;

                    let latestNoteMs = 0;
                    if (this.dailyNoteRepo && typeof this.dailyNoteRepo.findOne === 'function') {
                        const latestNote = await this.dailyNoteRepo.findOne({
                            where: { userId: account.userId },
                            order: { updatedAt: 'DESC' },
                        });
                        if (latestNote?.updatedAt) {
                            latestNoteMs = new Date(latestNote.updatedAt).getTime();
                        }
                    }

                    const hasNewerActivity =
                        Math.max(latestTradeMs, latestNoteMs) > lastCreatedMs;
                    const isEligible =
                        !lastInsight ||
                        ageMs >= 24 * 3600_000 ||
                        (ageMs >= 12 * 3600_000 && hasNewerActivity);

                    if (!isEligible) continue;

                    const lastPeriodicNotify =
                        this.lastPeriodicNotifyAt.get(account.userId) || 0;
                    const allowNotify =
                        now - lastPeriodicNotify >= PERIODIC_NOTIFY_COOLDOWN_MS;

                    const saved = await this.generateDashboardInsight({
                        userId: account.userId,
                        accountId: account.id,
                        triggerType: 'SCHEDULED',
                        notifyUser: false, // generateDashboardInsight also notifies if result.notify && triggerType === 'SCHEDULED'
                    });

                    if (saved) {
                        generatedCount += 1;
                        const journalStatus = saved.metadata?.journalStatus;
                        const daysGap = Number(saved.metadata?.daysSinceLastJournal ?? 0);
                        const hasRed = (saved.insights || []).some((i) => i.severity === 'red');
                        if (allowNotify && (hasRed || journalStatus === 'NEGLECTED' || daysGap >= 3 || Boolean(saved.metadata?.notifyRequested))) {
                            this.lastPeriodicNotifyAt.set(account.userId, now);
                            const locale = (saved.locale === 'en' ? 'en' : 'pt') as AiInsightLocale;
                            await this.dispatchInsightNotifications({
                                userId: account.userId,
                                triggerType: 'SCHEDULED',
                                locale,
                                headline: saved.headline,
                                hasRedSeverity: hasRed,
                                journalBehavior: {
                                    daysSinceLastJournal: saved.metadata?.daysSinceLastJournal ?? null,
                                    unjournaledRecentTradesCount: Number(saved.metadata?.unjournaledRecentTradesCount || 0),
                                    journaledDaysWinRate: saved.metadata?.journaledDaysWinRate ?? null,
                                    unjournaledDaysWinRate: saved.metadata?.unjournaledDaysWinRate ?? null,
                                    journaledDaysNetPnl: null,
                                    unjournaledDaysNetPnl: null,
                                    journalCoveragePct: Number(saved.metadata?.journalCoveragePct || 0),
                                    dailyNotesCount: 0,
                                    tradeNotesCount: 0,
                                    activeDaysCount: 0,
                                    journalStatus: journalStatus || 'MODERATE',
                                },
                                insightId: saved.id,
                            });
                        }
                    }
                } catch (err: any) {
                    this.logger.warn(
                        `Periodic insight skipped for account ${account.id}: ${err?.message || err}`,
                    );
                }
            }
        } catch (err: any) {
            this.logger.warn(`Periodic behavioral insights cron error: ${err?.message || err}`);
        }
        return generatedCount;
    }

    private async evaluateDashboardEligibility(params: {
        userId: string;
        totalTrades: number;
        activeDaysCount: number;
        recent14dTrades?: number;
        dailyNotesCount?: number;
    }): Promise<{
        curatedDataReady: boolean;
        consistentUserAccess: boolean;
        eligible: boolean;
    }> {
        const { userId, totalTrades, activeDaysCount, recent14dTrades = 0, dailyNotesCount = 0 } =
            params;
        const curatedDataReady = totalTrades >= 10 && activeDaysCount >= 3;

        let consistentUserAccess =
            activeDaysCount >= 3 || recent14dTrades >= 5 || dailyNotesCount >= 2;

        if (this.userRepo && typeof this.userRepo.findOne === 'function') {
            try {
                const user = await this.userRepo.findOne({
                    where: { id: userId },
                    select: ['id', 'createdAt', 'lastLoginAt', 'lastActiveAt'],
                });
                if (user) {
                    const now = Date.now();
                    if (user.createdAt) {
                        const accountAgeDays =
                            (now - new Date(user.createdAt).getTime()) / 86_400_000;
                        if (accountAgeDays < 3) {
                            consistentUserAccess = false;
                        }
                    }
                    const latestTouch = user.lastActiveAt || user.lastLoginAt;
                    if (latestTouch) {
                        const daysSinceTouch =
                            (now - new Date(latestTouch).getTime()) / 86_400_000;
                        if (daysSinceTouch > 7) {
                            consistentUserAccess = false;
                        }
                    }
                }
            } catch {
                // ignore user lookup errors and keep behavioral recurrence check
            }
        }

        return {
            curatedDataReady,
            consistentUserAccess,
            eligible: curatedDataReady && consistentUserAccess,
        };
    }

    async getDashboardInsight(
        userId: string,
        accountId?: string,
        locale: AiInsightLocale = 'pt',
    ): Promise<DashboardAiInsightResponse> {
        const cKey = this.cacheKey(userId, accountId, locale);
        if (this.cacheManager) {
            try {
                const cached = await this.cacheManager.get<DashboardAiInsightResponse>(cKey);
                if (cached) return cached;
            } catch {
                // ignore cache errors
            }
        }

        const accounts = this.accountRepo
            ? await this.accountRepo.find({
                  where: { userId, isArchived: false },
                  order: { isPrimary: 'DESC', lastSeen: 'DESC', createdAt: 'DESC' },
              })
            : [];

        const targetAccounts = accountId
            ? accounts.filter((a) => a.id === accountId)
            : accounts;
        const targetIds = targetAccounts.map((a) => a.id);

        if (targetIds.length === 0) {
            return {
                insight: null,
                isGenerating: false,
                canRefresh: false,
                cooldownRemainingSec: 0,
                totalTrades: 0,
                accountCount: accounts.length,
            };
        }

        const totalTrades = this.tradeRepo
            ? await this.tradeRepo.count({
                  where: {
                      accountId: In(targetIds),
                      status: 'CLOSED',
                  },
              })
            : 0;

        if (totalTrades < 10) {
            return {
                insight: null,
                isGenerating: false,
                canRefresh: false,
                cooldownRemainingSec: 0,
                totalTrades,
                accountCount: accounts.length,
            };
        }

        const latestInsight = await this.aiInsightRepo.findOne({
            where: { accountId: In(targetIds) },
            order: { createdAt: 'DESC' },
        });

        const primaryAccountId = targetIds[0];
        const lockKey = `${userId}:${primaryAccountId}`;
        let isGenerating = this.inFlightKeys.has(lockKey);

        // Bootstrap automatically only when curated history exists (totalTrades >= 10)
        const shouldAutoBootstrap =
            totalTrades >= 10 &&
            (!latestInsight ||
                Date.now() - new Date(latestInsight.createdAt).getTime() > 48 * 3600_000);

        if (shouldAutoBootstrap && !isGenerating) {
            isGenerating = true;
            setImmediate(() => {
                this.generateDashboardInsight({
                    userId,
                    accountId: primaryAccountId,
                    triggerType: 'SCHEDULED',
                    locale,
                    notifyUser: false,
                }).catch((err) =>
                    this.logger.warn(
                        `Background dashboard insight bootstrap failed for ${primaryAccountId}: ${err?.message || err}`,
                    ),
                );
            });
        }

        // Strict display gate: hide stale (>72h), ineligible, or sporadic-access users
        let visibleInsight: AiInsightEntity | null = latestInsight || null;
        if (visibleInsight) {
            const ageMs = Date.now() - new Date(visibleInsight.createdAt).getTime();
            const meta: any = visibleInsight.metadata || {};
            const activeDaysMeta = Number(meta?.activeDaysCount ?? 3);
            const eligibility = await this.evaluateDashboardEligibility({
                userId,
                totalTrades: Number(meta?.totalTrades ?? totalTrades),
                activeDaysCount: activeDaysMeta,
            });

            if (
                ageMs > 72 * 3600_000 ||
                meta?.eligibleForDashboard === false ||
                !eligibility.consistentUserAccess
            ) {
                visibleInsight = null;
            }
        }

        const lastManual = this.lastManualRefreshAt.get(lockKey) || 0;
        const elapsedMs = Date.now() - lastManual;
        const cooldownRemainingSec =
            elapsedMs < MANUAL_REFRESH_COOLDOWN_MS
                ? Math.ceil((MANUAL_REFRESH_COOLDOWN_MS - elapsedMs) / 1000)
                : 0;

        const response: DashboardAiInsightResponse = {
            insight: visibleInsight,
            isGenerating,
            canRefresh: Boolean(visibleInsight) && totalTrades >= 10 && cooldownRemainingSec === 0 && !isGenerating,
            cooldownRemainingSec,
            totalTrades,
            accountCount: accounts.length,
        };

        if (!isGenerating && this.cacheManager) {
            this.cacheManager.set(cKey, response, DASHBOARD_CACHE_TTL_MS).catch(() => {});
        }

        return response;
    }

    async refreshDashboardInsight(
        userId: string,
        accountId?: string,
        locale: AiInsightLocale = 'pt',
    ): Promise<DashboardAiInsightResponse> {
        const account = await this.resolveTargetAccount(userId, accountId);
        if (!account) {
            return {
                insight: null,
                isGenerating: false,
                canRefresh: false,
                cooldownRemainingSec: 0,
                totalTrades: 0,
                accountCount: 0,
            };
        }

        const lockKey = `${userId}:${account.id}`;
        const lastManual = this.lastManualRefreshAt.get(lockKey) || 0;
        const elapsedMs = Date.now() - lastManual;

        if (elapsedMs < MANUAL_REFRESH_COOLDOWN_MS) {
            return this.getDashboardInsight(userId, accountId, locale);
        }

        this.lastManualRefreshAt.set(lockKey, Date.now());

        const generated = await this.generateDashboardInsight({
            userId,
            accountId: account.id,
            triggerType: 'MANUAL',
            locale,
            notifyUser: false,
        });

        await this.invalidateInsightCaches(userId, account.id);
        const totalTrades = this.tradeRepo
            ? await this.tradeRepo.count({
                  where: { accountId: account.id, status: 'CLOSED' },
              })
            : Number(generated?.metadata?.totalTrades || 0);

        return {
            insight: generated,
            isGenerating: false,
            canRefresh: false,
            cooldownRemainingSec: Math.ceil(MANUAL_REFRESH_COOLDOWN_MS / 1000),
            totalTrades,
            accountCount: 1,
        };
    }
}
