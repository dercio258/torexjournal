import { ServiceUnavailableException } from '@nestjs/common';
import { TradingViewService } from './tradingview.service';

describe('TradingViewService — 100% MT5 & Quant Real Parquet Pipeline', () => {
    const originalFetch = global.fetch;

    afterEach(() => {
        global.fetch = originalFetch;
    });

    it('isolates MT5 cache by broker scope, normalizes UTC offset, drops corrupt bars, and lists ingested brokers', async () => {
        const mem = new Map<string, any>();
        const cacheManager = {
            get: jest.fn(async (k: string) => mem.get(k) ?? null),
            set: jest.fn(async (k: string, v: any) => {
                mem.set(k, v);
            }),
        } as any;

        const tvService = new TradingViewService(cacheManager);
        const nowAnchor = Math.floor((Date.now() - 86_400_000) / 3600_000) * 3600_000;

        // ICMarkets server running at UTC+2 (+120 min), feeding ~2650 prices
        const icBars = Array.from({ length: 20 }, (_, i) => ({
            timestamp: nowAnchor + i * 3600_000 + 120 * 60_000,
            open: 2650 + i,
            high: 2652 + i,
            low: 2648 + i,
            close: 2651 + i,
            volume: 100,
        }));
        // Inject 1 corrupt bar (high < open) and 1 future bar (+10 days) which must both be dropped
        icBars.push({
            timestamp: nowAnchor + 20 * 3600_000 + 120 * 60_000,
            open: 2670,
            high: 2660,
            low: 2669,
            close: 2665,
            volume: 10,
        });
        icBars.push({
            timestamp: Date.now() + 10 * 86_400_000,
            open: 2700,
            high: 2710,
            low: 2690,
            close: 2705,
            volume: 10,
        });

        // Exness server running at UTC+0, feeding ~2680 prices
        const exnessBars = Array.from({ length: 20 }, (_, i) => ({
            timestamp: nowAnchor + i * 3600_000,
            open: 2680 + i,
            high: 2682 + i,
            low: 2678 + i,
            close: 2681 + i,
            volume: 200,
        }));

        const resIc = await tvService.ingestMt5CandleBatch('XAUUSD', '1h', icBars, {
            brokerServer: 'ICMarketsSC-Demo02',
            utcOffsetMinutes: 120,
            isCanonicalFeed: false,
        });
        const resEx = await tvService.ingestMt5CandleBatch('XAUUSD', '1h', exnessBars, {
            brokerServer: 'Exness-MT5Trial7',
            utcOffsetMinutes: 0,
            isCanonicalFeed: false,
        });

        expect(resIc.scope).toBe('broker:icmarketssc_demo02');
        expect(resIc.stored).toBe(20);
        expect(resEx.scope).toBe('broker:exness_mt5trial7');
        expect(resEx.stored).toBe(20);

        const mockFetch = jest.fn();
        global.fetch = mockFetch as any;

        const icRead = await tvService.getCandles('XAUUSD', '1h', {
            range: 50,
            toTs: nowAnchor + 25 * 3600_000,
            brokerScope: 'ICMarketsSC-Demo02',
        });
        expect(icRead.source).toBe('mt5');
        expect(icRead.candles[0].timestamp).toBe(nowAnchor);
        expect(icRead.candles[0].open).toBe(2650);

        const exRead = await tvService.getCandles('XAUUSD', '1h', {
            range: 50,
            toTs: nowAnchor + 25 * 3600_000,
            brokerScope: 'Exness-MT5Trial7',
        });
        expect(exRead.source).toBe('mt5');
        expect(exRead.candles[0].open).toBe(2680);

        // Neither call hit external HTTP since MT5 cache satisfied both
        expect(mockFetch).not.toHaveBeenCalled();

        // Canonical scope must NOT leak user-broker candles
        expect(await tvService.getMt5CachedCandles('XAUUSD', '1h')).toHaveLength(0);

        const brokers = tvService.listIngestedBrokers();
        expect(brokers).toEqual(['broker:exness_mt5trial7', 'broker:icmarketssc_demo02', 'canonical']);
    });

    it('coalesces concurrent requests into a single Quant Engine Real Parquet call and rejects synthetic Quant responses', async () => {
        const cacheManager = {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue(undefined),
        } as any;

        const nowMs = Date.now();
        const mockFetch = jest.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                isRealMarket: true,
                candles: [
                    { timestamp: nowMs - 7200_000, open: 2600, high: 2610, low: 2595, close: 2605, volume: 120 },
                    { timestamp: nowMs - 3600_000, open: 2605, high: 2615, low: 2601, close: 2612, volume: 90 },
                ],
            }),
        });
        global.fetch = mockFetch as any;

        const tvService = new TradingViewService(cacheManager);
        const query = { range: 200, toTs: nowMs };

        const responses = await Promise.all([
            tvService.getCandles('XAUUSD', '1h', query),
            tvService.getCandles('XAUUSD', '1h', query),
            tvService.getCandles('XAUUSD', '1h', query),
            tvService.getCandles('XAUUSD', '1h', query),
            tvService.getCandles('XAUUSD', '1h', query),
        ]);

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(String(mockFetch.mock.calls[0][0])).toContain('/api/quant/ohlcv?symbol=XAUUSD');
        expect(String(mockFetch.mock.calls[0][0])).toContain('source=real');
        expect(responses).toHaveLength(5);
        for (const res of responses) {
            expect(res.source).toBe('quant');
            expect(res.candles).toHaveLength(2);
            expect(res.candles[1].close).toBe(2612);
        }

        // Now simulate Quant returning synthetic data (isRealMarket: false): must throw ServiceUnavailableException
        mockFetch.mockResolvedValueOnce({
            ok: true,
            json: async () => ({
                isRealMarket: false,
                candles: [{ timestamp: nowMs - 3600_000, open: 2500, high: 2510, low: 2490, close: 2505 }],
            }),
        });
        await expect(
            tvService.getCandles('EURUSD', '1h', { range: 100, toTs: nowMs - 60_000 }),
        ).rejects.toThrow(ServiceUnavailableException);
    });

    it('never calls Yahoo Finance for Forex/Metals when MT5 & Quant real Parquet are unavailable', async () => {
        const cacheManager = {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue(undefined),
        } as any;

        const mockFetch = jest.fn().mockResolvedValue({ ok: false, status: 503 });
        global.fetch = mockFetch as any;

        const tvService = new TradingViewService(cacheManager);
        await expect(
            tvService.getCandles('EURUSDm', '1h', { range: 50, toTs: Date.now() }),
        ).rejects.toThrow(ServiceUnavailableException);

        // Called only Quant Engine locally, never query1.finance.yahoo.com
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(String(mockFetch.mock.calls[0][0])).toContain('/api/quant/ohlcv');
        expect(String(mockFetch.mock.calls[0][0])).not.toContain('yahoo');
    });

    it('keeps keyless Binance spot fallback strictly for crypto pairs when MT5 & Quant are empty', async () => {
        const cacheManager = {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue(undefined),
        } as any;

        const nowMs = Date.now();
        const mockFetch = jest
            .fn()
            // 1st call: Quant Engine unavailable
            .mockResolvedValueOnce({ ok: false, status: 503 })
            // 2nd call: Binance spot klines
            .mockResolvedValueOnce({
                ok: true,
                json: async () => [
                    [nowMs - 7200_000, '90000', '90500', '89800', '90200', '12.5'],
                    [nowMs - 3600_000, '90200', '91000', '90100', '90800', '18.2'],
                ],
            });
        global.fetch = mockFetch as any;

        const tvService = new TradingViewService(cacheManager);
        const res = await tvService.getCandles('BTCUSD', '1h', { range: 50, toTs: nowMs });

        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(String(mockFetch.mock.calls[1][0])).toContain('data-api.binance.vision/api/v3/klines?symbol=BTCUSDT');
        expect(res.source).toBe('binance');
        expect(res.candles).toHaveLength(2);
        expect(res.candles[1].close).toBe(90800);
    });

    it('prevents non-canonical broker batches from overwriting global Quant Parquet and avoids double-UTC shift when timestampsAreServerLocal=false', async () => {
        const mem = new Map<string, any>();
        const cacheManager = {
            get: jest.fn(async (k: string) => mem.get(k) ?? null),
            set: jest.fn(async (k: string, v: any) => {
                mem.set(k, v);
            }),
        } as any;

        const tvService = new TradingViewService(cacheManager);
        const nowAnchor = Math.floor((Date.now() - 86_400_000) / 3600_000) * 3600_000;
        const bars = Array.from({ length: 60 }, (_, i) => ({
            timestamp: nowAnchor + i * 900_000,
            open: 2650 + i * 0.2,
            high: 2652 + i * 0.2,
            low: 2649 + i * 0.2,
            close: 2651 + i * 0.2,
            volume: 100,
        }));

        // Even if utcOffsetMinutes is passed, timestampsAreServerLocal=false preserves exact UTC timestamp
        await tvService.ingestMt5CandleBatch('XAUUSD', '15m', bars, {
            brokerServer: 'ICMarketsSC-Demo02',
            utcOffsetMinutes: 120,
            timestampsAreServerLocal: false,
            isCanonicalFeed: false,
        });

        const mockFetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
        global.fetch = mockFetch as any;

        const batchRes = await tvService.getCandlesBatch('XAUUSD', '15m', {
            chunkSize: 100,
            toTs: nowAnchor + 70 * 900_000,
            brokerScope: 'ICMarketsSC-Demo02',
        });
        expect(batchRes.source).toBe('mt5');
        expect(batchRes.candles[0].timestamp).toBe(nowAnchor);
        // Must NOT mirror non-canonical broker bars to global Quant /market-data/sync
        expect(mockFetch).not.toHaveBeenCalled();
    });

    it('resolves searchSymbols locally + dynamically from ingested MT5 symbols and serves broker-scoped getQuote', async () => {
        const cacheManager = {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue(undefined),
        } as any;

        const tvService = new TradingViewService(cacheManager);
        const nowAnchor = Math.floor((Date.now() - 3600_000) / 60_000) * 60_000;

        await tvService.ingestMt5CandleBatch(
            'US2000',
            '1m',
            [
                {
                    timestamp: nowAnchor,
                    open: 2210,
                    high: 2215,
                    low: 2208,
                    close: 2214.5,
                    volume: 50,
                },
            ],
            { brokerServer: 'Pepperstone-Edge01', isCanonicalFeed: false },
        );

        const searchResults = await tvService.searchSymbols('US2000');
        expect(searchResults.some((s) => s.symbol === 'US2000')).toBe(true);

        const forexResults = await tvService.searchSymbols('EUR', 'forex');
        expect(forexResults.some((s) => s.symbol === 'EURUSD')).toBe(true);

        const quote = await tvService.getQuote('US2000', 'Pepperstone-Edge01');
        expect(quote).toMatchObject({ lp: 2214.5, source: 'mt5' });
    });
});
