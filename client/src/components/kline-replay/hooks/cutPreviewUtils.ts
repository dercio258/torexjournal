import type { KLineData } from 'klinecharts';

export interface ResolvedCutTarget {
    visibleIndex: number;
    fullIndex: number;
    bar: KLineData;
    hiddenVisibleCount: number;
    hiddenFullCount: number;
}

/**
 * Resolves the exact candle targeted by the user's cursor in cut-candle mode,
 * mapping between the currently rendered visible list and `fullHistory` without
 * percentage clamping or off-by-one drift.
 */
export function resolveCutTargetCandle(
    visibleCandles: KLineData[],
    fullHistory: KLineData[],
    hoveredIdx?: number | null,
    hoveredTs?: number | null
): ResolvedCutTarget | null {
    if (!Array.isArray(visibleCandles) || visibleCandles.length === 0) return null;
    if (!Array.isArray(fullHistory) || fullHistory.length === 0) return null;

    let visibleIndex = -1;
    if (typeof hoveredIdx === 'number' && Number.isFinite(hoveredIdx)) {
        visibleIndex = Math.max(0, Math.min(visibleCandles.length - 1, Math.round(hoveredIdx)));
    } else if (typeof hoveredTs === 'number' && Number.isFinite(hoveredTs) && hoveredTs > 0) {
        const matchIdx = visibleCandles.findIndex((b) => b.timestamp >= hoveredTs);
        visibleIndex = matchIdx >= 0 ? matchIdx : visibleCandles.length - 1;
    } else {
        return null;
    }

    const bar = visibleCandles[visibleIndex];
    if (!bar) return null;

    let fullIndex = fullHistory.findIndex((b) => b.timestamp === bar.timestamp);
    if (fullIndex < 0) {
        let floorIdx = -1;
        for (let i = 0; i < fullHistory.length; i++) {
            if (fullHistory[i].timestamp <= bar.timestamp) {
                floorIdx = i;
            } else {
                break;
            }
        }
        fullIndex = floorIdx >= 0 ? floorIdx : 0;
    }

    return {
        visibleIndex,
        fullIndex,
        bar,
        hiddenVisibleCount: Math.max(0, visibleCandles.length - 1 - visibleIndex),
        hiddenFullCount: Math.max(0, fullHistory.length - 1 - fullIndex),
    };
}

/**
 * Formats a candle timestamp for the floating TradingView-style cut preview badge,
 * falling back safely when a custom timezone identifier is rejected by Intl.
 */
export function formatCutPreviewTimestamp(ts: number, locale: string, timezone?: string): string {
    if (!Number.isFinite(ts)) return '';
    const dateLocale = locale === 'en' ? 'en-US' : 'pt-BR';
    try {
        return new Date(ts).toLocaleString(dateLocale, {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
            ...(timezone && timezone !== 'local' ? { timeZone: timezone } : {}),
        });
    } catch {
        return new Date(ts).toLocaleString(dateLocale, {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
        });
    }
}
