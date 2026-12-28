import {
    classifyTradeStrategy,
    detectMultiOrderPattern,
    extractCurrenciesFromSymbol,
    matchNearbyHighImpactNews,
    normalizeSymbolCore,
} from './trade-strategy-classifier.util';

describe('trade-strategy-classifier.util', () => {
    describe('normalizeSymbolCore & extractCurrenciesFromSymbol', () => {
        it('strips broker suffixes and resolves FX, metals, indices and crypto currencies', () => {
            expect(normalizeSymbolCore('XAUUSDm')).toBe('XAUUSD');
            expect(normalizeSymbolCore('EURUSD.raw')).toBe('EURUSD');
            expect(normalizeSymbolCore('NAS100.pro')).toBe('NAS100');

            expect(extractCurrenciesFromSymbol('EURUSDm')).toEqual(['EUR', 'USD']);
            expect(extractCurrenciesFromSymbol('GBPJPY.ecn')).toEqual(['GBP', 'JPY']);
            expect(extractCurrenciesFromSymbol('XAUUSDm')).toEqual(['USD']);
            expect(extractCurrenciesFromSymbol('NAS100')).toEqual(['USD']);
            expect(extractCurrenciesFromSymbol('GER40')).toEqual(['EUR']);
            expect(extractCurrenciesFromSymbol('UK100')).toEqual(['GBP']);
            expect(extractCurrenciesFromSymbol('JP225')).toEqual(['JPY']);
            expect(extractCurrenciesFromSymbol('BTCUSD')).toEqual(['USD']);
        });
    });

    describe('detectMultiOrderPattern', () => {
        const base = {
            id: 't1',
            ticket: '101',
            symbol: 'XAUUSDm',
            type: 'BUY',
            volume: 0.2,
            openTime: new Date('2026-10-01T10:05:00Z'),
            closeTime: new Date('2026-10-01T10:30:00Z'),
        };

        it('detects HEDGING when overlapping opposite direction exists on same normalized symbol', () => {
            const sib = {
                id: 't2',
                ticket: '102',
                symbol: 'XAUUSD',
                type: 'SELL',
                volume: 0.2,
                openTime: new Date('2026-10-01T10:00:00Z'),
                closeTime: new Date('2026-10-01T10:20:00Z'),
            };
            expect(detectMultiOrderPattern(base, [sib])).toBe('HEDGING');
        });

        it('detects MARTINGALE when same-direction later entry increases lot by >= 1.35x', () => {
            const sib = {
                id: 't0',
                ticket: '100',
                symbol: 'XAUUSD',
                type: 'BUY',
                volume: 0.1,
                openTime: new Date('2026-10-01T10:00:00Z'),
                closeTime: new Date('2026-10-01T10:40:00Z'),
            };
            expect(detectMultiOrderPattern(base, [sib])).toBe('MARTINGALE');
        });

        it('detects GRID_SCALING when same-direction overlapping entries have similar size', () => {
            const sib = {
                id: 't0',
                ticket: '100',
                symbol: 'XAUUSD',
                type: 'BUY',
                volume: 0.2,
                openTime: new Date('2026-10-01T10:00:00Z'),
                closeTime: new Date('2026-10-01T10:40:00Z'),
            };
            expect(detectMultiOrderPattern(base, [sib])).toBe('GRID_SCALING');
        });
    });

    describe('matchNearbyHighImpactNews', () => {
        it('matches HIGH impact events within ±15 min for symbol currencies only', () => {
            const events = [
                {
                    title: 'Non-Farm Payrolls',
                    currency: 'USD',
                    impact: 'HIGH',
                    eventDate: new Date('2026-10-02T12:30:00Z'),
                },
                {
                    title: 'ECB Press Conf',
                    currency: 'EUR',
                    impact: 'HIGH',
                    eventDate: new Date('2026-10-02T12:31:00Z'),
                },
                {
                    title: 'Low impact USD note',
                    currency: 'USD',
                    impact: 'LOW',
                    eventDate: new Date('2026-10-02T12:34:00Z'),
                },
            ];

            const matched = matchNearbyHighImpactNews(
                'XAUUSD',
                new Date('2026-10-02T12:35:00Z'),
                events,
                15,
            );
            expect(matched?.title).toBe('Non-Farm Payrolls');
            expect(matched?.minutesDelta).toBe(5);

            // Outside window -> null
            expect(
                matchNearbyHighImpactNews('XAUUSD', new Date('2026-10-02T13:00:00Z'), events, 15),
            ).toBeNull();
        });
    });

    describe('classifyTradeStrategy', () => {
        it('classifies Intraday · Tendência · Pullback (Limit) · Londres factually', () => {
            const res = classifyTradeStrategy({
                trade: {
                    id: '1',
                    symbol: 'EURUSD',
                    type: 'BUY',
                    volume: 1,
                    openTime: new Date('2026-09-10T08:00:00Z'),
                    closeTime: new Date('2026-09-10T10:30:00Z'),
                    orderType: 'BUY_LIMIT',
                    trendAlignment: 'WITH_TREND',
                    sl: 1.095,
                    slToAtrRatio: 1.1,
                    session: 'London',
                    qualityFlags: {
                        marketContext: { structurePattern: 'PULLBACK' },
                    },
                },
            });

            expect(res.labelPt).toBe('Intraday · Tendência · Pullback (Limit) · Londres');
            expect(res.labelEn).toBe('Intraday · Trend · Pullback (Limit) · London');
            expect(res.style).toBe('INTRADAY');
            expect(res.confidence).toBe('HIGH');
            expect(res.executionSource).toBe('MANUAL');
        });

        it('classifies Scalp · News Trading · NY when opened near HIGH impact event', () => {
            const res = classifyTradeStrategy({
                trade: {
                    id: '2',
                    symbol: 'XAUUSDm',
                    type: 'SELL',
                    volume: 0.5,
                    openTime: new Date('2026-10-02T12:32:00Z'),
                    closeTime: new Date('2026-10-02T12:40:00Z'),
                    session: 'New York',
                    sl: 2680,
                },
                economicEvents: [
                    {
                        title: 'NFP',
                        currency: 'USD',
                        impact: 'HIGH',
                        eventDate: new Date('2026-10-02T12:30:00Z'),
                    },
                ],
            });

            expect(res.isNewsTrade).toBe(true);
            expect(res.style).toBe('SCALP');
            expect(res.labelPt).toBe('Scalp · News Trading · NY');
            expect(res.confidence).toBe('HIGH');
        });

        it('classifies EA #1042 trades with magic number', () => {
            const res = classifyTradeStrategy({
                trade: {
                    id: '3',
                    symbol: 'GBPUSD',
                    type: 'BUY',
                    volume: 0.1,
                    magic: 1042,
                    openTime: new Date('2026-10-02T09:00:00Z'),
                    closeTime: new Date('2026-10-02T09:08:00Z'),
                    session: 'London',
                    sl: 1.3,
                },
            });

            expect(res.executionSource).toBe('EA');
            expect(res.magic).toBe(1042);
            expect(res.labelPt).toBe('EA #1042 · Scalp · Londres');
            expect(res.confidence).toBe('HIGH');
        });

        it('classifies OHLCV Liquidity Sweep, Mean Reversion Swing, and Martingale accurately', () => {
            const sweep = classifyTradeStrategy({
                trade: {
                    id: '4',
                    symbol: 'NAS100',
                    type: 'BUY',
                    volume: 1,
                    openTime: new Date('2026-10-05T13:30:00Z'),
                    closeTime: new Date('2026-10-05T15:00:00Z'),
                    session: 'London + New York',
                    sl: 19800,
                    qualityFlags: { marketContext: { structurePattern: 'LIQUIDITY_SWEEP' } },
                },
            });
            expect(sweep.structurePattern).toBe('LIQUIDITY_SWEEP');
            expect(sweep.labelPt).toBe('Intraday · Sweep de Liquidez · Overlap');

            const meanRev = classifyTradeStrategy({
                trade: {
                    id: '5',
                    symbol: 'EURUSD',
                    type: 'SELL',
                    volume: 1,
                    openTime: new Date('2026-10-01T10:00:00Z'),
                    closeTime: new Date('2026-10-03T12:00:00Z'),
                    swap: -2.5,
                    trendAlignment: 'COUNTER_TREND',
                    sl: 1.12,
                    qualityFlags: { marketContext: { extensionAtr: 2.1 } },
                },
            });
            expect(meanRev.style).toBe('SWING');
            expect(meanRev.structurePattern).toBe('MEAN_REVERSION');
            expect(meanRev.labelPt).toBe('Swing · Reversão à Média');

            const mart = classifyTradeStrategy({
                trade: {
                    id: '6',
                    ticket: '2',
                    symbol: 'XAUUSD',
                    type: 'BUY',
                    volume: 0.4,
                    openTime: new Date('2026-10-05T10:05:00Z'),
                    closeTime: new Date('2026-10-05T10:40:00Z'),
                    session: 'London',
                },
                siblings: [
                    {
                        id: 's1',
                        ticket: '1',
                        symbol: 'XAUUSD',
                        type: 'BUY',
                        volume: 0.2,
                        openTime: new Date('2026-10-05T10:00:00Z'),
                        closeTime: new Date('2026-10-05T10:45:00Z'),
                    },
                ],
            });
            expect(mart.multiOrderPattern).toBe('MARTINGALE');
            expect(mart.labelPt).toBe('Intraday · Martingale · Londres');
        });

        it('falls back honestly to BASIC with zero hallucinated patterns when telemetry is minimal', () => {
            const res = classifyTradeStrategy({
                trade: {
                    id: '7',
                    symbol: 'EURUSD',
                    type: 'BUY',
                    volume: 0.5,
                    openTime: new Date('2026-10-05T09:00:00Z'),
                    closeTime: new Date('2026-10-05T10:00:00Z'),
                    session: 'London',
                },
            });
            expect(res.structurePattern).toBeNull();
            expect(res.confidence).toBe('BASIC');
            expect(res.riskProfile).toBe('NO_SL');
            expect(res.labelPt).toBe('Intraday · Londres');
        });
    });
});
