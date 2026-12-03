import { Period } from '@klinecharts/pro';
import { findTimeframeByText } from '../types';

/**
 * Resolves TradingView-style typed timeframe input (e.g. "15", "60", "240", "4h", "d", "1w")
 * into a canonical chart `Period`, returning `null` if unsupported.
 */
export function resolveQuickTimeframeInput(raw: string): Period | null {
    const clean = String(raw || '').trim();
    if (!clean) return null;
    if (!/^(?:\d{1,3}[mMhHdDwW]?|[dDwW])$/.test(clean)) {
        return null;
    }
    return findTimeframeByText(clean) ?? null;
}

export interface ContextOrderAction {
    side: 'BUY' | 'SELL';
    orderType: 'LIMIT' | 'STOP';
    labelPt: string;
    labelEn: string;
}

/**
 * Determines TradingView-style Buy/Sell Limit vs Stop action given a right-clicked chart price
 * relative to the current active candle close price.
 */
export function buildChartContextOrderAction(
    side: 'BUY' | 'SELL',
    clickedPrice: number,
    currentClose: number,
): ContextOrderAction {
    const safePrice = Number.isFinite(clickedPrice) && clickedPrice > 0 ? clickedPrice : currentClose;
    const safeClose = Number.isFinite(currentClose) && currentClose > 0 ? currentClose : safePrice;

    if (side === 'BUY') {
        const orderType: 'LIMIT' | 'STOP' = safePrice < safeClose ? 'LIMIT' : 'STOP';
        return {
            side: 'BUY',
            orderType,
            labelPt: orderType === 'LIMIT' ? 'Comprar Limit' : 'Comprar Stop',
            labelEn: orderType === 'LIMIT' ? 'Buy Limit' : 'Buy Stop',
        };
    }

    const orderType: 'LIMIT' | 'STOP' = safePrice > safeClose ? 'LIMIT' : 'STOP';
    return {
        side: 'SELL',
        orderType,
        labelPt: orderType === 'LIMIT' ? 'Vender Limit' : 'Vender Stop',
        labelEn: orderType === 'LIMIT' ? 'Sell Limit' : 'Sell Stop',
    };
}
