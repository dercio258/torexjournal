import { Injectable, Logger, Inject, ServiceUnavailableException } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { getQuantInternalHeaders } from '../common/security/security.config';

const DEFAULT_SYMBOL_MAP: Record<string, string> = {
    XAUUSD: 'OANDA:XAUUSD',
    EURUSD: 'OANDA:EURUSD',
    GBPUSD: 'OANDA:GBPUSD',
    USDJPY: 'OANDA:USDJPY',
    AUDUSD: 'OANDA:AUDUSD',
    USDCAD: 'OANDA:USDCAD',
    USDCHF: 'OANDA:USDCHF',
    NZDUSD: 'OANDA:NZDUSD',
    EURGBP: 'OANDA:EURGBP',
    EURJPY: 'OANDA:EURJPY',
    GBPJPY: 'OANDA:GBPJPY',
    BTCUSD: 'BINANCE:BTCUSDT',
    BTCUSDT: 'BINANCE:BTCUSDT',
    ETHUSD: 'BINANCE:ETHUSDT',
    ETHUSDT: 'BINANCE:ETHUSDT',
    SOLUSD: 'BINANCE:SOLUSDT',
    US30: 'OANDA:US30USD',
    NAS100: 'OANDA:NAS100USD',
    SPX500: 'OANDA:SPX500USD',
    GER40: 'OANDA:DE30EUR',
    UK100: 'OANDA:UK100GBP',
    USOIL: 'OANDA:WTICOUSD',
};

const TIMEFRAME_MAP: Record<string, string> = {
    '1m': '1',
    '1': '1',
    'M1': '1',
    '5m': '5',
    '5': '5',
    'M5': '5',
    '15m': '15',
    '15': '15',
    'M15': '15',
    '30m': '30',
    '30': '30',
    'M30': '30',
    '1h': '60',
    '1H': '60',
    '60': '60',
    'H1': '60',
    '2h': '120',
    '2H': '120',
    '120': '120',
    '4h': '240',
    '4H': '240',
    '240': '240',
    'H4': '240',
    '1d': '1D',
    '1D': '1D',
    'D': '1D',
    'D1': '1D',
    '1w': '1W',
    '1W': '1W',
    'W': '1W',
    '1M': '1M',
    'M': '1M',
};

/** Hard ceiling of bars per request, regardless of plan. */
const MAX_BARS_PER_REQUEST = 5000;

export interface Mt5SymbolCatalogEntry {
    id: string;
    symbol: string;
    description: string;
    exchange: string;
    type: 'cfd' | 'forex' | 'crypto' | 'index' | 'commodity';
}

export const CURATED_MT5_SYMBOLS: Mt5SymbolCatalogEntry[] = [
    { id: 'OANDA:XAUUSD', symbol: 'XAUUSD', description: 'Gold / US Dollar (Spot)', exchange: 'MT5', type: 'cfd' },
    { id: 'OANDA:XAGUSD', symbol: 'XAGUSD', description: 'Silver / US Dollar', exchange: 'MT5', type: 'cfd' },
    { id: 'OANDA:EURUSD', symbol: 'EURUSD', description: 'Euro / US Dollar', exchange: 'MT5', type: 'forex' },
    { id: 'OANDA:GBPUSD', symbol: 'GBPUSD', description: 'British Pound / US Dollar', exchange: 'MT5', type: 'forex' },
    { id: 'OANDA:USDJPY', symbol: 'USDJPY', description: 'US Dollar / Japanese Yen', exchange: 'MT5', type: 'forex' },
    { id: 'OANDA:AUDUSD', symbol: 'AUDUSD', description: 'Australian Dollar / US Dollar', exchange: 'MT5', type: 'forex' },
    { id: 'OANDA:USDCAD', symbol: 'USDCAD', description: 'US Dollar / Canadian Dollar', exchange: 'MT5', type: 'forex' },
    { id: 'OANDA:USDCHF', symbol: 'USDCHF', description: 'US Dollar / Swiss Franc', exchange: 'MT5', type: 'forex' },
    { id: 'OANDA:NZDUSD', symbol: 'NZDUSD', description: 'New Zealand Dollar / US Dollar', exchange: 'MT5', type: 'forex' },
    { id: 'OANDA:EURGBP', symbol: 'EURGBP', description: 'Euro / British Pound', exchange: 'MT5', type: 'forex' },
    { id: 'OANDA:EURJPY', symbol: 'EURJPY', description: 'Euro / Japanese Yen', exchange: 'MT5', type: 'forex' },
    { id: 'OANDA:GBPJPY', symbol: 'GBPJPY', description: 'British Pound / Japanese Yen', exchange: 'MT5', type: 'forex' },
    { id: 'OANDA:NAS100USD', symbol: 'NAS100', description: 'US Nasdaq 100 Index', exchange: 'MT5', type: 'index' },
    { id: 'OANDA:US30USD', symbol: 'US30', description: 'US Wall St 30 Index', exchange: 'MT5', type: 'index' },
    { id: 'OANDA:SPX500USD', symbol: 'SPX500', description: 'US S&P 500 Index', exchange: 'MT5', type: 'index' },
    { id: 'OANDA:DE30EUR', symbol: 'GER40', description: 'Germany 40 Index', exchange: 'MT5', type: 'index' },
    { id: 'OANDA:UK100GBP', symbol: 'UK100', description: 'UK 100 Index', exchange: 'MT5', type: 'index' },
    { id: 'OANDA:WTICOUSD', symbol: 'USOIL', description: 'WTI Crude Oil', exchange: 'MT5', type: 'commodity' },
    { id: 'BINANCE:BTCUSDT', symbol: 'BTCUSD', description: 'Bitcoin / US Dollar', exchange: 'BINANCE', type: 'crypto' },
    { id: 'BINANCE:ETHUSDT', symbol: 'ETHUSD', description: 'Ethereum / US Dollar', exchange: 'BINANCE', type: 'crypto' },
    { id: 'BINANCE:SOLUSDT', symbol: 'SOLUSD', description: 'Solana / US Dollar', exchange: 'BINANCE', type: 'crypto' },
];

export interface Mt5IngestOptions {
    /** Broker/server name (e.g. `ICMarketsSC-Demo`). Isolated per broker unless `isCanonicalFeed` is true. */
    brokerServer?: string;
    /** Broker server UTC offset in minutes (e.g. +120 for EET/UTC+2) to normalize bar timestamps into true UTC. */
    utcOffsetMinutes?: number;
    /** Explicitly declares whether incoming timestamps are broker-local (true) vs already UTC (false). */
    timestampsAreServerLocal?: boolean;
    /** Marks a trusted canonical platform feed rather than an arbitrary user broker account. */
    isCanonicalFeed?: boolean;
}

export interface CandleQuery {
    /** Bars requested (already clamped to the user's plan by the controller). */
    range: number;
    /** Last bar timestamp (ms). Defaults to now. */
    toTs?: number;
    /** Bars older than this (ms) are dropped: enforces the plan's history window. */
    earliestTs?: number;
    /** Optional broker scope to read isolated MT5 cache without cross-broker contamination. */
    brokerScope?: string;
}

export interface CandleResponse {
    candles: any[];
    /** Always a real market source: this service never fabricates prices or queries unofficial scraping APIs. */
    source: 'mt5' | 'quant' | 'binance';
    tvSymbol: string;
    timeframe: string;
}

export interface CandleBatchResponse extends CandleResponse {
    chunkSize: number;
    chunkIndex: number;
    estimatedTotalChunks: number;
    earliestLoadedTs: number | null;
    latestLoadedTs: number | null;
    nextCursorTo: number | null;
    hasMore: boolean;
    fromCache: boolean;
}

@Injectable()
export class TradingViewService {
    private readonly logger = new Logger(TradingViewService.name);
    private readonly mt5MemoryStore = new Map<string, any[]>();
    private readonly inFlightCandles = new Map<string, Promise<CandleResponse>>();
    private readonly lastParquetMirrorAt = new Map<string, number>();

    constructor(@Inject(CACHE_MANAGER) private cacheManager: Cache) { }

    private setLastParquetMirrorAt(throttleKey: string, now: number): void {
        const MAX_THROTTLE_KEYS = 200;
        for (const [k, ts] of this.lastParquetMirrorAt.entries()) {
            if (now - ts > 120_000) {
                this.lastParquetMirrorAt.delete(k);
            }
        }
        if (this.lastParquetMirrorAt.has(throttleKey)) {
            this.lastParquetMirrorAt.delete(throttleKey);
        }
        while (this.lastParquetMirrorAt.size >= MAX_THROTTLE_KEYS) {
            const oldest = this.lastParquetMirrorAt.keys().next().value;
            if (oldest === undefined) break;
            this.lastParquetMirrorAt.delete(oldest);
        }
        this.lastParquetMirrorAt.set(throttleKey, now);
    }

    private setMt5MemoryCandles(storeKey: string, candles: any[]): void {
        const MAX_MEM_SERIES = 48;
        if (this.mt5MemoryStore.has(storeKey)) {
            this.mt5MemoryStore.delete(storeKey);
        }
        while (this.mt5MemoryStore.size >= MAX_MEM_SERIES) {
            const oldest = this.mt5MemoryStore.keys().next().value;
            if (oldest === undefined) break;
            this.mt5MemoryStore.delete(oldest);
        }
        this.mt5MemoryStore.set(storeKey, candles);
    }

    private mirrorCandlesToQuantParquet(
        symbol: string,
        timeframe: string,
        candles: any[],
        brokerScope?: string,
    ): void {
        if (brokerScope && brokerScope !== 'canonical') return;
        if (!Array.isArray(candles) || candles.length < 20) return;
        const baseSym = this.normalizeBaseSymbol(symbol);
        const tfKey = (timeframe || '15m').toLowerCase();
        const throttleKey = `${baseSym}:${tfKey}`;
        const now = Date.now();
        if (now - (this.lastParquetMirrorAt.get(throttleKey) || 0) < 45_000) return;
        this.setLastParquetMirrorAt(throttleKey, now);

        const quantUrl = (process.env.QUANT_ENGINE_URL || 'http://127.0.0.1:8001').trim().replace(/\/$/, '');
        const payload = {
            symbol: baseSym,
            timeframe: tfKey,
            sourcePreference: 'MT5_TV',
            candles: candles
                .filter((c) => Number(c?.timestamp) > 0 && Number(c?.open) > 0 && Number(c?.high) > 0 && Number(c?.low) > 0 && Number(c?.close) > 0)
                .map((c) => ({
                    timestamp: Number(c.timestamp),
                    open: Number(c.open),
                    high: Number(c.high),
                    low: Number(c.low),
                    close: Number(c.close),
                    volume: Math.max(0, Number(c.volume || 0)),
                })),
        };
        if (payload.candles.length < 20) return;

        void fetch(`${quantUrl}/api/quant/market-data/sync`, {
            method: 'POST',
            headers: getQuantInternalHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(5000),
        }).catch(() => {});
    }

    private normalizeBaseSymbol(symbol: string): string {
        const clean = (symbol || 'XAUUSD').trim().toUpperCase().replace(/^.*:/, '').replace(/[^A-Z0-9]/g, '');
        if (clean.startsWith('XAUUSD') || clean.startsWith('GOLD')) return 'XAUUSD';
        if (clean.startsWith('XAGUSD') || clean.startsWith('SILVER')) return 'XAGUSD';
        if (clean.startsWith('EURUSD')) return 'EURUSD';
        if (clean.startsWith('GBPUSD')) return 'GBPUSD';
        if (clean.startsWith('USDJPY')) return 'USDJPY';
        if (clean.startsWith('AUDUSD')) return 'AUDUSD';
        if (clean.startsWith('USDCAD')) return 'USDCAD';
        if (clean.startsWith('USDCHF')) return 'USDCHF';
        if (clean.startsWith('NZDUSD')) return 'NZDUSD';
        if (clean.startsWith('EURGBP')) return 'EURGBP';
        if (clean.startsWith('EURJPY')) return 'EURJPY';
        if (clean.startsWith('GBPJPY')) return 'GBPJPY';
        if (clean.startsWith('BTCUSD')) return 'BTCUSD';
        if (clean.startsWith('ETHUSD')) return 'ETHUSD';
        if (clean.startsWith('SOLUSD')) return 'SOLUSD';
        if (clean.startsWith('NAS100') || clean.startsWith('US100') || clean.startsWith('USTEC')) return 'NAS100';
        if (clean.startsWith('US30') || clean.startsWith('DJ30')) return 'US30';
        if (clean.startsWith('SPX500') || clean.startsWith('US500')) return 'SPX500';
        if (clean.startsWith('GER40') || clean.startsWith('DE30') || clean.startsWith('DE40')) return 'GER40';
        if (clean.startsWith('UK100')) return 'UK100';
        if (clean.startsWith('USOIL') || clean.startsWith('WTI') || clean.startsWith('XTIUSD')) return 'USOIL';
        if (/^(USD|EUR|GBP|JPY|AUD|CAD|CHF|NZD){2}[A-Z0-9]{0,5}$/.test(clean)) return clean.slice(0, 6);
        return clean || 'XAUUSD';
    }

    public normalizeBrokerScope(brokerServer?: string, isCanonicalFeed?: boolean): string {
        if (isCanonicalFeed === true) return 'canonical';
        const raw = String(brokerServer || '').trim();
        if (!raw) return 'canonical';
        if (raw.toLowerCase() === 'canonical') return 'canonical';
        const slug = raw
            .toLowerCase()
            .replace(/^broker:/, '')
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_|_$/g, '')
            .slice(0, 48);
        return slug ? `broker:${slug}` : 'broker:unknown';
    }

    /**
     * Ingests OHLCV candle batches extracted from MetaTrader 5 (Demo Feed or Trade Sync)
     * into Redis + in-memory store, strictly partitioned per broker scope & normalized to UTC.
     */
    async ingestMt5CandleBatch(
        symbol: string,
        timeframe: string,
        rawCandles: Array<{
            timestamp?: number;
            time?: number;
            open: number;
            high: number;
            low: number;
            close: number;
            volume?: number;
        }>,
        options?: Mt5IngestOptions,
    ): Promise<{ symbol: string; timeframe: string; scope: string; stored: number }> {
        const baseSym = this.normalizeBaseSymbol(symbol);
        const tvTimeframe = this.normalizeTimeframe(timeframe);
        const intervalMs = this.getIntervalMs(timeframe);
        const scope = this.normalizeBrokerScope(options?.brokerServer, options?.isCanonicalFeed);
        const storeKey = `mt5_candles:${scope}:${baseSym}:${tvTimeframe}`;

        const rawOffset = Number(options?.utcOffsetMinutes);
        const shouldSubtractOffset =
            options?.timestampsAreServerLocal === true ||
            (options?.timestampsAreServerLocal === undefined &&
                Number.isFinite(rawOffset) &&
                rawOffset !== 0);
        const offsetMs = shouldSubtractOffset && Number.isFinite(rawOffset)
            ? Math.round(rawOffset) * 60_000
            : 0;
        const maxAllowedFutureTs = Date.now() + intervalMs * 2;

        const incoming = (rawCandles || [])
            .map((c) => {
                const rawTs = Number(c.timestamp ?? c.time ?? 0);
                const rawMs = rawTs > 0 && rawTs < 1e11 ? rawTs * 1000 : rawTs;
                const timestamp = rawMs > 0 ? rawMs - offsetMs : 0;
                return {
                    timestamp,
                    open: Number(c.open),
                    high: Number(c.high),
                    low: Number(c.low),
                    close: Number(c.close),
                    volume: Math.max(0, Number(c.volume || 0)),
                };
            })
            .filter(
                (c) =>
                    Number.isFinite(c.timestamp) &&
                    c.timestamp > 0 &&
                    c.timestamp <= maxAllowedFutureTs &&
                    Number.isFinite(c.open) &&
                    Number.isFinite(c.high) &&
                    Number.isFinite(c.low) &&
                    Number.isFinite(c.close) &&
                    c.open > 0 &&
                    c.high > 0 &&
                    c.low > 0 &&
                    c.close > 0 &&
                    c.high >= Math.max(c.open, c.close) &&
                    c.low <= Math.min(c.open, c.close) &&
                    c.high >= c.low,
            );

        if (incoming.length === 0) {
            return { symbol: baseSym, timeframe: tvTimeframe, scope, stored: 0 };
        }

        let existing = this.mt5MemoryStore.get(storeKey) || [];
        if (existing.length === 0) {
            const fromRedis = await this.cacheManager.get<any[]>(storeKey);
            if (Array.isArray(fromRedis)) existing = fromRedis;
        }

        const byTs = new Map<number, any>();
        for (const bar of existing) byTs.set(bar.timestamp, bar);
        for (const bar of incoming) byTs.set(bar.timestamp, bar);

        const merged = Array.from(byTs.values())
            .sort((a, b) => a.timestamp - b.timestamp)
            .slice(-15000);

        this.setMt5MemoryCandles(storeKey, merged);
        await this.cacheManager.set(storeKey, merged, 86_400_000); // 24h in Redis

        this.logger.log(`[MT5-FEED] Lote OHLCV armazenado (${scope}): ${baseSym} (${tvTimeframe}) -> +${incoming.length} velas (Total em cache: ${merged.length})`);
        return { symbol: baseSym, timeframe: tvTimeframe, scope, stored: merged.length };
    }

    async getMt5CachedCandles(symbol: string, timeframe: string, brokerScope?: string): Promise<any[]> {
        const baseSym = this.normalizeBaseSymbol(symbol);
        const tvTimeframe = this.normalizeTimeframe(timeframe);
        const scope = brokerScope
            ? this.normalizeBrokerScope(brokerScope, brokerScope === 'canonical')
            : 'canonical';
        const storeKey = `mt5_candles:${scope}:${baseSym}:${tvTimeframe}`;
        const mem = this.mt5MemoryStore.get(storeKey);
        if (mem && mem.length > 0) return mem;
        const redis = await this.cacheManager.get<any[]>(storeKey);
        if (Array.isArray(redis) && redis.length > 0) {
            this.setMt5MemoryCandles(storeKey, redis);
            return redis;
        }
        return [];
    }

    private normalizeSymbol(symbol: string): string {
        if (!symbol) return 'OANDA:EURUSD';
        const clean = symbol.trim().toUpperCase();
        const base = this.normalizeBaseSymbol(clean);
        if (!clean.includes(':')) {
            return DEFAULT_SYMBOL_MAP[base] || DEFAULT_SYMBOL_MAP[clean] || `OANDA:${clean}`;
        }
        const [exchange, rawTicker] = clean.split(':');
        // Remap frontend generic aliases (e.g. BINANCE:BTCUSD -> BINANCE:BTCUSDT, OANDA:NAS100 -> OANDA:NAS100USD, FX:EURUSD -> OANDA:EURUSD)
        if (
            DEFAULT_SYMBOL_MAP[base] &&
            ((exchange === 'BINANCE' && !rawTicker.endsWith('USDT')) ||
                (exchange === 'OANDA' && ['NAS100', 'US30', 'SPX500', 'GER40', 'UK100', 'USOIL'].includes(rawTicker)) ||
                exchange === 'FX' ||
                exchange === 'TV' ||
                exchange === 'CFD' ||
                exchange === 'INDEX')
        ) {
            return DEFAULT_SYMBOL_MAP[base];
        }
        return clean;
    }

    private normalizeTimeframe(tf: string): string {
        if (!tf) return '60';
        return TIMEFRAME_MAP[tf] || TIMEFRAME_MAP[tf.toUpperCase()] || '60';
    }

    public getIntervalMs(tf: string): number {
        const norm = this.normalizeTimeframe(tf);
        switch (norm) {
            case '1': return 60 * 1000;
            case '5': return 5 * 60 * 1000;
            case '15': return 15 * 60 * 1000;
            case '30': return 30 * 60 * 1000;
            case '60': return 60 * 60 * 1000;
            case '120': return 2 * 60 * 60 * 1000;
            case '240': return 4 * 60 * 60 * 1000;
            case '1D': return 24 * 60 * 60 * 1000;
            case '1W': return 7 * 24 * 60 * 60 * 1000;
            case '1M': return 30 * 24 * 60 * 60 * 1000;
            default: return 60 * 60 * 1000;
        }
    }

    listIngestedBrokers(): string[] {
        const scopes = new Set<string>(['canonical']);
        for (const key of this.mt5MemoryStore.keys()) {
            const prefix = 'mt5_candles:';
            if (!key.startsWith(prefix)) continue;
            const rest = key.slice(prefix.length);
            const parts = rest.split(':');
            if (parts.length >= 3) {
                const scope = parts.slice(0, parts.length - 2).join(':');
                if (scope) scopes.add(scope);
            }
        }
        return Array.from(scopes).sort();
    }

    async searchSymbols(query: string = '', type: string = '', exchange: string = '') {
        const cleanQuery = String(query || '').trim().toUpperCase();
        const cleanType = String(type || '').trim().toLowerCase();
        const cleanExchange = String(exchange || '').trim().toUpperCase();

        const merged = new Map<string, Mt5SymbolCatalogEntry>();
        for (const item of CURATED_MT5_SYMBOLS) {
            merged.set(item.symbol, item);
        }

        // Surface any custom symbols ingested from connected MT5 terminals
        for (const key of this.mt5MemoryStore.keys()) {
            const prefix = 'mt5_candles:';
            if (!key.startsWith(prefix)) continue;
            const parts = key.slice(prefix.length).split(':');
            const sym = parts[parts.length - 2];
            if (sym && !merged.has(sym)) {
                merged.set(sym, {
                    id: `MT5:${sym}`,
                    symbol: sym,
                    description: `${sym} (MT5 Feed)`,
                    exchange: 'MT5',
                    type: 'cfd',
                });
            }
        }

        return Array.from(merged.values()).filter((item) => {
            if (cleanType && item.type.toLowerCase() !== cleanType) return false;
            if (cleanExchange && item.exchange.toUpperCase() !== cleanExchange) return false;
            if (!cleanQuery) return true;
            return (
                item.symbol.toUpperCase().includes(cleanQuery) ||
                item.description.toUpperCase().includes(cleanQuery) ||
                item.id.toUpperCase().includes(cleanQuery)
            );
        });
    }

    private toQuantTimeframe(timeframe: string): string {
        const tvTf = this.normalizeTimeframe(timeframe);
        switch (tvTf) {
            case '1': return '1m';
            case '3': return '3m';
            case '5': return '5m';
            case '15': return '15m';
            case '30': return '30m';
            case '60': return '1h';
            case '120': return '2h';
            case '240': return '4h';
            case '1D': return '1d';
            case '1W': return '1w';
            default: return '1h';
        }
    }

    private async fetchQuantRealParquetCandles(
        symbol: string,
        timeframe: string,
        range: number,
        toTs: number,
        earliestTs?: number,
    ): Promise<{ candles: any[]; source: 'quant' }> {
        const baseSym = this.normalizeBaseSymbol(symbol);
        const quantTf = this.toQuantTimeframe(timeframe);
        const quantUrl = (process.env.QUANT_ENGINE_URL || 'http://127.0.0.1:8001').trim().replace(/\/$/, '');
        const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
            ? AbortSignal.timeout(4500)
            : undefined;

        try {
            const url =
                `${quantUrl}/api/quant/ohlcv?symbol=${encodeURIComponent(baseSym)}` +
                `&timeframe=${encodeURIComponent(quantTf)}&to=${Math.floor(toTs)}&limit=${Math.min(range, MAX_BARS_PER_REQUEST)}&source=real`;
            const res = await fetch(url, {
                headers: getQuantInternalHeaders(),
                signal,
            });
            if (!res.ok) {
                return { candles: [], source: 'quant' };
            }
            const data: any = await res.json();
            if (data?.isRealMarket !== true || !Array.isArray(data?.candles)) {
                return { candles: [], source: 'quant' };
            }

            const candles = data.candles
                .map((c: any) => ({
                    timestamp: Number(c.timestamp),
                    open: Number(c.open),
                    high: Number(c.high),
                    low: Number(c.low),
                    close: Number(c.close),
                    volume: Math.max(0, Number(c.volume || 0)),
                }))
                .filter(
                    (c: any) =>
                        Number.isFinite(c.timestamp) &&
                        c.timestamp > 0 &&
                        c.timestamp <= toTs &&
                        (!earliestTs || c.timestamp >= earliestTs) &&
                        Number.isFinite(c.open) &&
                        Number.isFinite(c.high) &&
                        Number.isFinite(c.low) &&
                        Number.isFinite(c.close) &&
                        c.open > 0 &&
                        c.high >= Math.max(c.open, c.close) &&
                        c.low <= Math.min(c.open, c.close),
                )
                .sort((a: any, b: any) => a.timestamp - b.timestamp);

            return { candles, source: 'quant' };
        } catch (err: any) {
            this.logger.debug(`Quant Engine real Parquet unavailable for ${baseSym} (${quantTf}): ${err?.message || err}`);
            return { candles: [], source: 'quant' };
        }
    }

    private async fetchCryptoSpotFallbackCandles(
        symbol: string,
        timeframe: string,
        range: number,
        toTs: number,
        earliestTs?: number,
    ): Promise<{ candles: any[]; source: 'binance' }> {
        const base = this.normalizeBaseSymbol(symbol);
        const tvTf = this.normalizeTimeframe(timeframe);
        const headers = { 'User-Agent': 'Mozilla/5.0' };
        const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
            ? AbortSignal.timeout(6000)
            : undefined;

        const CRYPTO_PAIR_MAP: Record<string, string> = {
            BTCUSD: 'BTCUSDT',
            ETHUSD: 'ETHUSDT',
            SOLUSD: 'SOLUSDT',
        };
        const BINANCE_INTERVAL_MAP: Record<string, string> = {
            '1': '1m',
            '5': '5m',
            '15': '15m',
            '30': '30m',
            '60': '1h',
            '120': '2h',
            '240': '4h',
            '1D': '1d',
            '1W': '1w',
            '1M': '1M',
        };

        const binancePair = CRYPTO_PAIR_MAP[base] || (base.endsWith('USDT') ? base : null);
        if (!binancePair) {
            return { candles: [], source: 'binance' };
        }

        try {
            const bInterval = BINANCE_INTERVAL_MAP[tvTf] || '1h';
            const limit = Math.min(range, 1000);
            const pathAndQuery = `/api/v3/klines?symbol=${encodeURIComponent(binancePair)}&interval=${encodeURIComponent(bInterval)}&endTime=${Math.floor(toTs)}&limit=${limit}`;
            const hosts = ['https://data-api.binance.vision', 'https://api.binance.com'];

            for (const host of hosts) {
                try {
                    const res = await fetch(`${host}${pathAndQuery}`, { headers, signal });
                    if (!res.ok) continue;
                    const raw: any = await res.json();
                    if (Array.isArray(raw)) {
                        const candles = raw
                            .map((k: any[]) => ({
                                timestamp: Number(k[0]),
                                open: Number(k[1]),
                                high: Number(k[2]),
                                low: Number(k[3]),
                                close: Number(k[4]),
                                volume: Number(k[5] || 0),
                            }))
                            .filter(
                                (c) =>
                                    Number.isFinite(c.timestamp) &&
                                    c.timestamp > 0 &&
                                    Number.isFinite(c.open) &&
                                    Number.isFinite(c.high) &&
                                    Number.isFinite(c.low) &&
                                    Number.isFinite(c.close) &&
                                    c.timestamp <= toTs &&
                                    (!earliestTs || c.timestamp >= earliestTs),
                            )
                            .sort((a, b) => a.timestamp - b.timestamp);

                        if (candles.length > 0) {
                            return { candles, source: 'binance' };
                        }
                    }
                } catch {
                    // Try next Binance market-data mirror
                }
            }
        } catch (err: any) {
            this.logger.debug(`Binance public klines fallback failed for ${binancePair}: ${err?.message || err}`);
        }

        return { candles: [], source: 'binance' };
    }

    /**
     * Real market candles served 100% from MT5-synced cache and Quant Engine Real Parquet,
     * with keyless Binance Spot fallback strictly for crypto pairs.
     */
    async getCandles(symbol: string, timeframe: string = '1H', query: CandleQuery): Promise<CandleResponse> {
        const tvSymbol = this.normalizeSymbol(symbol);
        const baseSym = this.normalizeBaseSymbol(symbol);
        const tvTimeframe = this.normalizeTimeframe(timeframe);
        const intervalMs = this.getIntervalMs(timeframe);
        const range = Math.min(Math.max(Math.floor(query.range) || 300, 50), MAX_BARS_PER_REQUEST);
        const now = Date.now();
        const toTs = query.toTs && query.toTs > 1e12 ? Math.min(query.toTs, now) : now;
        const brokerKey = this.normalizeBrokerScope(query.brokerScope, !query.brokerScope || query.brokerScope === 'canonical');
        // Bucket `to` to the bar interval so near-identical requests share a cache entry.
        const toBucket = Math.floor(toTs / intervalMs) * intervalMs;
        const cacheKey = `tv_candles:${tvSymbol}:${tvTimeframe}:${range}:${toBucket}:${query.earliestTs ?? 0}:${brokerKey}`;

        const cached = await this.cacheManager.get<CandleResponse>(cacheKey);
        if (cached?.candles?.length) return cached;

        const existingFlight = this.inFlightCandles.get(cacheKey);
        if (existingFlight) return existingFlight;

        const flightPromise = (async (): Promise<CandleResponse> => {
            // 1. Prioritize MT5 synced/ingested candles strictly scoped by broker/canonical feed
            const mt5Bars = await this.getMt5CachedCandles(symbol, timeframe, brokerKey);
            const mt5InWindow = mt5Bars
                .filter((c) => c.timestamp <= toTs && (!query.earliestTs || c.timestamp >= query.earliestTs))
                .sort((a, b) => a.timestamp - b.timestamp);

            if (mt5InWindow.length >= Math.min(30, Math.floor(range * 0.25))) {
                const mt5Result: CandleResponse = {
                    candles: mt5InWindow.slice(-range),
                    source: 'mt5',
                    tvSymbol,
                    timeframe: tvTimeframe,
                };
                await this.cacheManager.set(cacheKey, mt5Result, 60_000);
                return mt5Result;
            }

            // 2. Query Quant Engine Real Market Parquet (never accepting synthetic data)
            const quantRes = await this.fetchQuantRealParquetCandles(
                symbol,
                timeframe,
                range,
                toTs,
                query.earliestTs,
            );

            if (quantRes.candles.length > 0) {
                let finalCandles = quantRes.candles;
                let source: CandleResponse['source'] = 'quant';
                if (mt5InWindow.length > 0) {
                    const mergedMap = new Map<number, any>();
                    for (const b of quantRes.candles) mergedMap.set(b.timestamp, b);
                    for (const b of mt5InWindow) mergedMap.set(b.timestamp, b);
                    finalCandles = Array.from(mergedMap.values()).sort((a, b) => a.timestamp - b.timestamp);
                    source = 'mt5';
                }
                const quantResult: CandleResponse = {
                    candles: finalCandles.slice(-range),
                    source,
                    tvSymbol,
                    timeframe: tvTimeframe,
                };
                await this.cacheManager.set(cacheKey, quantResult, 60_000);
                return quantResult;
            }

            // 3. Partial MT5 cache if Quant Real Parquet had no matching bars
            if (mt5InWindow.length > 0) {
                const slicedMt5 = mt5InWindow.slice(-range);
                const partialMt5Result: CandleResponse = {
                    candles: slicedMt5,
                    source: 'mt5',
                    tvSymbol,
                    timeframe: tvTimeframe,
                };
                await this.cacheManager.set(cacheKey, partialMt5Result, 60_000);
                return partialMt5Result;
            }

            // 4. Keyless Binance spot fallback strictly for crypto spot pairs
            const fallback = await this.fetchCryptoSpotFallbackCandles(symbol, tvTimeframe, range, toTs, query.earliestTs);
            if (fallback.candles.length > 0) {
                this.mirrorCandlesToQuantParquet(symbol, timeframe, fallback.candles, 'canonical');
                const fallbackResult: CandleResponse = {
                    candles: fallback.candles,
                    source: fallback.source,
                    tvSymbol,
                    timeframe: tvTimeframe,
                };
                await this.cacheManager.set(cacheKey, fallbackResult, 60_000);
                return fallbackResult;
            }

            throw new ServiceUnavailableException(
                `Dados históricos do MT5 indisponíveis para ${baseSym} (${tvTimeframe}). Sincronize sua conta MT5 e tente novamente.`,
            );
        })();

        this.inFlightCandles.set(cacheKey, flightPromise);
        try {
            return await flightPromise;
        } finally {
            this.inFlightCandles.delete(cacheKey);
        }
    }

    /**
     * Fetches a 500-candle historical batch (chunk) anchored at `cursorTo` (or `toTs`)
     * down to `fromTs` (bounded by `earliestTs`), with server-side chunk caching (10 min TTL)
     * and pagination cursor (`nextCursorTo`, `hasMore`) so the client can pre-fetch or lazy-load batches.
     */
    async getCandlesBatch(
        symbol: string,
        timeframe: string = '15m',
        options: {
            chunkSize?: number;
            chunkIndex?: number;
            cursorTo?: number;
            fromTs?: number;
            toTs?: number;
            earliestTs?: number;
            brokerScope?: string;
        },
    ): Promise<CandleBatchResponse> {
        const tvSymbol = this.normalizeSymbol(symbol);
        const tvTimeframe = this.normalizeTimeframe(timeframe);
        const intervalMs = this.getIntervalMs(timeframe);
        const chunkSize = Math.min(Math.max(Math.floor(options.chunkSize || 500), 100), 1500);
        const chunkIndex = Math.max(0, Math.floor(options.chunkIndex || 0));
        const now = Date.now();
        const effectiveTo = options.cursorTo && options.cursorTo > 1e11
            ? Math.min(options.cursorTo, now)
            : (options.toTs && options.toTs > 1e11 ? Math.min(options.toTs, now) : now);
        const effectiveFrom = options.fromTs && options.fromTs > 1e11
            ? Math.max(options.fromTs, options.earliestTs || 0)
            : (options.earliestTs || effectiveTo - chunkSize * intervalMs * 4);

        const brokerKey = this.normalizeBrokerScope(options.brokerScope, !options.brokerScope || options.brokerScope === 'canonical');
        const toBucket = Math.floor(effectiveTo / intervalMs) * intervalMs;
        const batchCacheKey = `tv_batch:${tvSymbol}:${tvTimeframe}:${chunkSize}:${toBucket}:${options.earliestTs || 0}:${brokerKey}`;

        const cachedBatch = await this.cacheManager.get<CandleResponse>(batchCacheKey);
        let candles: any[] = [];
        let fromCache = false;
        let dataSource: CandleResponse['source'] = 'mt5';

        // 1. Check broker-isolated MT5 Candle Store first (only when it actually covers near `effectiveTo`)
        const mt5Bars = await this.getMt5CachedCandles(symbol, timeframe, brokerKey);
        const mt5InWindow = mt5Bars.filter(
            (c) => c.timestamp <= effectiveTo && (!options.earliestTs || c.timestamp >= options.earliestTs),
        );
        const latestMt5Ts = mt5InWindow.length > 0 ? mt5InWindow[mt5InWindow.length - 1].timestamp : 0;
        const mt5CoversTargetEnd =
            mt5InWindow.length >= Math.min(50, chunkSize * 0.25) &&
            latestMt5Ts >= effectiveTo - Math.max(intervalMs * 96, 4 * 24 * 60 * 60 * 1000);

        if (mt5CoversTargetEnd) {
            candles = mt5InWindow.slice(-chunkSize);
            fromCache = true;
            dataSource = 'mt5';
        } else if (cachedBatch?.candles?.length) {
            candles = cachedBatch.candles;
            fromCache = true;
            dataSource = cachedBatch.source || 'mt5';
        } else {
            try {
                const fetched = await this.getCandles(symbol, timeframe, {
                    range: chunkSize,
                    toTs: effectiveTo,
                    earliestTs: options.earliestTs,
                    brokerScope: brokerKey,
                });
                // Merge any MT5 bars we have with the fetched bars
                if (mt5InWindow.length > 0) {
                    const mergedMap = new Map<number, any>();
                    for (const b of fetched.candles) mergedMap.set(b.timestamp, b);
                    for (const b of mt5InWindow) mergedMap.set(b.timestamp, b);
                    candles = Array.from(mergedMap.values()).sort((a, b) => a.timestamp - b.timestamp);
                    dataSource = 'mt5';
                } else {
                    candles = fetched.candles;
                    dataSource = fetched.source || 'quant';
                }
                // Historical batches are immutable once closed; cache for 10 minutes
                await this.cacheManager.set(batchCacheKey, { ...fetched, candles, source: dataSource }, 600_000);
            } catch (err) {
                if (mt5InWindow.length > 0) {
                    candles = mt5InWindow.slice(-chunkSize);
                    fromCache = true;
                    dataSource = 'mt5';
                } else {
                    throw err;
                }
            }
        }

        const filtered = candles
            .filter(c => c.timestamp <= effectiveTo && (!options.earliestTs || c.timestamp >= options.earliestTs))
            .sort((a, b) => a.timestamp - b.timestamp);

        if (filtered.length >= 20 && (!fromCache || dataSource === 'mt5')) {
            this.mirrorCandlesToQuantParquet(symbol, timeframe, filtered, brokerKey);
        }

        const earliestLoadedTs = filtered.length > 0 ? filtered[0].timestamp : null;
        const latestLoadedTs = filtered.length > 0 ? filtered[filtered.length - 1].timestamp : null;
        const nextCursorTo = earliestLoadedTs ? earliestLoadedTs - intervalMs : null;
        const hasMore = Boolean(
            earliestLoadedTs &&
            nextCursorTo &&
            nextCursorTo > effectiveFrom &&
            (!options.earliestTs || nextCursorTo > options.earliestTs) &&
            filtered.length >= Math.min(50, chunkSize * 0.4),
        );

        const spanMs = Math.max(intervalMs * chunkSize, effectiveTo - effectiveFrom);
        const estimatedTotalChunks = Math.max(1, Math.min(20, Math.ceil(spanMs / (chunkSize * intervalMs))));

        return {
            candles: filtered,
            source: dataSource,
            tvSymbol,
            timeframe: tvTimeframe,
            chunkSize,
            chunkIndex,
            estimatedTotalChunks,
            earliestLoadedTs,
            latestLoadedTs,
            nextCursorTo: hasMore ? nextCursorTo : null,
            hasMore,
            fromCache,
        };
    }

    async getQuote(symbol: string, brokerScope?: string) {
        const tvSymbol = this.normalizeSymbol(symbol);
        const brokerKey = this.normalizeBrokerScope(
            brokerScope,
            !brokerScope || brokerScope === 'canonical',
        );
        const cacheKey = `tv_quote:${tvSymbol}:${brokerKey}`;
        const cached = await this.cacheManager.get(cacheKey);
        if (cached) return cached;

        for (const tf of ['1m', '5m', '15m', '1h']) {
            const mt5Bars = await this.getMt5CachedCandles(symbol, tf, brokerKey);
            if (mt5Bars.length > 0) {
                const lastBar = mt5Bars[mt5Bars.length - 1];
                const quote = {
                    lp: lastBar.close,
                    open: lastBar.open,
                    high: lastBar.high,
                    low: lastBar.low,
                    volume: lastBar.volume || 0,
                    timestamp: lastBar.timestamp,
                    source: 'mt5' as const,
                };
                await this.cacheManager.set(cacheKey, quote, 10_000);
                return quote;
            }
        }

        const quantRes = await this.fetchQuantRealParquetCandles(symbol, '15m', 5, Date.now());
        if (quantRes.candles.length > 0) {
            const lastBar = quantRes.candles[quantRes.candles.length - 1];
            const quote = {
                lp: lastBar.close,
                open: lastBar.open,
                high: lastBar.high,
                low: lastBar.low,
                volume: lastBar.volume || 0,
                timestamp: lastBar.timestamp,
                source: 'quant' as const,
            };
            await this.cacheManager.set(cacheKey, quote, 10_000);
            return quote;
        }

        const binanceRes = await this.fetchCryptoSpotFallbackCandles(symbol, '15', 5, Date.now());
        if (binanceRes.candles.length > 0) {
            const lastBar = binanceRes.candles[binanceRes.candles.length - 1];
            const quote = {
                lp: lastBar.close,
                open: lastBar.open,
                high: lastBar.high,
                low: lastBar.low,
                volume: lastBar.volume || 0,
                timestamp: lastBar.timestamp,
                source: 'binance' as const,
            };
            await this.cacheManager.set(cacheKey, quote, 10_000);
            return quote;
        }

        throw new ServiceUnavailableException(
            `Cotação em tempo real indisponível no MT5 para ${this.normalizeBaseSymbol(symbol)}.`,
        );
    }
}
