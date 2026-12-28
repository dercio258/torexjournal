export type AutoStrategyStyle = 'SCALP' | 'INTRADAY' | 'SWING';

export type AutoEntryMechanic = 'BREAKOUT_ORDER' | 'LIMIT_PULLBACK' | 'MARKET_EXECUTION';

export type AutoStructurePattern =
    | 'LIQUIDITY_SWEEP'
    | 'BREAKOUT'
    | 'PULLBACK'
    | 'MEAN_REVERSION'
    | 'RANGE_BOUNCE'
    | 'IMPULSE';

export type AutoMultiOrderPattern = 'MARTINGALE' | 'GRID_SCALING' | 'HEDGING';

export type AutoStrategyConfidence = 'HIGH' | 'MEDIUM' | 'BASIC';

export interface AutoStrategyNewsEvent {
    title: string;
    currency: string;
    impact: string;
    minutesDelta: number; // openTime - eventDate in minutes (negative = before event)
    eventDate: string;
}

export interface AutoStrategyClassification {
    version: 1;
    classifiedAt: string;
    signatureKey: string;
    labelPt: string;
    labelEn: string;
    style: AutoStrategyStyle;
    executionSource: 'MANUAL' | 'EA';
    magic: number | null;
    entryMechanic: AutoEntryMechanic | null;
    trendContext: string | null;
    structurePattern: AutoStructurePattern | null;
    asianRangeBreak: boolean | null;
    volatilityRegime: string | null;
    riskProfile: 'TIGHT_STOP' | 'STANDARD_STOP' | 'WIDE_STOP' | 'NO_SL' | null;
    multiOrderPattern: AutoMultiOrderPattern | null;
    session: string | null;
    isNewsTrade: boolean;
    newsEvent: AutoStrategyNewsEvent | null;
    evidence: string[];
    confidence: AutoStrategyConfidence;
}

export interface MinimalSiblingTrade {
    id?: string | null;
    ticket?: string | null;
    symbol?: string | null;
    type?: string | null;
    volume?: number | null;
    openTime?: Date | string | null;
    closeTime?: Date | string | null;
}

export interface MinimalEconomicEvent {
    title: string;
    currency: string;
    impact?: string | null;
    eventDate: Date | string;
}

export interface ClassifyTradeInput {
    trade: {
        id?: string | null;
        ticket?: string | null;
        symbol?: string | null;
        type?: string | null;
        volume?: number | null;
        openTime?: Date | string | null;
        closeTime?: Date | string | null;
        swap?: number | null;
        magic?: number | null;
        comment?: string | null;
        orderType?: string | null;
        closeReason?: string | null;
        session?: string | null;
        sl?: number | null;
        initialSl?: number | null;
        trendAlignment?: string | null;
        volatilityRegime?: string | null;
        slToAtrRatio?: number | null;
        rMultiple?: number | null;
        qualityFlags?: Record<string, any> | null;
    };
    siblings?: MinimalSiblingTrade[];
    economicEvents?: MinimalEconomicEvent[];
    now?: Date;
}

const ISO_CURRENCIES = new Set([
    'USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD',
    'ZAR', 'MXN', 'SGD', 'HKD', 'SEK', 'NOK', 'PLN', 'TRY', 'CNH', 'CNY',
]);

const USD_COMMODITY_PREFIXES = ['XAU', 'GOLD', 'XAG', 'SILVER', 'USOIL', 'WTI', 'UKOIL', 'BRENT', 'NATGAS', 'COPPER'];
const USD_INDEX_TOKENS = ['US30', 'DJ30', 'WS30', 'NAS100', 'USTEC', 'NDX', 'US100', 'US500', 'SPX', 'SP500', 'US2000'];
const EUR_INDEX_TOKENS = ['GER40', 'GER30', 'DE40', 'DE30', 'DAX', 'EU50', 'FRA40', 'ES35'];
const GBP_INDEX_TOKENS = ['UK100', 'FTSE'];
const JPY_INDEX_TOKENS = ['JP225', 'NIKKEI'];
const AUD_INDEX_TOKENS = ['AUS200'];
const USD_CRYPTO_PREFIXES = ['BTC', 'ETH', 'SOL', 'XRP', 'LTC', 'ADA', 'DOGE', 'BNB'];

export function normalizeSymbolCore(raw?: string | null): string {
    if (!raw) return '';
    let s = String(raw).trim();
    // Strip common broker suffixes (.r, .raw, .pro, .ecn, .a, .m, _i, #, +)
    s = s.replace(/\.(raw|pro|ecn|std|micro|cent|mini|r|a|b|c|m|i|s)$/i, '');
    s = s.replace(/[_#+]+$/g, '');
    s = s.replace(/_i$/i, '');
    // Strip trailing lowercase 'm' on 7+ char MT5 symbols (e.g. XAUUSDm, EURUSDm)
    if (s.length >= 7 && s.endsWith('m')) {
        s = s.slice(0, -1);
    }
    return s.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function extractCurrenciesFromSymbol(raw?: string | null): string[] {
    const core = normalizeSymbolCore(raw);
    if (!core) return [];

    // 1. Standard 6-char ISO FX pair (e.g. EURUSD, GBPJPY)
    if (core.length === 6) {
        const base = core.slice(0, 3);
        const quote = core.slice(3, 6);
        const found: string[] = [];
        if (ISO_CURRENCIES.has(base)) found.push(base);
        if (ISO_CURRENCIES.has(quote) && quote !== base) found.push(quote);
        if (found.length > 0) return found;
    }

    // 2. Commodities & Energies
    for (const prefix of USD_COMMODITY_PREFIXES) {
        if (core.startsWith(prefix)) {
            const quote = core.slice(prefix.length, prefix.length + 3);
            if (ISO_CURRENCIES.has(quote) && quote !== 'USD') return ['USD', quote];
            return ['USD'];
        }
    }

    // 3. Major Equity Indices
    if (USD_INDEX_TOKENS.some((tok) => core.startsWith(tok))) return ['USD'];
    if (EUR_INDEX_TOKENS.some((tok) => core.startsWith(tok))) return ['EUR'];
    if (GBP_INDEX_TOKENS.some((tok) => core.startsWith(tok))) return ['GBP'];
    if (JPY_INDEX_TOKENS.some((tok) => core.startsWith(tok))) return ['JPY'];
    if (AUD_INDEX_TOKENS.some((tok) => core.startsWith(tok))) return ['AUD'];

    // 4. Crypto quoted in USD/USDT
    if (USD_CRYPTO_PREFIXES.some((tok) => core.startsWith(tok))) return ['USD'];

    return [];
}

function toMs(val?: Date | string | null): number | null {
    if (!val) return null;
    const ms = new Date(val).getTime();
    return Number.isFinite(ms) ? ms : null;
}

function isSellSide(rawType?: string | null): boolean {
    const t = String(rawType || '').toUpperCase();
    return t.includes('SELL') || t.includes('SHORT');
}

export function detectMultiOrderPattern(
    trade: MinimalSiblingTrade,
    siblings: MinimalSiblingTrade[] = [],
): AutoMultiOrderPattern | null {
    const targetSym = normalizeSymbolCore(trade.symbol);
    const tOpen = toMs(trade.openTime);
    if (!targetSym || tOpen === null || !siblings.length) return null;
    const tClose = toMs(trade.closeTime) ?? tOpen + 1;
    const tSell = isSellSide(trade.type);
    const tVol = Number(trade.volume) || 0;

    let hasGrid = false;
    let hasMartingale = false;

    for (const sib of siblings) {
        if (trade.id && sib.id && String(trade.id) === String(sib.id)) continue;
        if (trade.ticket && sib.ticket && String(trade.ticket) === String(sib.ticket)) continue;
        if (normalizeSymbolCore(sib.symbol) !== targetSym) continue;

        const sOpen = toMs(sib.openTime);
        if (sOpen === null) continue;
        const sClose = toMs(sib.closeTime) ?? sOpen + 1;

        // Overlap check: opened while the other position was active (or within the exact same open minute)
        const overlaps = sOpen <= tClose && sClose >= tOpen;
        if (!overlaps) continue;

        const sSell = isSellSide(sib.type);
        if (sSell !== tSell) {
            return 'HEDGING';
        }

        const sVol = Number(sib.volume) || 0;
        if (sOpen <= tOpen && tVol > 0 && sVol > 0 && tVol >= sVol * 1.35) {
            hasMartingale = true;
        } else {
            hasGrid = true;
        }
    }

    if (hasMartingale) return 'MARTINGALE';
    if (hasGrid) return 'GRID_SCALING';
    return null;
}

export function matchNearbyHighImpactNews(
    symbol: string | null | undefined,
    openTime: Date | string | null | undefined,
    events: MinimalEconomicEvent[] = [],
    windowMinutes = 15,
): AutoStrategyNewsEvent | null {
    const tOpen = toMs(openTime);
    if (tOpen === null || !events.length) return null;
    const currencies = extractCurrenciesFromSymbol(symbol);
    if (!currencies.length) return null;
    const currencySet = new Set(currencies);

    let best: AutoStrategyNewsEvent | null = null;
    let bestAbsDiff = Infinity;

    for (const ev of events) {
        const impact = String(ev.impact || '').trim().toUpperCase();
        if (impact !== 'HIGH') continue;
        const evCur = String(ev.currency || '').trim().toUpperCase();
        if (!currencySet.has(evCur)) continue;
        const evMs = toMs(ev.eventDate);
        if (evMs === null) continue;

        const diffMin = (tOpen - evMs) / 60_000;
        const absDiff = Math.abs(diffMin);
        if (absDiff <= windowMinutes && absDiff < bestAbsDiff) {
            bestAbsDiff = absDiff;
            best = {
                title: String(ev.title || '').trim(),
                currency: evCur,
                impact: 'HIGH',
                minutesDelta: Math.round(diffMin),
                eventDate: new Date(evMs).toISOString(),
            };
        }
    }

    return best;
}

function formatSessionLabel(session?: string | null): { pt: string | null; en: string | null; key: string | null } {
    const s = String(session || '').trim().toLowerCase();
    if (!s) return { pt: null, en: null, key: null };
    if (/london|londres/.test(s) && /new york|nova iorque|\bny\b/.test(s)) {
        return { pt: 'Overlap', en: 'Overlap', key: 'OVERLAP' };
    }
    if (/london|londres/.test(s)) return { pt: 'Londres', en: 'London', key: 'LONDON' };
    if (/new york|nova iorque|\bny\b/.test(s)) return { pt: 'NY', en: 'NY', key: 'NY' };
    if (/asia|ásia|tokyo|sydney/.test(s)) return { pt: 'Ásia', en: 'Asia', key: 'ASIA' };
    return { pt: String(session).trim(), en: String(session).trim(), key: String(session).trim().toUpperCase() };
}

function structureLabel(p: AutoStructurePattern): { pt: string; en: string } {
    switch (p) {
        case 'LIQUIDITY_SWEEP':
            return { pt: 'Sweep de Liquidez', en: 'Liquidity Sweep' };
        case 'BREAKOUT':
            return { pt: 'Rompimento', en: 'Breakout' };
        case 'PULLBACK':
            return { pt: 'Pullback', en: 'Pullback' };
        case 'MEAN_REVERSION':
            return { pt: 'Reversão à Média', en: 'Mean Reversion' };
        case 'RANGE_BOUNCE':
            return { pt: 'Range', en: 'Range Bounce' };
        case 'IMPULSE':
            return { pt: 'Impulso', en: 'Momentum' };
    }
}

function styleLabel(s: AutoStrategyStyle): { pt: string; en: string } {
    if (s === 'SCALP') return { pt: 'Scalp', en: 'Scalp' };
    if (s === 'SWING') return { pt: 'Swing', en: 'Swing' };
    return { pt: 'Intraday', en: 'Intraday' };
}

function multiOrderLabel(m: AutoMultiOrderPattern): { pt: string; en: string } {
    if (m === 'MARTINGALE') return { pt: 'Martingale', en: 'Martingale' };
    if (m === 'HEDGING') return { pt: 'Hedging', en: 'Hedging' };
    return { pt: 'Grid', en: 'Grid' };
}

function mapOrderTypeToMechanic(orderType?: string | null): AutoEntryMechanic | null {
    const ot = String(orderType || '').trim().toUpperCase();
    if (ot === 'BUY_STOP' || ot === 'SELL_STOP') return 'BREAKOUT_ORDER';
    if (ot === 'BUY_LIMIT' || ot === 'SELL_LIMIT') return 'LIMIT_PULLBACK';
    if (ot === 'MARKET' || ot === 'BUY' || ot === 'SELL') return 'MARKET_EXECUTION';
    return null;
}

const VALID_STRUCTURES = new Set<AutoStructurePattern>([
    'LIQUIDITY_SWEEP',
    'BREAKOUT',
    'PULLBACK',
    'MEAN_REVERSION',
    'RANGE_BOUNCE',
    'IMPULSE',
]);

export function classifyTradeStrategy(input: ClassifyTradeInput): AutoStrategyClassification {
    const { trade, siblings = [], economicEvents = [] } = input;
    const now = input.now ?? new Date();
    const qf = trade.qualityFlags && typeof trade.qualityFlags === 'object' ? trade.qualityFlags : {};
    const mkt = qf.marketContext && typeof qf.marketContext === 'object' ? qf.marketContext : {};

    const openMs = toMs(trade.openTime);
    const closeMs = toMs(trade.closeTime);
    const durationMin =
        openMs !== null && closeMs !== null && closeMs >= openMs
            ? (closeMs - openMs) / 60_000
            : null;
    const swapAbs = Math.abs(Number(trade.swap) || 0);

    // 1. Style / horizon
    let style: AutoStrategyStyle = 'INTRADAY';
    if (durationMin !== null) {
        if (durationMin < 15) style = 'SCALP';
        else if (durationMin > 24 * 60 || (durationMin >= 12 * 60 && swapAbs > 0)) style = 'SWING';
        else style = 'INTRADAY';
    } else if (swapAbs > 0) {
        style = 'SWING';
    }

    // 2. Execution source (Manual vs EA/Bot)
    const rawMagic = trade.magic !== null && trade.magic !== undefined ? Number(trade.magic) : 0;
    const hasMagic = Number.isFinite(rawMagic) && rawMagic > 0;
    const closeReasonUpper = String(trade.closeReason || '').trim().toUpperCase();
    const executionSource: 'MANUAL' | 'EA' =
        hasMagic || closeReasonUpper === 'EXPERT' ? 'EA' : 'MANUAL';
    const magic = hasMagic ? Math.trunc(rawMagic) : null;

    // 3. Entry mechanic from orderType
    const entryMechanic = mapOrderTypeToMechanic(trade.orderType);

    // 4. Multi-order pattern from overlapping siblings
    const multiOrderPattern = detectMultiOrderPattern(trade, siblings);

    // 5. High-impact news proximity
    const newsEvent = matchNearbyHighImpactNews(trade.symbol, trade.openTime, economicEvents, 15);
    const isNewsTrade = newsEvent !== null;

    // 6. Trend & volatility context
    const rawTrend = String(trade.trendAlignment || '').trim().toUpperCase();
    const trendContext = rawTrend || null;
    const rawVol = String(trade.volatilityRegime || '').trim().toUpperCase();
    const volatilityRegime = rawVol || null;

    // 7. OHLCV structure pattern (strictly factual — never guesses)
    const rawStructure = String(mkt.structurePattern || '').trim().toUpperCase() as AutoStructurePattern;
    const extensionAtr =
        mkt.extensionAtr !== undefined && mkt.extensionAtr !== null && Number.isFinite(Number(mkt.extensionAtr))
            ? Number(mkt.extensionAtr)
            : null;
    const asianRangeBreak =
        typeof mkt.asianRangeBreak === 'boolean' ? mkt.asianRangeBreak : null;

    let structurePattern: AutoStructurePattern | null = null;
    if (VALID_STRUCTURES.has(rawStructure)) {
        structurePattern = rawStructure;
    } else if (entryMechanic === 'BREAKOUT_ORDER') {
        structurePattern = 'BREAKOUT';
    } else if (trendContext === 'COUNTER_TREND' && extensionAtr !== null && Math.abs(extensionAtr) >= 1.6) {
        structurePattern = 'MEAN_REVERSION';
    } else if (trendContext === 'WITH_TREND' && entryMechanic === 'LIMIT_PULLBACK') {
        structurePattern = 'PULLBACK';
    }

    // 8. Risk profile from SL / ATR ratio
    const hasSl =
        (trade.initialSl !== null && trade.initialSl !== undefined && Number(trade.initialSl) > 0) ||
        (trade.sl !== null && trade.sl !== undefined && Number(trade.sl) > 0);
    const slAtr =
        trade.slToAtrRatio !== null &&
        trade.slToAtrRatio !== undefined &&
        Number.isFinite(Number(trade.slToAtrRatio))
            ? Number(trade.slToAtrRatio)
            : null;

    let riskProfile: AutoStrategyClassification['riskProfile'] = null;
    if (!hasSl) {
        riskProfile = 'NO_SL';
    } else if (slAtr !== null && slAtr > 0) {
        if (slAtr < 0.75) riskProfile = 'TIGHT_STOP';
        else if (slAtr <= 1.8) riskProfile = 'STANDARD_STOP';
        else riskProfile = 'WIDE_STOP';
    }

    // 9. Session
    const sess = formatSessionLabel(trade.session);

    // 10. Evidence list (100% auditable)
    const evidence: string[] = [];
    if (durationMin !== null) {
        if (durationMin < 60) evidence.push(`duration:${Math.max(1, Math.round(durationMin))}m`);
        else if (durationMin < 24 * 60) evidence.push(`duration:${(durationMin / 60).toFixed(1)}h`);
        else evidence.push(`duration:${(durationMin / (24 * 60)).toFixed(1)}d`);
    }
    if (executionSource === 'EA') {
        evidence.push(magic !== null ? `magic:${magic}` : 'closeReason:EXPERT');
    }
    if (trade.orderType) evidence.push(`orderType:${String(trade.orderType).toUpperCase()}`);
    if (trendContext) evidence.push(`trend:${trendContext}`);
    if (structurePattern) evidence.push(`structure:${structurePattern}`);
    if (asianRangeBreak) evidence.push('asianRangeBreak:true');
    if (volatilityRegime) evidence.push(`volatility:${volatilityRegime}`);
    if (slAtr !== null && slAtr > 0) evidence.push(`slToAtr:${slAtr.toFixed(2)}`);
    else if (!hasSl) evidence.push('sl:NONE');
    if (multiOrderPattern) evidence.push(`multiOrder:${multiOrderPattern}`);
    if (newsEvent) evidence.push(`news:${newsEvent.currency}:${newsEvent.title}`);

    // 11. Build concise factual PT/EN labels
    const ptParts: string[] = [];
    const enParts: string[] = [];
    const sLbl = styleLabel(style);

    if (executionSource === 'EA') {
        const eaTag = magic !== null ? `EA #${magic}` : 'EA';
        ptParts.push(eaTag);
        enParts.push(eaTag);
    }

    ptParts.push(sLbl.pt);
    enParts.push(sLbl.en);

    if (multiOrderPattern) {
        const mLbl = multiOrderLabel(multiOrderPattern);
        ptParts.push(mLbl.pt);
        enParts.push(mLbl.en);
    } else if (isNewsTrade) {
        ptParts.push('News Trading');
        enParts.push('News Trading');
    } else {
        if (trendContext === 'WITH_TREND' && structurePattern !== 'PULLBACK') {
            ptParts.push('Tendência');
            enParts.push('Trend');
        } else if (trendContext === 'COUNTER_TREND' && structurePattern !== 'MEAN_REVERSION') {
            ptParts.push('Contra-tendência');
            enParts.push('Counter-Trend');
        } else if (trendContext === 'WITH_TREND' && structurePattern === 'PULLBACK') {
            ptParts.push('Tendência');
            enParts.push('Trend');
        }

        if (structurePattern) {
            const pLbl = structureLabel(structurePattern);
            const mechSuffix =
                entryMechanic === 'LIMIT_PULLBACK' && structurePattern === 'PULLBACK'
                    ? ' (Limit)'
                    : entryMechanic === 'BREAKOUT_ORDER' && structurePattern === 'BREAKOUT'
                    ? ' (Stop)'
                    : '';
            ptParts.push(`${pLbl.pt}${mechSuffix}`);
            enParts.push(`${pLbl.en}${mechSuffix}`);
        } else if (entryMechanic === 'LIMIT_PULLBACK') {
            ptParts.push('Limit');
            enParts.push('Limit');
        } else if (entryMechanic === 'BREAKOUT_ORDER') {
            ptParts.push('Stop Order');
            enParts.push('Stop Order');
        }
    }

    if (sess.pt && sess.en) {
        ptParts.push(sess.pt);
        enParts.push(sess.en);
    }

    const labelPt = ptParts.join(' · ');
    const labelEn = enParts.join(' · ');

    // 12. Deterministic cluster signature key
    const sigTokens: string[] = [
        executionSource === 'EA' ? `EA_${magic ?? 'X'}` : 'MANUAL',
        style,
        multiOrderPattern || 'SINGLE',
        isNewsTrade ? 'NEWS' : 'NO_NEWS',
        structurePattern || 'NO_STRUCT',
        entryMechanic || 'NO_MECH',
        trendContext || 'NO_TREND',
        sess.key || 'NO_SESS',
    ];
    const signatureKey = sigTokens.join('|');

    // 13. Factual confidence tier
    let confidence: AutoStrategyConfidence = 'BASIC';
    if (
        (VALID_STRUCTURES.has(rawStructure) && (trendContext !== null || entryMechanic !== null)) ||
        isNewsTrade ||
        multiOrderPattern !== null ||
        executionSource === 'EA'
    ) {
        confidence = 'HIGH';
    } else if (entryMechanic !== null || trendContext !== null || structurePattern !== null) {
        confidence = 'MEDIUM';
    }

    return {
        version: 1,
        classifiedAt: now.toISOString(),
        signatureKey,
        labelPt,
        labelEn,
        style,
        executionSource,
        magic,
        entryMechanic,
        trendContext,
        structurePattern,
        asianRangeBreak,
        volatilityRegime,
        riskProfile,
        multiOrderPattern,
        session: trade.session || null,
        isNewsTrade,
        newsEvent,
        evidence,
        confidence,
    };
}
