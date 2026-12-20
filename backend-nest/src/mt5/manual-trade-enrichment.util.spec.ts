import {
    hasSlTelemetryForTrade,
    inferTradeExecutionMetadata,
} from './manual-trade-enrichment.util';

describe('manual-trade-enrichment.util', () => {
    it('infers TP closeReason, initialSl/initialTp, and positive R-Multiple on file import with SL/TP', () => {
        const res = inferTradeExecutionMetadata({
            source: 'FILE_IMPORT',
            type: 'BUY',
            openPrice: 2600,
            closePrice: 2620,
            sl: 2590,
            tp: 2620,
        });

        expect(res.initialSl).toBe(2590);
        expect(res.initialTp).toBe(2620);
        expect(res.closeReason).toBe('TP');
        expect(res.rMultiple).toBe(2);
        expect(res.qualityFlags.telemetrySource).toBe('FILE_IMPORT_WITH_SL');
        expect(res.qualityFlags.hasSlTelemetry).toBe(true);
    });

    it('infers SL closeReason and -1R on SELL trade stopped out within tolerance', () => {
        const res = inferTradeExecutionMetadata({
            source: 'MANUAL',
            type: 'SELL',
            openPrice: 1.1,
            closePrice: 1.105,
            sl: 1.105,
            tp: 1.09,
        });

        expect(res.closeReason).toBe('SL');
        expect(res.rMultiple).toBe(-1);
        expect(res.qualityFlags.telemetrySource).toBe('MANUAL_WITH_SL');
        expect(res.qualityFlags.hasSlTelemetry).toBe(true);
    });

    it('marks manual/file imports without SL as hasSlTelemetry=false so scoring does not falsely penalize', () => {
        const res = inferTradeExecutionMetadata({
            source: 'FILE_IMPORT',
            type: 'BUY',
            openPrice: 2600,
            closePrice: 2610,
            sl: 0,
            tp: 0,
        });

        expect(res.sl).toBeNull();
        expect(res.initialSl).toBeNull();
        expect(res.rMultiple).toBeNull();
        expect(res.qualityFlags.telemetrySource).toBe('FILE_IMPORT_NO_SL_DATA');
        expect(res.qualityFlags.hasSlTelemetry).toBe(false);
        expect(hasSlTelemetryForTrade(res)).toBe(false);
    });

    it('treats MT5 synced trades without SL as real SL telemetry (genuine no-SL violation)', () => {
        const res = inferTradeExecutionMetadata({
            source: 'MT5_SYNC',
            type: 'BUY',
            openPrice: 2600,
            closePrice: 2580,
            sl: 0,
            tp: 0,
        });

        expect(res.qualityFlags.hasSlTelemetry).toBe(true);
        expect(hasSlTelemetryForTrade(res)).toBe(true);
    });
});
