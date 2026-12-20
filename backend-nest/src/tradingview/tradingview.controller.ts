import {
    BadRequestException,
    Body,
    Controller,
    Get,
    InternalServerErrorException,
    Post,
    Query,
    Req,
    ServiceUnavailableException,
    UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { TradingViewService } from './tradingview.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlanGuard, RequirePlan } from '../payment/plan.guard';
import {
    BACKTEST_MAX_SESSIONS_BY_TIER,
    PlanPermissionService,
    PlanTier,
} from '../payment/plan-permission.service';
import { PrefetchCandlesDto } from './dto/tradingview.dto';

const DAY_MS = 86_400_000;
const SYMBOL_REGEX = /^[A-Za-z0-9:_./-]{1,40}$/;
const BROKER_REGEX = /^[A-Za-z0-9._:-]{1,48}$/;
const ALLOWED_TIMEFRAMES = new Set([
    '1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '1d', '1w', 'd', 'w', 'm',
    '1M', '1H', '2H', '4H', '1D', '1W', 'D', 'D1', 'W', 'W1', 'M',
    'M1', 'M3', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4',
    '1', '3', '5', '15', '30', '60', '120', '240',
]);

/** Replay history allowance per plan. Enforced on the server, not just displayed. */
export const REPLAY_LIMITS: Record<PlanTier, { maxDays: number; maxBars: number }> = {
    [PlanTier.FREE]: { maxDays: 15, maxBars: 350 },
    [PlanTier.BASIC]: { maxDays: 60, maxBars: 1200 },
    [PlanTier.PRO]: { maxDays: 365, maxBars: 2500 },
    [PlanTier.PREMIUM]: { maxDays: 365, maxBars: 2500 },
};

@Controller('tradingview')
@UseGuards(JwtAuthGuard, PlanGuard)
@RequirePlan(PlanTier.BASIC)
export class TradingViewController {
    constructor(
        private readonly tvService: TradingViewService,
        private readonly planPermissionService: PlanPermissionService,
    ) { }

    private validateSymbol(raw?: string): string {
        const clean = String(raw || '').trim();
        if (!clean || !SYMBOL_REGEX.test(clean) || clean.includes('..')) {
            throw new BadRequestException('Símbolo de ativo inválido.');
        }
        return clean;
    }

    private validateTimeframe(raw?: string, fallback: string = '1H'): string {
        const clean = String(raw ?? fallback).trim();
        if (!clean) return fallback;
        if (ALLOWED_TIMEFRAMES.has(clean)) return clean;
        const upper = clean.toUpperCase();
        if (clean !== '1m' && clean !== 'm' && ALLOWED_TIMEFRAMES.has(upper)) {
            return upper;
        }
        throw new BadRequestException('Timeframe inválido.');
    }

    private validateBrokerScope(raw?: string): string | undefined {
        if (raw === undefined || raw === null) return undefined;
        const clean = String(raw).trim();
        if (!clean) return undefined;
        if (!BROKER_REGEX.test(clean) || clean.includes('..')) {
            throw new BadRequestException('Identificador de corretora inválido.');
        }
        return clean;
    }

    private async limitsFor(req: any) {
        const userId = req?.user?.id || req?.user?.userId;
        const tier: PlanTier = userId ? await this.planPermissionService.getUserPlan(userId) : PlanTier.FREE;
        const limits = REPLAY_LIMITS[tier] ?? REPLAY_LIMITS[PlanTier.FREE];
        return { tier, ...limits, earliestTs: Date.now() - limits.maxDays * DAY_MS };
    }

    @Get('replay-limits')
    async getReplayLimits(@Req() req: any) {
        const { tier, maxDays, maxBars, earliestTs } = await this.limitsFor(req);
        return {
            tier,
            maxDays,
            maxBars,
            maxSessions: BACKTEST_MAX_SESSIONS_BY_TIER[tier] ?? 0,
            earliestTs,
            // ISO date; the client formats it in the user's locale.
            earliestDate: new Date(earliestTs).toISOString().slice(0, 10),
            isPaid: tier !== PlanTier.FREE,
        };
    }

    @Throttle({ default: { limit: 30, ttl: 60000 } })
    @Get('brokers')
    getIngestedBrokers() {
        return { brokers: this.tvService.listIngestedBrokers() };
    }

    @Throttle({ default: { limit: 30, ttl: 60000 } })
    @Get('search')
    async search(@Query('q') query: string, @Query('type') type: string, @Query('exchange') exchange: string) {
        const cleanQuery = String(query || '').replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 60);
        const cleanType = String(type || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
        const cleanExchange = String(exchange || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
        try {
            return await this.tvService.searchSymbols(cleanQuery, cleanType, cleanExchange);
        } catch (error) {
            throw new InternalServerErrorException('Pesquisa de ativos temporariamente indisponível.', { cause: error });
        }
    }

    @Throttle({ default: { limit: 60, ttl: 60000 } })
    @Get('candles')
    async getCandles(
        @Req() req: any,
        @Query('symbol') symbol: string,
        @Query('timeframe') timeframe: string,
        @Query('range') range: string,
        @Query('from') from?: string,
        @Query('to') to?: string,
        @Query('broker') broker?: string,
    ) {
        const validSymbol = this.validateSymbol(symbol);
        const validTimeframe = this.validateTimeframe(timeframe, '1H');
        const validBroker = this.validateBrokerScope(broker);

        const { tier, maxBars, earliestTs } = await this.limitsFor(req);
        const requested = parseInt(range, 10) || maxBars;
        const toTs = to ? parseInt(to, 10) : undefined;
        const parsedFromParam = from ? parseInt(from, 10) : undefined;

        if (tier === PlanTier.FREE && toTs !== undefined && toTs < earliestTs) {
            return [];
        }

        const fromTs =
            tier === PlanTier.FREE
                ? Math.max(earliestTs, parsedFromParam && parsedFromParam > 0 ? parsedFromParam : earliestTs)
                : parsedFromParam && parsedFromParam > 0
                  ? Math.max(0, parsedFromParam - 45 * DAY_MS)
                  : toTs && toTs < earliestTs
                    ? undefined
                    : earliestTs;

        try {
            return await this.tvService.getCandles(validSymbol, validTimeframe, {
                range: Math.min(Math.max(50, requested), maxBars),
                toTs,
                earliestTs: fromTs,
                brokerScope: validBroker,
            });
        } catch (error) {
            // Explicit outage: sanitized for user, technical cause logged in Admin
            throw new ServiceUnavailableException('Dados de mercado temporariamente indisponíveis.', { cause: error });
        }
    }

    /**
     * Paginated 500-candle historical batch endpoint for Replay & Backtesting sessions.
     * Supports cursor-based backward loading (`cursorTo`) and date-window bounding (`from`, `to`).
     */
    @Throttle({ default: { limit: 30, ttl: 60000 } })
    @Get('candles/batch')
    async getCandlesBatch(
        @Req() req: any,
        @Query('symbol') symbol: string,
        @Query('timeframe') timeframe: string = '15m',
        @Query('chunkSize') chunkSize?: string,
        @Query('chunkIndex') chunkIndex?: string,
        @Query('cursorTo') cursorTo?: string,
        @Query('from') from?: string,
        @Query('to') to?: string,
        @Query('broker') broker?: string,
    ) {
        const validSymbol = this.validateSymbol(symbol);
        const validTimeframe = this.validateTimeframe(timeframe, '15m');
        const validBroker = this.validateBrokerScope(broker);

        const { tier, maxBars, earliestTs } = await this.limitsFor(req);
        const parsedChunkSize = Math.min(Math.max(50, parseInt(chunkSize || '500', 10) || 500), maxBars);
        const parsedChunkIndex = Math.max(0, parseInt(chunkIndex || '0', 10) || 0);
        const parsedCursorTo = cursorTo ? parseInt(cursorTo, 10) : undefined;
        const parsedTo = to ? parseInt(to, 10) : undefined;
        const parsedFromParam = from ? parseInt(from, 10) : undefined;

        if (
            tier === PlanTier.FREE &&
            ((parsedTo !== undefined && parsedTo < earliestTs) ||
                (parsedCursorTo !== undefined && parsedCursorTo < earliestTs))
        ) {
            return { candles: [], hasMore: false, nextCursorTo: null, limitApplied: 'FREE_MAX_DAYS' };
        }

        // Preserve at least 45 days of pre-session lookback context before `from` on paid plans; FREE enforces strict earliestTs floor
        const lookbackSafeFrom =
            tier === PlanTier.FREE
                ? Math.max(earliestTs, parsedFromParam && parsedFromParam > 0 ? parsedFromParam : earliestTs)
                : parsedFromParam && parsedFromParam > 0
                  ? Math.max(0, parsedFromParam - 45 * DAY_MS)
                  : undefined;
        const effectiveEarliestTs =
            tier === PlanTier.FREE
                ? earliestTs
                : lookbackSafeFrom !== undefined ||
                    (parsedCursorTo && parsedCursorTo < earliestTs) ||
                    (parsedTo && parsedTo < earliestTs)
                  ? lookbackSafeFrom
                  : earliestTs;

        try {
            return await this.tvService.getCandlesBatch(validSymbol, validTimeframe, {
                chunkSize: parsedChunkSize,
                chunkIndex: parsedChunkIndex,
                cursorTo: parsedCursorTo,
                fromTs: lookbackSafeFrom ?? effectiveEarliestTs,
                toTs: parsedTo,
                earliestTs: effectiveEarliestTs,
                brokerScope: validBroker,
            });
        } catch (error) {
            throw new ServiceUnavailableException('Dados históricos temporariamente indisponíveis.', { cause: error });
        }
    }

    /**
     * Pre-warms server cache for multiple symbol/window batches during an MT5/Deriv Sync session creation.
     */
    @Throttle({ default: { limit: 15, ttl: 60000 } })
    @Post('candles/prefetch')
    async prefetchBatches(
        @Req() req: any,
        @Body() body: PrefetchCandlesDto,
    ) {
        const { maxBars, earliestTs } = await this.limitsFor(req);
        const items = Array.isArray(body?.items) ? body.items.slice(0, 8) : [];
        const results: Array<{ symbol: string; timeframe: string; bars: number; ok: boolean }> = [];

        for (const item of items) {
            const validSymbol = this.validateSymbol(item?.symbol);
            const tf = this.validateTimeframe(item?.timeframe, '15m');
            const validBroker = this.validateBrokerScope(item?.broker);
            const clampedChunk = Math.min(Math.max(50, item.chunkSize || 500), maxBars);
            try {
                const batch = await this.tvService.getCandlesBatch(validSymbol, tf, {
                    chunkSize: clampedChunk,
                    cursorTo: item.toTs,
                    toTs: item.toTs,
                    fromTs: item.fromTs,
                    earliestTs,
                    brokerScope: validBroker,
                });
                results.push({
                    symbol: validSymbol,
                    timeframe: tf,
                    bars: batch.candles.length,
                    ok: true,
                });
            } catch (_) {
                results.push({
                    symbol: validSymbol,
                    timeframe: tf,
                    bars: 0,
                    ok: false,
                });
            }
        }

        return { prefetched: results.filter(r => r.ok).length, results };
    }

    @Throttle({ default: { limit: 60, ttl: 60000 } })
    @Get('quote')
    async getQuote(@Query('symbol') symbol: string, @Query('broker') broker?: string) {
        const validSymbol = this.validateSymbol(symbol);
        const validBroker = this.validateBrokerScope(broker);
        try {
            return await this.tvService.getQuote(validSymbol, validBroker);
        } catch (error) {
            if (error instanceof ServiceUnavailableException) {
                throw error;
            }
            throw new InternalServerErrorException('Cotação temporariamente indisponível.', { cause: error });
        }
    }
}
