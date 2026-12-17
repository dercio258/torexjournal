import React, { useEffect, useRef, useState } from 'react';
import {
    init,
    dispose,
    CandleType,
    LineType,
    TooltipShowRule,
    type Chart,
    type KLineData,
} from 'klinecharts';

export interface EarthHorizonBackgroundProps {
    className?: string;
}

/* ============================================================================
   AUTHENTIC BACKTESTING REPLAY CANDLESTICK LAYER (`klinecharts`)
   Uses the exact KLineCharts engine & theme tokens (`--ds-data-pos` / `--ds-data-neg`)
   from `KLineChartProTerminal.tsx` to render genuine OHLC replay candlesticks
   rising in realistic market structure and oscillating tick-by-tick in real time.
   ============================================================================ */

const STEP_MS = 15 * 60 * 1000; // M15 Replay timeframe (same default as Backtesting Replay)
const BAR_DURATION_SEC = 2.5;   // Smooth 2.5s live tick-by-tick formation per Replay candle

function seededNoise(step: number, salt: number): number {
    const x = Math.sin(step * 127.1 + salt * 311.7) * 43758.5453123;
    return x - Math.floor(x);
}

/**
 * Generates realistic institutional XAUUSD M15 OHLC bars with strict `open === prevClose`
 * continuity and natural bullish market structure (impulse legs, 2-3 bar pullbacks,
 * liquidity sweep wicks, and higher-high breakouts).
 */
function buildTargetReplayBar(prevClose: number, stepIndex: number, timestamp: number): KLineData {
    const wavePos = ((stepIndex % 14) + 14) % 14;
    const r1 = seededNoise(stepIndex, 1);
    const r2 = seededNoise(stepIndex, 2);
    const r3 = seededNoise(stepIndex, 3);

    // Structured wave bias: impulse up (0..4), healthy pullback (5..8), breakout continuation (9..13)
    let structuralBias = 0.55;
    if (wavePos <= 4) {
        structuralBias = wavePos === 2 ? -0.35 : 1.05;
    } else if (wavePos <= 8) {
        structuralBias = wavePos === 8 ? 0.45 : -0.92;
    } else {
        structuralBias = wavePos === 11 ? -0.42 : 1.18;
    }

    const volatility = 2.35;
    const rawDelta = structuralBias * 1.35 + (r1 - 0.48) * volatility * 1.45;
    // Ensure bodies have crisp, readable proportions (occasional doji, mostly clear bodies)
    const bodyDelta =
        Math.abs(rawDelta) < 0.28
            ? (rawDelta >= 0 ? 0.34 : -0.34)
            : rawDelta;

    const open = Number(prevClose.toFixed(2));
    const close = Number(Math.max(1800, open + bodyDelta).toFixed(2));
    const isBull = close >= open;

    // Authentic liquidity-sweep & rejection wicks
    const upperWickMul = wavePos === 4 || wavePos === 13 ? 1.25 : 0.68;
    const lowerWickMul = wavePos === 8 || wavePos === 0 ? 1.35 : 0.72;

    const upperWick = (0.28 + r2 * 1.55) * upperWickMul * (isBull ? 0.85 : 1.05);
    const lowerWick = (0.28 + r3 * 1.55) * lowerWickMul * (isBull ? 1.10 : 0.85);

    const high = Number((Math.max(open, close) + upperWick).toFixed(2));
    const low = Number((Math.min(open, close) - lowerWick).toFixed(2));
    const volume = Math.round(240 + (Math.abs(bodyDelta) + upperWick + lowerWick) * 190);

    return {
        timestamp,
        open,
        high,
        low,
        close,
        volume,
    };
}

function generateInitialReplayHistory(count: number): {
    history: KLineData[];
    nextStepIndex: number;
} {
    const nowAligned = Math.floor(Date.now() / STEP_MS) * STEP_MS;
    const startTs = nowAligned - count * STEP_MS;
    const history: KLineData[] = [];
    let price = 2652.40; // Exact XAUUSD anchor from `klineDatafeed.ts`

    for (let i = 0; i < count; i++) {
        const ts = startTs + i * STEP_MS;
        const bar = buildTargetReplayBar(price, i, ts);
        history.push(bar);
        price = bar.close;
    }

    return { history, nextStepIndex: count };
}

/**
 * Computes realistic intra-bar price action at normalized progress `p` in [0, 1],
 * sweeping the opening wick first, driving toward the opposite extreme, and settling
 * into `target.close` while oscillating smoothly with live market micro-ticks.
 */
function sampleIntraBarTickPrice(target: KLineData, p: number, elapsedSec: number): number {
    const isBull = target.close >= target.open;
    const firstExtreme = isBull ? target.low : target.high;
    const secondExtreme = isBull ? target.high : target.low;

    const smooth = (t: number) => {
        const c = Math.max(0, Math.min(1, t));
        return c * c * (3 - 2 * c);
    };

    let basePrice: number;
    if (p < 0.26) {
        const u = smooth(p / 0.26);
        basePrice = target.open + (firstExtreme - target.open) * u;
    } else if (p < 0.76) {
        const u = smooth((p - 0.26) / 0.50);
        basePrice = firstExtreme + (secondExtreme - firstExtreme) * u;
    } else {
        const u = smooth((p - 0.76) / 0.24);
        basePrice = secondExtreme + (target.close - secondExtreme) * u;
    }

    // Live harmonic tick oscillation (tapers at open/close endpoints to preserve exact continuity)
    const range = Math.max(0.6, target.high - target.low);
    const envelope = Math.sin(Math.PI * Math.max(0, Math.min(1, p)));
    const microTick =
        (Math.sin(elapsedSec * 6.4) * 0.13 + Math.cos(elapsedSec * 11.2) * 0.06) *
        range *
        envelope;

    const clamped = Math.max(target.low, Math.min(target.high, basePrice + microTick));
    return Number(clamped.toFixed(2));
}

const BacktestReplayCandleLayer: React.FC<{
    reducedMotion: boolean;
    inView: boolean;
}> = ({ reducedMotion, inView }) => {
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<Chart | null>(null);
    const replayStateRef = useRef<{
        history: KLineData[];
        stepIndex: number;
        activeTarget: KLineData;
        liveBar: KLineData;
        barElapsed: number;
    } | null>(null);

    // 1. Mount & configure genuine `klinecharts` instance with Torex Backtesting Replay theme
    useEffect(() => {
        const el = chartContainerRef.current;
        if (!el) return;

        const chart = init(el);
        if (!chart) return;
        chartRef.current = chart;

        chart.setZoomEnabled(false);
        chart.setScrollEnabled(false);
        chart.setPriceVolumePrecision(2, 0);

        // Exact `--ds-data-pos` (14 165 160) & `--ds-data-neg` (220 38 38) from `useChartTheme.ts`
        const upBody = 'rgba(14, 165, 160, 0.82)';
        const upBorder = 'rgba(20, 184, 166, 0.98)';
        const downBody = 'rgba(220, 38, 38, 0.78)';
        const downBorder = 'rgba(239, 68, 68, 0.95)';
        const neutralTick = 'rgba(148, 163, 184, 0.75)';

        chart.setStyles({
            grid: {
                show: true,
                horizontal: {
                    show: true,
                    size: 1,
                    color: 'rgba(255, 255, 255, 0.045)',
                    style: LineType.Dashed,
                    dashedValue: [4, 6],
                },
                vertical: {
                    show: false,
                    size: 1,
                    color: 'rgba(0, 0, 0, 0)',
                    style: LineType.Solid,
                    dashedValue: [2, 2],
                },
            },
            candle: {
                type: CandleType.CandleSolid,
                bar: {
                    upColor: upBody,
                    downColor: downBody,
                    noChangeColor: neutralTick,
                    upBorderColor: upBorder,
                    downBorderColor: downBorder,
                    noChangeBorderColor: neutralTick,
                    upWickColor: upBorder,
                    downWickColor: downBorder,
                    noChangeWickColor: neutralTick,
                },
                priceMark: {
                    show: true,
                    high: { show: false },
                    low: { show: false },
                    last: {
                        show: true,
                        upColor: upBorder,
                        downColor: downBorder,
                        noChangeColor: neutralTick,
                        line: {
                            show: true,
                            style: LineType.Dashed,
                            dashedValue: [4, 4],
                            size: 1,
                        },
                        text: {
                            show: false,
                        },
                    },
                },
                tooltip: {
                    showRule: TooltipShowRule.None,
                },
            },
            xAxis: {
                show: false,
                size: 0,
                axisLine: { show: false },
                tickLine: { show: false },
                tickText: { show: false },
            },
            yAxis: {
                show: false,
                size: 0,
                inside: true,
                axisLine: { show: false },
                tickLine: { show: false },
                tickText: { show: false },
            },
            separator: {
                size: 0,
                color: 'rgba(0, 0, 0, 0)',
            },
            crosshair: {
                show: false,
            },
        });

        chart.setPaneOptions({
            id: 'candle_pane',
            gap: { top: 0.20, bottom: 0.18 },
        });

        const applyResponsiveSpacing = () => {
            const w = el.clientWidth || window.innerWidth;
            const compact = w < 768;
            chart.setBarSpace(compact ? 13 : 19);
            chart.setOffsetRightDistance(compact ? 48 : Math.round(w * 0.14));
            chart.resize();
        };

        applyResponsiveSpacing();

        const { history, nextStepIndex } = generateInitialReplayHistory(96);
        const lastCompleted = history[history.length - 1];
        const firstActiveTarget = buildTargetReplayBar(
            lastCompleted.close,
            nextStepIndex,
            lastCompleted.timestamp + STEP_MS
        );
        const initialLiveBar: KLineData = {
            timestamp: firstActiveTarget.timestamp,
            open: firstActiveTarget.open,
            high: firstActiveTarget.open,
            low: firstActiveTarget.open,
            close: firstActiveTarget.open,
            volume: 60,
        };

        replayStateRef.current = {
            history,
            stepIndex: nextStepIndex,
            activeTarget: firstActiveTarget,
            liveBar: initialLiveBar,
            barElapsed: 0.85,
        };

        chart.applyNewData([...history, initialLiveBar], false);
        chart.scrollToRealTime(0);

        const ro = new ResizeObserver(() => {
            requestAnimationFrame(() => {
                applyResponsiveSpacing();
                chart.scrollToRealTime(0);
            });
        });
        ro.observe(el);

        return () => {
            ro.disconnect();
            dispose(el);
            chartRef.current = null;
            replayStateRef.current = null;
        };
    }, []);

    // 2. Live Replay Playback Loop (60fps intra-bar tick oscillation + step-by-step candle creation)
    useEffect(() => {
        const chart = chartRef.current;
        const st = replayStateRef.current;
        if (!chart || !st || reducedMotion || !inView) return;

        let rafId = 0;
        let prevNow = performance.now();
        let totalElapsed = 12.0;

        const tick = (now: number) => {
            const dt = Math.min(0.05, Math.max(0, (now - prevNow) / 1000));
            prevNow = now;
            totalElapsed += dt;

            const state = replayStateRef.current;
            const activeChart = chartRef.current;
            if (!state || !activeChart) return;

            state.barElapsed += dt;

            if (state.barElapsed >= BAR_DURATION_SEC) {
                // 1) Finalize completed Replay candle with exact target OHLC
                const completed: KLineData = { ...state.activeTarget };
                activeChart.updateData(completed);
                state.history.push(completed);

                // Keep memory bounded smoothly over long sessions
                const needsTrim = state.history.length > 220;
                if (needsTrim) {
                    state.history = state.history.slice(state.history.length - 140);
                }

                // 2) Advance to next Replay candle (`open === completed.close`)
                state.stepIndex += 1;
                const nextTs = completed.timestamp + STEP_MS;
                const nextTarget = buildTargetReplayBar(completed.close, state.stepIndex, nextTs);
                const nextLive: KLineData = {
                    timestamp: nextTs,
                    open: completed.close,
                    high: completed.close,
                    low: completed.close,
                    close: completed.close,
                    volume: 45,
                };

                state.activeTarget = nextTarget;
                state.liveBar = nextLive;
                state.barElapsed = state.barElapsed % BAR_DURATION_SEC;

                if (needsTrim) {
                    activeChart.applyNewData([...state.history, nextLive], false);
                    activeChart.scrollToRealTime(0);
                } else {
                    activeChart.updateData(nextLive);
                }
            } else {
                // Intra-bar live tick oscillation on the forming Replay candle
                const progress = state.barElapsed / BAR_DURATION_SEC;
                const livePrice = sampleIntraBarTickPrice(state.activeTarget, progress, totalElapsed);

                state.liveBar = {
                    timestamp: state.activeTarget.timestamp,
                    open: state.activeTarget.open,
                    high: Math.max(state.liveBar.high, livePrice),
                    low: Math.min(state.liveBar.low, livePrice),
                    close: livePrice,
                    volume: Math.round(45 + (state.activeTarget.volume ?? 0) * progress),
                };

                activeChart.updateData(state.liveBar);
            }

            rafId = window.requestAnimationFrame(tick);
        };

        rafId = window.requestAnimationFrame(tick);
        return () => window.cancelAnimationFrame(rafId);
    }, [reducedMotion, inView]);

    const edgeMask =
        'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.85) 9%, #000 18%, #000 88%, transparent 100%)';

    return (
        <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-[10%] top-[14%] z-[7] opacity-[0.28] sm:opacity-[0.32]"
            style={{
                maskImage: edgeMask,
                WebkitMaskImage: edgeMask,
            }}
        >
            <div ref={chartContainerRef} className="pointer-events-none h-full w-full" />
        </div>
    );
};

/* ============================================================================
   ZERO-WEBGL CSS ORBITAL HORIZON LAYER
   Replaces the heavy Three.js WebGL scene (~888 KB) with pure GPU-composited
   CSS gradients, subtle starfield speckles, and atmospheric sapphire rim glow.
   ============================================================================ */

const CssEarthHorizonLayer: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden bg-[#02040A]">
        {/* Deep Space Ambient Radial Glow */}
        <div
            className="absolute inset-0"
            style={{
                background:
                    'radial-gradient(ellipse 85% 44% at 50% 88%, rgba(29, 78, 216, 0.22) 0%, rgba(16, 185, 129, 0.08) 28%, rgba(5, 12, 28, 0.42) 52%, #02040A 80%)',
            }}
        />
        {/* Subtle Starfield Dots */}
        <div
            className={`absolute inset-0 opacity-35 ${reducedMotion ? '' : 'animate-pulse'}`}
            style={{
                animationDuration: '7s',
                backgroundImage:
                    'radial-gradient(1px 1px at 14% 18%, rgba(226,232,240,0.85), transparent), radial-gradient(1.5px 1.5px at 29% 11%, rgba(147,197,253,0.7), transparent), radial-gradient(1px 1px at 46% 24%, rgba(226,232,240,0.6), transparent), radial-gradient(1.5px 1.5px at 67% 14%, rgba(110,231,183,0.65), transparent), radial-gradient(1px 1px at 82% 22%, rgba(226,232,240,0.8), transparent), radial-gradient(1px 1px at 91% 31%, rgba(147,197,253,0.55), transparent)',
            }}
        />
        {/* Solar Corona Bloom */}
        <div
            className="absolute left-1/2 top-[70%] h-40 w-[86vw] -translate-x-1/2 rounded-full blur-2xl"
            style={{
                background:
                    'radial-gradient(ellipse 50% 50% at 50% 50%, rgba(59, 130, 246, 0.28) 0%, rgba(16, 185, 129, 0.10) 45%, transparent 78%)',
            }}
        />
        {/* Curved Planetary Horizon Arc */}
        <div
            className="absolute left-1/2 top-[76%] h-[130vw] w-[180vw] -translate-x-1/2 rounded-[50%]"
            style={{
                background: 'radial-gradient(circle at 50% 12%, #050E21 0%, #02050E 42%, #010206 76%)',
                boxShadow:
                    '0 -1px 14px rgba(96, 165, 250, 0.44), 0 -12px 54px rgba(37, 99, 235, 0.30), inset 0 3px 18px rgba(59, 130, 246, 0.24)',
            }}
        />
    </div>
);

/* ============================================================================
   PUBLIC REUSABLE COMPONENT — EarthHorizonBackground
   ============================================================================ */

export const EarthHorizonBackground: React.FC<EarthHorizonBackgroundProps> = ({ className = '' }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [reducedMotion, setReducedMotion] = useState<boolean>(false);
    const [inView, setInView] = useState<boolean>(true);

    useEffect(() => {
        const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        setReducedMotion(mqMotion.matches);
        const onMotionChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
        mqMotion.addEventListener('change', onMotionChange);
        return () => mqMotion.removeEventListener('change', onMotionChange);
    }, []);

    useEffect(() => {
        const el = containerRef.current;
        if (!el || typeof IntersectionObserver === 'undefined') return;

        const observer = new IntersectionObserver(
            ([entry]) => setInView(entry.isIntersecting),
            { threshold: 0.01 }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    return (
        <div
            ref={containerRef}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-0 select-none overflow-hidden bg-[#02040A] ${className}`}
        >
            <CssEarthHorizonLayer reducedMotion={reducedMotion} />

            {/* Authentic Backtesting Replay Candlesticks (`klinecharts` engine) */}
            <BacktestReplayCandleLayer reducedMotion={reducedMotion} inView={inView} />

            {/* Soft central readability halo behind headline & subheadline */}
            <div
                className="pointer-events-none absolute inset-0 z-[8]"
                style={{
                    background:
                        'radial-gradient(ellipse 50% 36% at 50% 42%, rgba(2, 4, 10, 0.52) 0%, rgba(2, 4, 10, 0.16) 65%, rgba(2, 4, 10, 0) 100%)',
                }}
            />

            {/* Top navbar readability gradient */}
            <div
                className="pointer-events-none absolute inset-x-0 top-0 z-10 h-32"
                style={{
                    background: 'linear-gradient(180deg, rgba(2, 4, 10, 0.90) 0%, rgba(2, 4, 10, 0) 100%)',
                }}
            />

            {/* Bottom obsidian blend */}
            <div
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-28"
                style={{
                    background: 'linear-gradient(0deg, #02040A 0%, rgba(2, 4, 10, 0.55) 45%, rgba(2, 4, 10, 0) 100%)',
                }}
            />
        </div>
    );
};

export default EarthHorizonBackground;
