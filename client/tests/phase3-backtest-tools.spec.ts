import test from 'node:test';
import assert from 'node:assert/strict';
import type { KLineData } from 'klinecharts';
import type { Period, SymbolInfo } from '@klinecharts/pro';
import {
    formatCutPreviewTimestamp,
    resolveCutTargetCandle,
} from '../src/components/kline-replay/hooks/cutPreviewUtils.ts';
import {
    buildOverlayStylesPayload,
    DEFAULT_DRAWING_STYLE,
} from '../src/components/kline-replay/hooks/drawingOverlayUtils.ts';
import { CustomKLineDatafeed } from '../src/services/klineDatafeed.ts';

function makeCandles(count: number, stepMs: number = 15 * 60_000, startTs: number = Date.UTC(2026, 2, 1, 0, 0, 0)): KLineData[] {
    const out: KLineData[] = [];
    for (let i = 0; i < count; i++) {
        const open = 2500 + i * 0.25;
        out.push({
            timestamp: startTs + i * stepMs,
            open,
            high: open + 1.5,
            low: open - 1.2,
            close: open + 0.5,
            volume: 100 + i,
        });
    }
    return out;
}

const TEST_SYMBOL: SymbolInfo = {
    ticker: 'XAUUSD',
    name: 'Gold Spot',
    shortName: 'XAUUSD',
    exchange: 'CFD',
    market: 'cfd',
    pricePrecision: 2,
    volumePrecision: 0,
    priceCurrency: 'USD',
    type: 'CFD',
};

const PERIOD_15M: Period = { multiplier: 15, timespan: 'minute', text: '15m' };

test('resolveCutTargetCandle resolves exact candle across start, middle, end, and timestamp fallback without off-by-one drift', () => {
    const full = makeCandles(200);
    const visible = full.slice(50, 150);

    assert.equal(resolveCutTargetCandle([], full, 10), null);
    assert.equal(resolveCutTargetCandle(visible, [], 10), null);
    assert.equal(resolveCutTargetCandle(visible, full, null, null), null);

    // First visible candle (<5% of visible/full range) resolves accurately to fullIndex 50
    const firstTarget = resolveCutTargetCandle(visible, full, 0);
    assert.ok(firstTarget);
    assert.equal(firstTarget.visibleIndex, 0);
    assert.equal(firstTarget.fullIndex, 50);
    assert.equal(firstTarget.bar.timestamp, full[50].timestamp);
    assert.equal(firstTarget.hiddenVisibleCount, 99);
    assert.equal(firstTarget.hiddenFullCount, 149);

    // Middle visible candle resolves cleanly
    const midTarget = resolveCutTargetCandle(visible, full, 25);
    assert.ok(midTarget);
    assert.equal(midTarget.visibleIndex, 25);
    assert.equal(midTarget.fullIndex, 75);
    assert.equal(midTarget.hiddenVisibleCount, 74);

    // Last visible candle (>99%) is not clamped backward
    const lastTarget = resolveCutTargetCandle(visible, full, 99);
    assert.ok(lastTarget);
    assert.equal(lastTarget.visibleIndex, 99);
    assert.equal(lastTarget.fullIndex, 149);
    assert.equal(lastTarget.hiddenVisibleCount, 0);
    assert.equal(lastTarget.hiddenFullCount, 50);

    // Timestamp fallback when hoveredIdx is absent
    const byTs = resolveCutTargetCandle(visible, full, undefined, visible[12].timestamp);
    assert.ok(byTs);
    assert.equal(byTs.visibleIndex, 12);
    assert.equal(byTs.fullIndex, 62);
});

test('CustomKLineDatafeed.setReplayIndex cuts exactly at target index including <5% and >99% edges', async () => {
    const origFetch = globalThis.fetch;
    (globalThis as any).fetch = async () => ({ ok: false, status: 503, json: async () => ({}) });

    try {
        const df = new CustomKLineDatafeed('DEMO');
        const history = await df.getHistoryKLineData(TEST_SYMBOL, PERIOD_15M);
        assert.ok(history.length >= 200);

        const full = df.getFullHistory();
        const earlyIdx = 2; // <5% edge (would have been clamped to 5% by old ratio cut)
        const earlySliced = df.setReplayIndex(earlyIdx);
        assert.equal(earlySliced.length, earlyIdx + 1);
        assert.equal(earlySliced[earlySliced.length - 1].timestamp, full[earlyIdx].timestamp);
        assert.equal(df.getReplayState().replayIndex, earlyIdx);
        assert.equal(df.getReplayState().replayActive, true);

        const lateIdx = full.length - 1; // >99% edge
        const lateSliced = df.setReplayIndex(lateIdx);
        assert.equal(lateSliced.length, full.length);
        assert.equal(lateSliced[lateSliced.length - 1].timestamp, full[lateIdx].timestamp);
        assert.equal(df.getReplayState().replayIndex, lateIdx);

        df.dispose();
    } finally {
        (globalThis as any).fetch = origFetch;
    }
});

test('DEFAULT_DRAWING_STYLE and buildOverlayStylesPayload enforce thin 1px lines and crisp anchor handles', () => {
    assert.equal(DEFAULT_DRAWING_STYLE.lineSize, 1);

    const payload = buildOverlayStylesPayload(DEFAULT_DRAWING_STYLE);
    assert.equal(payload.line.size, 1);
    assert.equal(payload.polygon.borderSize, 1);
    assert.equal(payload.rect.borderSize, 1);
    assert.equal(payload.circle.borderSize, 1);
    assert.equal(payload.point.radius, 4);
});

test('formatCutPreviewTimestamp formats dates in PT/EN and handles invalid timezones safely', () => {
    const ts = Date.UTC(2026, 2, 10, 14, 30, 0);
    const enLabel = formatCutPreviewTimestamp(ts, 'en', 'UTC');
    const ptLabel = formatCutPreviewTimestamp(ts, 'pt', 'Invalid/Zone');
    assert.ok(enLabel.length > 0);
    assert.ok(ptLabel.length > 0);
    assert.equal(formatCutPreviewTimestamp(Number.NaN, 'pt'), '');
});
