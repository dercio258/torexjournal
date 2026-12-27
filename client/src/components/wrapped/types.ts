export type WrappedAspect = 'story' | 'feed';

export type WrappedEdition = 'EMPTY' | 'EARLY' | 'COMPACT' | 'FULL';

export type WrappedCardId =
    | 'cover'
    | 'rhythm'
    | 'timing'
    | 'asset'
    | 'best-trade'
    | 'discipline'
    | 'archetype'
    | 'result'
    | 'poster'
    | 'closing';

export type WrappedSessionBucket = 'asia' | 'london' | 'overlap' | 'ny';

export interface TradingWrappedStatus {
    isYearEndSeason: boolean;
    isPreliminary: boolean;
    targetYear: number;
    availableYears: number[];
    totalTradesInTargetYear: number;
    activeDaysInTargetYear?: number;
    isEligible?: boolean;
    edition: WrappedEdition;
    netPnl: number;
    returnPct: number | null;
    isPositiveYear: boolean;
    bestAssetSymbol: string | null;
    currency: string;
    autoSpotlight: boolean;
}

export interface WrappedAssetStat {
    symbol: string;
    netPnl: number;
    trades: number;
    wins: number;
    winRate: number;
    totalR: number;
    shareOfProfitPct: number;
}

export interface WrappedBestTrade {
    id: string;
    symbol: string;
    side: 'BUY' | 'SELL' | 'OTHER';
    netPnl: number;
    rMultiple: number | null;
    openPrice: number | null;
    closePrice: number | null;
    volume: number;
    openTime: string | null;
    closeTime: string | null;
    localDateLabelPt: string | null;
    localDateLabelEn: string | null;
    holdMinutes: number | null;
}

export interface WrappedMonthlyPoint {
    monthIndex: number;
    labelPt: string;
    labelEn: string;
    netPnl: number;
    cumulativePnl: number;
    trades: number;
    wins: number;
    winRate: number;
}

export interface WrappedSessionStat {
    bucket: WrappedSessionBucket;
    labelPt: string;
    labelEn: string;
    netPnl: number;
    trades: number;
    wins: number;
    winRate: number;
}

export interface WrappedWeekdayStat {
    weekdayIndex: number;
    labelPt: string;
    labelEn: string;
    netPnl: number;
    trades: number;
    winRate: number;
}

export interface WrappedHourStat {
    hour: number;
    label: string;
    netPnl: number;
    trades: number;
}

export interface WrappedBestPhase {
    kind: 'MONTH' | 'IMPROVEMENT';
    labelPt: string;
    labelEn: string;
    detailPt: string;
    detailEn: string;
    metricValue: string;
    netPnl: number | null;
    trades: number;
}

export interface WrappedPsychologyInsight {
    journalEntriesCount: number;
    bestMoodPt: string | null;
    bestMoodEn: string | null;
    bestMoodWinRate: number | null;
    bestMoodTrades?: number | null;
}

export interface WrappedYoyComparison {
    previousYear: number;
    winRateDeltaPts: number;
    tradesDelta: number;
}

export interface WrappedArchetype {
    code: string;
    titlePt: string;
    titleEn: string;
    subtitlePt: string;
    subtitleEn: string;
    insightPt: string;
    insightEn: string;
}

export interface TradingWrappedReport {
    year: number;
    availableYears: number[];
    edition: WrappedEdition;
    hasData: boolean;
    isYearEndSeason: boolean;
    isPreliminary: boolean;
    isPositiveYear: boolean;
    defaultPrivacyMode: boolean;
    timezone: string;
    generatedAt: string;
    currency: string;
    scopeLabel: string;
    trader: {
        firstName: string;
        displayName: string;
        username: string | null;
        handle: string;
        memberSinceYear: number;
    };
    overview: {
        totalTrades: number;
        wins: number;
        losses: number;
        breakeven: number;
        activeTradingDays: number;
        uniqueSymbols: number;
        totalVolume: number;
        startBalance: number;
        netPnl: number;
        returnPct: number | null;
        grossProfit: number;
        grossLoss: number;
        winRate: number;
        profitFactor: number;
        expectancy: number;
        avgWin: number;
        avgLoss: number;
        payoffRatio: number;
        avgRMultiple: number | null;
        totalRMultiple: number | null;
        avgHoldMinutes: number | null;
    };
    bestAsset: WrappedAssetStat | null;
    topAssets: WrappedAssetStat[];
    bestTrade: WrappedBestTrade | null;
    monthlyCurve: WrappedMonthlyPoint[];
    bestMonth: WrappedMonthlyPoint | null;
    bestWeekday: WrappedWeekdayStat | null;
    bestHour: WrappedHourStat | null;
    bestSession: WrappedSessionStat | null;
    sessionBreakdown: WrappedSessionStat[];
    bestPhase: WrappedBestPhase | null;
    psychology: WrappedPsychologyInsight;
    yoyComparison: WrappedYoyComparison | null;
    discipline: {
        longestWinStreak: number;
        longestLossStreak: number;
        slCompliancePct: number;
        tpUsagePct: number;
        greenDays: number;
        redDays: number;
        greenDaysPct: number;
        bestDay: {
            date: string;
            netPnl: number;
            trades: number;
        } | null;
    };
    archetype: WrappedArchetype;
    narratives: {
        coverPt: string;
        coverEn: string;
        rhythmPt: string;
        rhythmEn: string;
        timingPt: string;
        timingEn: string;
        assetHeadlinePt: string;
        assetHeadlineEn: string;
        assetSubPt: string;
        assetSubEn: string;
        bestTradeHeadlinePt: string;
        bestTradeHeadlineEn: string;
        disciplinePt: string;
        disciplineEn: string;
        resultPt: string;
        resultEn: string;
    };
    shareCaptions: {
        publicPt: string;
        publicEn: string;
        privatePt: string;
        privateEn: string;
    };
}

export interface WrappedCardMeta {
    id: WrappedCardId;
    labelPt: string;
    labelEn: string;
}

export const WRAPPED_FULL_ORDER: WrappedCardMeta[] = [
    { id: 'cover', labelPt: 'Capa', labelEn: 'Cover' },
    { id: 'rhythm', labelPt: 'Ritmo', labelEn: 'Rhythm' },
    { id: 'timing', labelPt: 'Timing', labelEn: 'Timing' },
    { id: 'asset', labelPt: 'Ativo', labelEn: 'Asset' },
    { id: 'best-trade', labelPt: 'O Trade', labelEn: 'The Trade' },
    { id: 'discipline', labelPt: 'Disciplina', labelEn: 'Discipline' },
    { id: 'archetype', labelPt: 'Perfil', labelEn: 'Profile' },
    { id: 'result', labelPt: 'Resultado', labelEn: 'Result' },
    { id: 'poster', labelPt: 'Resumo', labelEn: 'Summary' },
    { id: 'closing', labelPt: '2027', labelEn: 'Next Year' },
];

export const WRAPPED_COMPACT_ORDER: WrappedCardMeta[] = [
    { id: 'cover', labelPt: 'Capa', labelEn: 'Cover' },
    { id: 'rhythm', labelPt: 'Ritmo', labelEn: 'Rhythm' },
    { id: 'asset', labelPt: 'Ativo', labelEn: 'Asset' },
    { id: 'poster', labelPt: 'Resumo', labelEn: 'Summary' },
    { id: 'closing', labelPt: '2027', labelEn: 'Next Year' },
];
