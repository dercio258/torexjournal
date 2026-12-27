import { Injectable, BadRequestException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TradeEntity } from '../mt5/trade.entity';
import { AccountEntity } from '../account/account.entity';
import { UserEntity } from '../users/user.entity';
import { DailyNoteEntity, TradeNoteEntity } from './journal-notes.entity';

export type WrappedSessionBucket = 'asia' | 'london' | 'overlap' | 'ny';

export type WrappedEdition = 'EMPTY' | 'EARLY' | 'COMPACT' | 'FULL';

export type WrappedArchetypeCode =
    | 'PRECISION_EXECUTOR'
    | 'ASYMMETRY_STRATEGIST'
    | 'SINGLE_ASSET_SPECIALIST'
    | 'DISCIPLINED_OPERATOR'
    | 'HIGH_TEMPO_DESK'
    | 'CONSISTENT_OPERATOR'
    | 'CAPITAL_GUARDIAN'
    | 'SYSTEMATIC_ANALYST'
    | 'TACTICAL_OPERATOR';

export const WRAPPED_MIN_TRADES = 10;
export const WRAPPED_MIN_ACTIVE_DAYS = 3;
export const WRAPPED_FULL_MIN_TRADES = 20;
export const WRAPPED_FULL_MIN_ACTIVE_DAYS = 5;

export interface TradingWrappedStatus {
    isYearEndSeason: boolean;
    isPreliminary: boolean;
    targetYear: number;
    availableYears: number[];
    totalTradesInTargetYear: number;
    activeDaysInTargetYear: number;
    isEligible: boolean;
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
    monthIndex: number; // 0-11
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
    weekdayIndex: number; // 0=Sun..6=Sat
    labelPt: string;
    labelEn: string;
    netPnl: number;
    trades: number;
    winRate: number;
}

export interface WrappedHourStat {
    hour: number; // 0-23 in user tz
    label: string; // e.g. '14h'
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
    bestMoodTrades: number | null;
}

export interface WrappedYoyComparison {
    previousYear: number;
    winRateDeltaPts: number;
    tradesDelta: number;
}

export interface WrappedArchetype {
    code: WrappedArchetypeCode;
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

const MONTH_LABELS_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MONTH_LABELS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_FULL_PT = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
const MONTH_FULL_EN = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAY_LABELS_PT = [
    'Domingo',
    'Segunda-feira',
    'Terça-feira',
    'Quarta-feira',
    'Quinta-feira',
    'Sexta-feira',
    'Sábado',
];
const WEEKDAY_LABELS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const SESSION_META: Record<WrappedSessionBucket, { labelPt: string; labelEn: string }> = {
    asia: { labelPt: 'Ásia', labelEn: 'Asia' },
    london: { labelPt: 'Londres', labelEn: 'London' },
    overlap: { labelPt: 'Londres + Nova Iorque', labelEn: 'London + New York' },
    ny: { labelPt: 'Nova Iorque', labelEn: 'New York' },
};

const MOOD_TRANSLATION_EN: Record<string, string> = {
    Calmo: 'Calm',
    Focado: 'Focused',
    Confiante: 'Confident',
    Disciplinado: 'Disciplined',
    Paciente: 'Patient',
    Neutro: 'Neutral',
    Ansioso: 'Anxious',
    Estressado: 'Stressed',
    Impulsivo: 'Impulsive',
    Eufórico: 'Euphoric',
    Preocupado: 'Worried',
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function round2(n: number): number {
    if (!Number.isFinite(n)) return 0;
    return Number(n.toFixed(2));
}

function stripHtmlAndTrim(raw?: string | null): string {
    return String(raw || '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function hasNonEmptyPsychCheck(obj?: Record<string, any> | null): boolean {
    if (!obj || typeof obj !== 'object') return false;
    return Object.values(obj).some((v) => String(v ?? '').trim().length > 0);
}

function getUsdConversionFactor(currency?: string | null): number {
    const code = String(currency || 'USD').trim().toUpperCase();
    if (code === 'USC' || code === 'CENT') return 0.01;
    if (code === 'MZN') return 1 / 65;
    if (code === 'EUR') return 1.08;
    if (code === 'GBP') return 1.27;
    return 1;
}

function sanitizeTimeZone(rawTz?: string | null): string {
    const clean = String(rawTz || '').trim();
    if (!clean || clean.length > 64) return 'UTC';
    try {
        Intl.DateTimeFormat('en-US', { timeZone: clean });
        return clean;
    } catch {
        return 'UTC';
    }
}

function extractLocalParts(date: Date, timeZone: string): {
    year: number;
    monthIndex: number; // 0-11
    day: number; // 1-31
    hour: number; // 0-23
    weekdayIndex: number; // 0=Sun..6=Sat
    dayKey: string;
} {
    try {
        const dtf = new Intl.DateTimeFormat('en-US', {
            timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            hour12: false,
            weekday: 'short',
        });
        const parts = dtf.formatToParts(date);
        let year = date.getUTCFullYear();
        let month = date.getUTCMonth() + 1;
        let day = date.getUTCDate();
        let hour = date.getUTCHours();
        let wd = 'Sun';
        for (const p of parts) {
            if (p.type === 'year') year = Number(p.value);
            else if (p.type === 'month') month = Number(p.value);
            else if (p.type === 'day') day = Number(p.value);
            else if (p.type === 'hour') hour = Number(p.value) % 24;
            else if (p.type === 'weekday') wd = p.value;
        }
        const wdMap: Record<string, number> = {
            Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
        };
        const monthIndex = Math.max(0, Math.min(11, month - 1));
        const dayKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        return {
            year,
            monthIndex,
            day,
            hour,
            weekdayIndex: wdMap[wd] ?? date.getUTCDay(),
            dayKey,
        };
    } catch {
        const monthIndex = date.getUTCMonth();
        const day = date.getUTCDate();
        const year = date.getUTCFullYear();
        return {
            year,
            monthIndex,
            day,
            hour: date.getUTCHours(),
            weekdayIndex: date.getUTCDay(),
            dayKey: `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        };
    }
}

function resolveEdition(totalTrades: number, activeDays: number): WrappedEdition {
    if (totalTrades <= 0) return 'EMPTY';
    if (totalTrades < WRAPPED_MIN_TRADES || activeDays < WRAPPED_MIN_ACTIVE_DAYS) {
        return 'EARLY';
    }
    if (totalTrades < WRAPPED_FULL_MIN_TRADES || activeDays < WRAPPED_FULL_MIN_ACTIVE_DAYS) {
        return 'COMPACT';
    }
    return 'FULL';
}

function formatMoneySimple(amount: number, currency: string): string {
    const sign = amount >= 0 ? '+' : '-';
    const abs = Math.abs(round2(amount)).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    const code = (currency || 'USD').toUpperCase();
    return `${sign}${code === 'USD' ? '$' : `${code} `}${abs}`;
}

export function resolveWrappedSeasonWindow(now: Date = new Date()): {
    isYearEndSeason: boolean;
    isPreliminary: boolean;
    targetSeasonYear: number;
} {
    const month = now.getUTCMonth(); // 0 = Jan, 11 = Dec
    const day = now.getUTCDate();
    const year = now.getUTCFullYear();

    if (month === 11 && day >= 15) {
        return { isYearEndSeason: true, isPreliminary: true, targetSeasonYear: year };
    }
    if (month === 0) {
        return { isYearEndSeason: true, isPreliminary: false, targetSeasonYear: year - 1 };
    }
    return { isYearEndSeason: false, isPreliminary: false, targetSeasonYear: year };
}

function resolveSessionBucket(
    rawSession?: string | null,
    openTime?: Date | null,
    closeTime?: Date | null,
): WrappedSessionBucket {
    const t = String(rawSession || '').toLowerCase();
    const hasLondon = /london|londres/.test(t);
    const hasNy = /new york|nova iorque|\bny\b/.test(t);
    if (hasLondon && hasNy) return 'overlap';
    if (hasLondon) return 'london';
    if (hasNy) return 'ny';
    if (/sydney|tokyo|t[oó]quio|asia|ásia|asian/.test(t)) return 'asia';

    const ref = openTime || closeTime;
    if (ref && Number.isFinite(ref.getTime())) {
        const hour = ref.getUTCHours();
        if (hour >= 7 && hour <= 11) return 'london';
        if (hour >= 12 && hour <= 15) return 'overlap';
        if (hour >= 16 && hour <= 21) return 'ny';
    }
    return 'asia';
}

function normalizeTradeSide(rawType?: string | null): 'BUY' | 'SELL' | 'OTHER' {
    const t = String(rawType || '').toUpperCase();
    if (t.includes('BUY') || t.includes('LONG') || t.includes('CALL')) return 'BUY';
    if (t.includes('SELL') || t.includes('SHORT') || t.includes('PUT')) return 'SELL';
    return 'OTHER';
}

function buildAssetHeadline(symbol: string): { pt: string; en: string } {
    const s = symbol.toUpperCase();
    if (/XAU|GOLD/.test(s)) {
        return { pt: 'O ouro foi o seu mercado.', en: 'Gold was your market.' };
    }
    if (/XAG|SILVER/.test(s)) {
        return { pt: 'A prata liderou o seu ano.', en: 'Silver led your year.' };
    }
    if (/BTC|BITCOIN/.test(s)) {
        return { pt: 'O Bitcoin marcou o seu ano.', en: 'Bitcoin defined your year.' };
    }
    if (/NAS100|USTEC|NDX|NQ/.test(s)) {
        return { pt: 'O Nasdaq foi o seu terreno.', en: 'The Nasdaq was your arena.' };
    }
    if (/US30|DJ30|WS30/.test(s)) {
        return { pt: 'O Dow Jones guiou o seu ritmo.', en: 'The Dow drove your rhythm.' };
    }
    if (/EURUSD/.test(s)) {
        return { pt: 'O euro foi a sua referência.', en: 'The euro was your anchor.' };
    }
    if (/GBPUSD/.test(s)) {
        return { pt: 'A libra deu o seu compasso.', en: 'Sterling set your pace.' };
    }
    return { pt: `${symbol} dominou o seu ano.`, en: `${symbol} led your year.` };
}

function classifyArchetype(params: {
    winRate: number;
    payoffRatio: number;
    profitFactor: number;
    totalTrades: number;
    slCompliancePct: number;
    bestAssetTradeSharePct: number;
    netPnl: number;
}): WrappedArchetype {
    const {
        winRate,
        payoffRatio,
        profitFactor,
        totalTrades,
        slCompliancePct,
        bestAssetTradeSharePct,
        netPnl,
    } = params;

    if (netPnl < 0) {
        if (slCompliancePct >= 75) {
            return {
                code: 'CAPITAL_GUARDIAN',
                titlePt: 'Guardião de Capital',
                titleEn: 'Capital Guardian',
                subtitlePt: 'Risco controlado mesmo em ciclos adversos',
                subtitleEn: 'Risk contained through adverse cycles',
                insightPt: 'Gestão de risco rigorosa preserva o capital para os próximos ciclos.',
                insightEn: 'Strict risk management preserves capital for the next cycle.',
            };
        }
        if (totalTrades >= 30) {
            return {
                code: 'SYSTEMATIC_ANALYST',
                titlePt: 'Analista Sistemático',
                titleEn: 'Systematic Analyst',
                subtitlePt: 'Base sólida para calibrar a próxima fase',
                subtitleEn: 'Solid dataset to calibrate the next cycle',
                insightPt: 'O histórico acumulado permite ajustes objetivos e baseados em dados.',
                insightEn: 'The sample collected enables objective, data-driven calibration.',
            };
        }
        return {
            code: 'TACTICAL_OPERATOR',
            titlePt: 'Operador Tático',
            titleEn: 'Tactical Operator',
            subtitlePt: 'Experiência estruturada para o próximo ciclo',
            subtitleEn: 'Structured experience for the next cycle',
            insightPt: 'Os dados registados este ano orientam decisões mais precisas no próximo.',
            insightEn: 'Data logged this year guides sharper execution ahead.',
        };
    }

    if (winRate >= 58 && profitFactor >= 1.4) {
        return {
            code: 'PRECISION_EXECUTOR',
            titlePt: 'Executor de Precisão',
            titleEn: 'Precision Executor',
            subtitlePt: 'Poucos erros, escolhas certeiras',
            subtitleEn: 'Few errors, selective entries',
            insightPt: 'Taxa de acerto alta aliada a critério claro em cada entrada.',
            insightEn: 'High hit rate paired with clear selectivity on every entry.',
        };
    }

    if (payoffRatio >= 1.8 && profitFactor >= 1.2) {
        return {
            code: 'ASYMMETRY_STRATEGIST',
            titlePt: 'Estrategista de Assimetria',
            titleEn: 'Asymmetry Strategist',
            subtitlePt: 'Ganhos grandes, perdas curtas',
            subtitleEn: 'Large winners, contained losses',
            insightPt: 'Deixaste as melhores ideias correr e cortaste o risco cedo.',
            insightEn: 'You let your strongest ideas run and kept downside contained.',
        };
    }

    if (bestAssetTradeSharePct >= 55 && totalTrades >= 10) {
        return {
            code: 'SINGLE_ASSET_SPECIALIST',
            titlePt: 'Especialista de Mercado',
            titleEn: 'Market Specialist',
            subtitlePt: 'Foco profundo no teu mercado principal',
            subtitleEn: 'Deep focus on your primary market',
            insightPt: 'Conhecer um mercado a fundo reduz ruído e acelera resultados.',
            insightEn: 'Knowing one market deeply removes noise and compounds focus.',
        };
    }

    if (slCompliancePct >= 80 && totalTrades >= 5) {
        return {
            code: 'DISCIPLINED_OPERATOR',
            titlePt: 'Operador Disciplinado',
            titleEn: 'Disciplined Operator',
            subtitlePt: 'Proteção de capital em primeiro lugar',
            subtitleEn: 'Capital protection comes first',
            insightPt: 'Usar Stop Loss como padrão é o que sustenta a consistência.',
            insightEn: 'Treating Stop Loss as standard is what sustains longevity.',
        };
    }

    if (totalTrades >= 200) {
        return {
            code: 'HIGH_TEMPO_DESK',
            titlePt: 'Operador de Alta Cadência',
            titleEn: 'High-Cadence Operator',
            subtitlePt: 'Presença constante ao longo do ano',
            subtitleEn: 'Consistent presence all year long',
            insightPt: 'Com grande volume, cada pequeno ajuste multiplica o impacto.',
            insightEn: 'At high sample size, every small refinement compounds fast.',
        };
    }

    return {
        code: 'CONSISTENT_OPERATOR',
        titlePt: 'Operador Consistente',
        titleEn: 'Consistent Operator',
        subtitlePt: 'Evolução apoiada em revisão contínua',
        subtitleEn: 'Growth anchored in steady review',
        insightPt: 'Cada operação registada reforça decisões mais firmes no próximo ciclo.',
        insightEn: 'Every logged trade strengthens sharper decisions ahead.',
    };
}

@Injectable()
export class TradingWrappedService {
    constructor(
        @InjectRepository(TradeEntity)
        private readonly tradeRepo: Repository<TradeEntity>,
        @InjectRepository(AccountEntity)
        private readonly accountRepo: Repository<AccountEntity>,
        @InjectRepository(UserEntity)
        private readonly userRepo: Repository<UserEntity>,
        @Optional()
        @InjectRepository(DailyNoteEntity)
        private readonly dailyNoteRepo?: Repository<DailyNoteEntity>,
        @Optional()
        @InjectRepository(TradeNoteEntity)
        private readonly tradeNoteRepo?: Repository<TradeNoteEntity>,
    ) {}

    private async resolveScopedAccounts(
        userId: string,
        accountId?: string,
    ): Promise<{
        accounts: AccountEntity[];
        accountIds: string[];
        primaryCurrency: string;
        normalizeMultiCurrency: boolean;
        scopeLabel: string;
    }> {
        if (accountId && !UUID_REGEX.test(accountId.trim())) {
            throw new BadRequestException('accountId inválido.');
        }

        const accounts = await this.accountRepo.find({
            where: accountId
                ? { id: accountId.trim(), userId, isArchived: false }
                : { userId, isArchived: false },
            order: { isPrimary: 'DESC', createdAt: 'ASC' },
        });

        if (accounts.length === 0) {
            return {
                accounts: [],
                accountIds: [],
                primaryCurrency: 'USD',
                normalizeMultiCurrency: false,
                scopeLabel: 'Todas as Contas',
            };
        }

        const distinctCurrencies = new Set(
            accounts.map((a) => String(a.currency || 'USD').trim().toUpperCase()),
        );
        const normalizeMultiCurrency = accounts.length > 1 && distinctCurrencies.size > 1;
        const primaryCurrency = normalizeMultiCurrency
            ? 'USD'
            : String(accounts[0].currency || 'USD').trim().toUpperCase();
        const scopeLabel =
            accounts.length === 1
                ? accounts[0].name || accounts[0].broker || 'Conta Principal'
                : `${accounts.length} contas consolidadas`;

        return {
            accounts,
            accountIds: accounts.map((a) => a.id),
            primaryCurrency,
            normalizeMultiCurrency,
            scopeLabel,
        };
    }

    private async getAvailableYears(accountIds: string[]): Promise<number[]> {
        if (!accountIds.length) return [];
        const rows: Array<{ y: number | string }> = await this.tradeRepo.query(
            `SELECT DISTINCT EXTRACT(YEAR FROM close_time)::int AS y
             FROM trades
             WHERE account_id = ANY($1)
               AND status = 'CLOSED'
               AND close_time IS NOT NULL
             ORDER BY y DESC`,
            [accountIds],
        );
        return rows
            .map((r) => Number(r.y))
            .filter((y) => Number.isInteger(y) && y >= 2000 && y <= 2100);
    }

    private computeNormalizedStartBalance(
        accounts: AccountEntity[],
        totalTradesPnl: number,
        normalizeMultiCurrency: boolean,
    ): number {
        if (accounts.length === 0) return 0;
        if (accounts.length === 1) {
            const acc = accounts[0];
            const init = Number(acc.initialBalance) || 0;
            if (init > 0) return round2(init);
            const bal = Number(acc.balance) || 0;
            return bal > 0 ? round2(Math.max(0, bal - totalTradesPnl)) : 0;
        }
        const sum = accounts.reduce((acc, a) => {
            const fx = normalizeMultiCurrency ? getUsdConversionFactor(a.currency) : 1;
            const init = Number(a.initialBalance) || 0;
            const base = init > 0 ? init : Math.max(0, Number(a.balance) || 0);
            return acc + base * fx;
        }, 0);
        return round2(sum);
    }

    async getWrappedStatus(
        userId: string,
        accountId?: string,
        now: Date = new Date(),
        tz?: string,
    ): Promise<TradingWrappedStatus> {
        const { isYearEndSeason, isPreliminary, targetSeasonYear } = resolveWrappedSeasonWindow(now);
        const effectiveTz = sanitizeTimeZone(tz);
        const { accounts, accountIds, primaryCurrency, normalizeMultiCurrency } =
            await this.resolveScopedAccounts(userId, accountId);

        if (accountIds.length === 0) {
            return {
                isYearEndSeason,
                isPreliminary,
                targetYear: targetSeasonYear,
                availableYears: [],
                totalTradesInTargetYear: 0,
                activeDaysInTargetYear: 0,
                isEligible: false,
                edition: 'EMPTY',
                netPnl: 0,
                returnPct: null,
                isPositiveYear: true,
                bestAssetSymbol: null,
                currency: primaryCurrency,
                autoSpotlight: false,
            };
        }

        const availableYears = await this.getAvailableYears(accountIds);
        const targetYear = targetSeasonYear;

        const startUtc = new Date(Date.UTC(targetYear - 1, 11, 31, 0, 0, 0, 0));
        const endUtc = new Date(Date.UTC(targetYear + 1, 0, 2, 0, 0, 0, 0));

        const accCurrencyById = new Map(accounts.map((a) => [a.id, a.currency || 'USD']));

        const trades = await this.tradeRepo
            .createQueryBuilder('t')
            .where('t.accountId IN (:...accountIds)', { accountIds })
            .andWhere('t.status = :status', { status: 'CLOSED' })
            .andWhere('t.closeTime >= :startUtc', { startUtc })
            .andWhere('t.closeTime < :endUtc', { endUtc })
            .getMany();

        let totalTradesInTargetYear = 0;
        let netPnl = 0;
        const assetTotals = new Map<string, number>();
        const activeDaysSet = new Set<string>();

        for (const t of trades) {
            if (!t.closeTime) continue;
            const cDate = new Date(t.closeTime);
            if (!Number.isFinite(cDate.getTime())) continue;
            const parts = extractLocalParts(cDate, effectiveTz);
            if (parts.year !== targetYear) continue;

            const rawPnl = (Number(t.profit) || 0) + (Number(t.commission) || 0) + (Number(t.swap) || 0);
            const fx = normalizeMultiCurrency
                ? getUsdConversionFactor(accCurrencyById.get(String(t.accountId || '')))
                : 1;
            const pnl = rawPnl * fx;

            totalTradesInTargetYear += 1;
            netPnl += pnl;
            activeDaysSet.add(parts.dayKey);

            const sym = String(t.symbol || '').trim().toUpperCase();
            if (sym) {
                assetTotals.set(sym, (assetTotals.get(sym) || 0) + pnl);
            }
        }

        const activeDaysInTargetYear = activeDaysSet.size;
        const roundedNet = round2(netPnl);
        const startBalance = this.computeNormalizedStartBalance(
            accounts,
            roundedNet,
            normalizeMultiCurrency,
        );
        const returnPct =
            startBalance > 0 && totalTradesInTargetYear > 0
                ? round2((roundedNet / startBalance) * 100)
                : null;

        let bestAssetSymbol: string | null = null;
        if (assetTotals.size > 0) {
            const top = Array.from(assetTotals.entries()).sort((a, b) => b[1] - a[1])[0];
            bestAssetSymbol = top?.[0] || null;
        }

        const edition = resolveEdition(totalTradesInTargetYear, activeDaysInTargetYear);
        const isEligible =
            (edition === 'COMPACT' || edition === 'FULL') && bestAssetSymbol !== null;

        return {
            isYearEndSeason,
            isPreliminary,
            targetYear,
            availableYears,
            totalTradesInTargetYear,
            activeDaysInTargetYear,
            isEligible,
            edition,
            netPnl: roundedNet,
            returnPct,
            isPositiveYear: roundedNet >= 0,
            bestAssetSymbol,
            currency: primaryCurrency,
            autoSpotlight: isYearEndSeason && isEligible,
        };
    }

    async getTradingWrapped(
        userId: string,
        opts?: { year?: number; accountId?: string; locale?: 'pt' | 'en'; tz?: string; now?: Date },
    ): Promise<TradingWrappedReport> {
        const now = opts?.now ?? new Date();
        const effectiveTz = sanitizeTimeZone(opts?.tz);
        const { isYearEndSeason, isPreliminary, targetSeasonYear } = resolveWrappedSeasonWindow(now);
        const { accounts, accountIds, primaryCurrency, normalizeMultiCurrency, scopeLabel } =
            await this.resolveScopedAccounts(userId, opts?.accountId);

        const user = await this.userRepo.findOne({
            where: { id: userId },
            select: ['id', 'name', 'username', 'createdAt'],
        });

        const cleanUsername = user?.username ? String(user.username).replace(/^@/, '').trim() : null;
        const displayName = user?.name?.trim() || cleanUsername || 'Trader';
        const firstName = displayName.split(/\s+/).filter(Boolean)[0] || 'Trader';
        const handle =
            cleanUsername ||
            displayName
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '')
                .slice(0, 18) ||
            'trader';
        const memberSinceYear = user?.createdAt
            ? new Date(user.createdAt).getUTCFullYear()
            : now.getUTCFullYear();

        const availableYears = await this.getAvailableYears(accountIds);

        let targetYear = targetSeasonYear;
        if (
            typeof opts?.year === 'number' &&
            Number.isInteger(opts.year) &&
            opts.year >= 2000 &&
            opts.year <= 2100
        ) {
            targetYear = opts.year;
        } else if (availableYears.includes(targetSeasonYear)) {
            targetYear = targetSeasonYear;
        } else if (availableYears.length > 0) {
            targetYear = availableYears[0];
        }

        const trader = {
            firstName,
            displayName,
            username: cleanUsername,
            handle,
            memberSinceYear,
        };

        const emptyMonthly: WrappedMonthlyPoint[] = MONTH_LABELS_PT.map((labelPt, idx) => ({
            monthIndex: idx,
            labelPt,
            labelEn: MONTH_LABELS_EN[idx],
            netPnl: 0,
            cumulativePnl: 0,
            trades: 0,
            wins: 0,
            winRate: 0,
        }));

        const emptySessions: WrappedSessionStat[] = (
            ['asia', 'london', 'overlap', 'ny'] as WrappedSessionBucket[]
        ).map((bucket) => ({
            bucket,
            labelPt: SESSION_META[bucket].labelPt,
            labelEn: SESSION_META[bucket].labelEn,
            netPnl: 0,
            trades: 0,
            wins: 0,
            winRate: 0,
        }));

        const emptyPsychology: WrappedPsychologyInsight = {
            journalEntriesCount: 0,
            bestMoodPt: null,
            bestMoodEn: null,
            bestMoodWinRate: null,
            bestMoodTrades: null,
        };

        const emptyReport = (): TradingWrappedReport => {
            const archetype = classifyArchetype({
                winRate: 0,
                payoffRatio: 0,
                profitFactor: 0,
                totalTrades: 0,
                slCompliancePct: 0,
                bestAssetTradeSharePct: 0,
                netPnl: 0,
            });
            return {
                year: targetYear,
                availableYears,
                edition: 'EMPTY',
                hasData: false,
                isYearEndSeason,
                isPreliminary,
                isPositiveYear: true,
                defaultPrivacyMode: false,
                timezone: effectiveTz,
                generatedAt: now.toISOString(),
                currency: primaryCurrency,
                scopeLabel,
                trader,
                overview: {
                    totalTrades: 0,
                    wins: 0,
                    losses: 0,
                    breakeven: 0,
                    activeTradingDays: 0,
                    uniqueSymbols: 0,
                    totalVolume: 0,
                    startBalance: 0,
                    netPnl: 0,
                    returnPct: null,
                    grossProfit: 0,
                    grossLoss: 0,
                    winRate: 0,
                    profitFactor: 0,
                    expectancy: 0,
                    avgWin: 0,
                    avgLoss: 0,
                    payoffRatio: 0,
                    avgRMultiple: null,
                    totalRMultiple: null,
                    avgHoldMinutes: null,
                },
                bestAsset: null,
                topAssets: [],
                bestTrade: null,
                monthlyCurve: emptyMonthly,
                bestMonth: null,
                bestWeekday: null,
                bestHour: null,
                bestSession: null,
                sessionBreakdown: emptySessions,
                bestPhase: null,
                psychology: emptyPsychology,
                yoyComparison: null,
                discipline: {
                    longestWinStreak: 0,
                    longestLossStreak: 0,
                    slCompliancePct: 0,
                    tpUsagePct: 0,
                    greenDays: 0,
                    redDays: 0,
                    greenDaysPct: 0,
                    bestDay: null,
                },
                archetype,
                narratives: {
                    coverPt: `${firstName}, o teu ${targetYear} no mercado.`,
                    coverEn: `${firstName}, your ${targetYear} in the markets.`,
                    rhythmPt: `Ainda não há operações fechadas em ${targetYear}.`,
                    rhythmEn: `No closed trades in ${targetYear} yet.`,
                    timingPt: 'Sem dados de horário ainda.',
                    timingEn: 'No timing data yet.',
                    assetHeadlinePt: 'Sem ativo em destaque.',
                    assetHeadlineEn: 'No standout market yet.',
                    assetSubPt: 'Sincroniza a tua conta para gerar o resumo.',
                    assetSubEn: 'Sync your account to build your review.',
                    bestTradeHeadlinePt: 'Sem operação vencedora registada.',
                    bestTradeHeadlineEn: 'No winning trade recorded yet.',
                    disciplinePt: archetype.insightPt,
                    disciplineEn: archetype.insightEn,
                    resultPt: 'Liga as tuas operações para desbloquear o resultado anual.',
                    resultEn: 'Connect your trades to unlock your annual curve.',
                },
                shareCaptions: {
                    publicPt: `Torex Wrapped ${targetYear} · @${handle}\n#TorexWrapped${targetYear}`,
                    publicEn: `Torex Wrapped ${targetYear} · @${handle}\n#TorexWrapped${targetYear}`,
                    privatePt: `Torex Wrapped ${targetYear} · @${handle}\n#TorexWrapped${targetYear}`,
                    privateEn: `Torex Wrapped ${targetYear} · @${handle}\n#TorexWrapped${targetYear}`,
                },
            };
        };

        if (accountIds.length === 0) {
            return emptyReport();
        }

        const accCurrencyById = new Map(accounts.map((a) => [a.id, a.currency || 'USD']));

        // ±1 day UTC buffer so timezone shifts around midnight Dec 31 / Jan 1 stay exact
        const startUtc = new Date(Date.UTC(targetYear - 1, 11, 31, 0, 0, 0, 0));
        const endUtc = new Date(Date.UTC(targetYear + 1, 0, 2, 0, 0, 0, 0));

        const rawTrades = await this.tradeRepo
            .createQueryBuilder('t')
            .where('t.accountId IN (:...accountIds)', { accountIds })
            .andWhere('t.status = :status', { status: 'CLOSED' })
            .andWhere('t.closeTime >= :startUtc', { startUtc })
            .andWhere('t.closeTime < :endUtc', { endUtc })
            .orderBy('t.closeTime', 'ASC')
            .getMany();

        const trades = rawTrades.filter((t) => {
            if (!t.closeTime) return false;
            const cDate = new Date(t.closeTime);
            if (!Number.isFinite(cDate.getTime())) return false;
            return extractLocalParts(cDate, effectiveTz).year === targetYear;
        });

        if (trades.length === 0) {
            return emptyReport();
        }

        // Load journal/psychology signals safely (only count real, non-empty records)
        let journalEntriesCount = 0;
        const dailyMoodByDate = new Map<string, string>();
        if (this.dailyNoteRepo) {
            try {
                const startDateStr = `${targetYear}-01-01`;
                const endDateStr = `${targetYear}-12-31`;
                const notes = await this.dailyNoteRepo
                    .createQueryBuilder('n')
                    .where('n.userId = :userId', { userId })
                    .andWhere('n.date >= :startDateStr', { startDateStr })
                    .andWhere('n.date <= :endDateStr', { endDateStr })
                    .getMany();
                for (const n of notes) {
                    const cleanContent = stripHtmlAndTrim(n.content);
                    const rawMood = n.mood || n.psychCheck?.moodState;
                    const cleanMood = rawMood ? String(rawMood).trim() : '';
                    const hasPsych = hasNonEmptyPsychCheck(n.psychCheck);
                    if (cleanContent.length >= 10 || cleanMood.length > 0 || hasPsych) {
                        journalEntriesCount += 1;
                    }
                    if (cleanMood && n.date) {
                        dailyMoodByDate.set(String(n.date).slice(0, 10), cleanMood);
                    }
                }
            } catch {
                // optional enrichment
            }
        }
        if (this.tradeNoteRepo) {
            try {
                const tradeNotes = await this.tradeNoteRepo
                    .createQueryBuilder('tn')
                    .where('tn.userId = :userId', { userId })
                    .andWhere('tn.createdAt >= :startUtc', {
                        startUtc: new Date(Date.UTC(targetYear, 0, 1)),
                    })
                    .andWhere('tn.createdAt < :endUtc', {
                        endUtc: new Date(Date.UTC(targetYear + 1, 0, 1)),
                    })
                    .getMany();
                for (const tn of tradeNotes) {
                    const cleanContent = stripHtmlAndTrim(tn.content);
                    const cleanMistakes = stripHtmlAndTrim(tn.mistakes);
                    const cleanLessons = stripHtmlAndTrim(tn.lessons);
                    const hasPsych = hasNonEmptyPsychCheck(tn.psychCheck);
                    if (
                        cleanContent.length >= 10 ||
                        cleanMistakes.length >= 5 ||
                        cleanLessons.length >= 5 ||
                        hasPsych
                    ) {
                        journalEntriesCount += 1;
                    }
                }
            } catch {
                // optional enrichment
            }
        }

        let wins = 0;
        let losses = 0;
        let breakeven = 0;
        let grossProfit = 0;
        let grossLoss = 0;
        let totalVolume = 0;
        let slCount = 0;
        let tpCount = 0;
        let rSum = 0;
        let rCount = 0;
        let holdMinutesSum = 0;
        let holdCount = 0;

        let currentWinStreak = 0;
        let longestWinStreak = 0;
        let currentLossStreak = 0;
        let longestLossStreak = 0;

        let h1Trades = 0;
        let h1Wins = 0;
        let h2Trades = 0;
        let h2Wins = 0;

        let bestTradeRaw: {
            trade: TradeEntity;
            pnl: number;
            holdMinutes: number | null;
            localParts: ReturnType<typeof extractLocalParts>;
        } | null = null;

        const assetMap = new Map<
            string,
            { symbol: string; netPnl: number; trades: number; wins: number; totalR: number }
        >();
        const monthMap = new Array(12).fill(null).map(() => ({ netPnl: 0, trades: 0, wins: 0 }));
        const weekdayMap = new Array(7).fill(null).map(() => ({ netPnl: 0, trades: 0, wins: 0 }));
        const hourMap = new Array(24).fill(null).map(() => ({ netPnl: 0, trades: 0 }));
        const sessionMap = new Map<
            WrappedSessionBucket,
            { netPnl: number; trades: number; wins: number }
        >([
            ['asia', { netPnl: 0, trades: 0, wins: 0 }],
            ['london', { netPnl: 0, trades: 0, wins: 0 }],
            ['overlap', { netPnl: 0, trades: 0, wins: 0 }],
            ['ny', { netPnl: 0, trades: 0, wins: 0 }],
        ]);
        const dailyMap = new Map<string, { netPnl: number; trades: number }>();
        const moodMap = new Map<string, { trades: number; wins: number; netPnl: number }>();

        for (const t of trades) {
            const rawPnl = (Number(t.profit) || 0) + (Number(t.commission) || 0) + (Number(t.swap) || 0);
            const fx = normalizeMultiCurrency
                ? getUsdConversionFactor(accCurrencyById.get(String(t.accountId || '')))
                : 1;
            const pnl = rawPnl * fx;
            const vol = Number(t.volume) || 0;
            totalVolume += vol;

            const isWin = pnl > 0.001;
            const isLoss = pnl < -0.001;

            if (isWin) {
                wins += 1;
                grossProfit += pnl;
                currentWinStreak += 1;
                currentLossStreak = 0;
                if (currentWinStreak > longestWinStreak) longestWinStreak = currentWinStreak;
            } else if (isLoss) {
                losses += 1;
                grossLoss += Math.abs(pnl);
                currentLossStreak += 1;
                currentWinStreak = 0;
                if (currentLossStreak > longestLossStreak) longestLossStreak = currentLossStreak;
            } else {
                breakeven += 1;
                currentWinStreak = 0;
                currentLossStreak = 0;
            }

            if (
                (t.initialSl !== null && t.initialSl !== undefined && Number(t.initialSl) > 0) ||
                (t.sl !== null && t.sl !== undefined && Number(t.sl) > 0)
            ) {
                slCount += 1;
            }
            if (
                (t.initialTp !== null && t.initialTp !== undefined && Number(t.initialTp) > 0) ||
                (t.tp !== null && t.tp !== undefined && Number(t.tp) > 0)
            ) {
                tpCount += 1;
            }

            const rVal =
                t.rMultiple !== null && t.rMultiple !== undefined && Number.isFinite(Number(t.rMultiple))
                    ? Number(t.rMultiple)
                    : null;
            if (rVal !== null) {
                rSum += rVal;
                rCount += 1;
            }

            const openDate = t.openTime ? new Date(t.openTime) : null;
            const closeDate = new Date(t.closeTime!);
            let holdMinutes: number | null = null;
            if (
                openDate &&
                Number.isFinite(openDate.getTime()) &&
                closeDate.getTime() >= openDate.getTime()
            ) {
                holdMinutes = (closeDate.getTime() - openDate.getTime()) / 60_000;
                holdMinutesSum += holdMinutes;
                holdCount += 1;
            }

            const closeParts = extractLocalParts(closeDate, effectiveTz);
            const openParts =
                openDate && Number.isFinite(openDate.getTime())
                    ? extractLocalParts(openDate, effectiveTz)
                    : closeParts;

            if (closeParts.monthIndex < 6) {
                h1Trades += 1;
                if (isWin) h1Wins += 1;
            } else {
                h2Trades += 1;
                if (isWin) h2Wins += 1;
            }

            if (isWin && (!bestTradeRaw || pnl > bestTradeRaw.pnl)) {
                bestTradeRaw = { trade: t, pnl, holdMinutes, localParts: closeParts };
            }

            const symbol = String(t.symbol || 'UNKNOWN').trim().toUpperCase();
            const existingAsset = assetMap.get(symbol) || {
                symbol,
                netPnl: 0,
                trades: 0,
                wins: 0,
                totalR: 0,
            };
            existingAsset.netPnl += pnl;
            existingAsset.trades += 1;
            if (isWin) existingAsset.wins += 1;
            if (rVal !== null) existingAsset.totalR += rVal;
            assetMap.set(symbol, existingAsset);

            monthMap[closeParts.monthIndex].netPnl += pnl;
            monthMap[closeParts.monthIndex].trades += 1;
            if (isWin) monthMap[closeParts.monthIndex].wins += 1;

            weekdayMap[closeParts.weekdayIndex].netPnl += pnl;
            weekdayMap[closeParts.weekdayIndex].trades += 1;
            if (isWin) weekdayMap[closeParts.weekdayIndex].wins += 1;

            hourMap[openParts.hour].netPnl += pnl;
            hourMap[openParts.hour].trades += 1;

            const dayEntry = dailyMap.get(closeParts.dayKey) || { netPnl: 0, trades: 0 };
            dayEntry.netPnl += pnl;
            dayEntry.trades += 1;
            dailyMap.set(closeParts.dayKey, dayEntry);

            const mood = (t.mood && String(t.mood).trim()) || dailyMoodByDate.get(closeParts.dayKey) || '';
            if (mood) {
                const mEntry = moodMap.get(mood) || { trades: 0, wins: 0, netPnl: 0 };
                mEntry.trades += 1;
                if (isWin) mEntry.wins += 1;
                mEntry.netPnl += pnl;
                moodMap.set(mood, mEntry);
            }

            const sessBucket = resolveSessionBucket(t.session, openDate, closeDate);
            const sessEntry = sessionMap.get(sessBucket)!;
            sessEntry.netPnl += pnl;
            sessEntry.trades += 1;
            if (isWin) sessEntry.wins += 1;
        }

        const totalTrades = trades.length;
        const activeTradingDays = dailyMap.size;
        const edition = resolveEdition(totalTrades, activeTradingDays);
        const netPnl = round2(grossProfit - grossLoss);
        const isPositiveYear = netPnl >= 0;
        const startBalance = this.computeNormalizedStartBalance(
            accounts,
            netPnl,
            normalizeMultiCurrency,
        );
        const returnPct = startBalance > 0 ? round2((netPnl / startBalance) * 100) : null;
        const winRate = round2((wins / totalTrades) * 100);
        const profitFactor =
            grossLoss > 0 ? round2(grossProfit / grossLoss) : grossProfit > 0 ? 99.99 : 0;
        const avgWin = wins > 0 ? round2(grossProfit / wins) : 0;
        const avgLoss = losses > 0 ? round2(grossLoss / losses) : 0;
        const payoffRatio = avgLoss > 0 ? round2(avgWin / avgLoss) : avgWin > 0 ? 99.99 : 0;
        const expectancy = round2(netPnl / totalTrades);
        const avgRMultiple = rCount > 0 ? round2(rSum / rCount) : null;
        const totalRMultiple = rCount > 0 ? round2(rSum) : null;
        const avgHoldMinutes = holdCount > 0 ? Math.round(holdMinutesSum / holdCount) : null;

        const positiveProfitTotal = Array.from(assetMap.values())
            .filter((a) => a.netPnl > 0)
            .reduce((sum, a) => sum + a.netPnl, 0);

        const sortedAssets: WrappedAssetStat[] = Array.from(assetMap.values())
            .sort((a, b) => b.netPnl - a.netPnl)
            .map((a) => ({
                symbol: a.symbol,
                netPnl: round2(a.netPnl),
                trades: a.trades,
                wins: a.wins,
                winRate: a.trades > 0 ? round2((a.wins / a.trades) * 100) : 0,
                totalR: round2(a.totalR),
                shareOfProfitPct:
                    a.netPnl > 0 && positiveProfitTotal > 0
                        ? round2((a.netPnl / positiveProfitTotal) * 100)
                        : 0,
            }));

        const bestAsset = sortedAssets[0] || null;
        const topAssets = sortedAssets.slice(0, 3);

        const bestTrade: WrappedBestTrade | null = bestTradeRaw
            ? {
                  id: String(bestTradeRaw.trade.id),
                  symbol: String(bestTradeRaw.trade.symbol || 'UNKNOWN').trim().toUpperCase(),
                  side: normalizeTradeSide(bestTradeRaw.trade.type),
                  netPnl: round2(bestTradeRaw.pnl),
                  rMultiple:
                      bestTradeRaw.trade.rMultiple !== null &&
                      bestTradeRaw.trade.rMultiple !== undefined &&
                      Number.isFinite(Number(bestTradeRaw.trade.rMultiple))
                          ? round2(Number(bestTradeRaw.trade.rMultiple))
                          : null,
                  openPrice:
                      bestTradeRaw.trade.openPrice !== null &&
                      bestTradeRaw.trade.openPrice !== undefined
                          ? Number(bestTradeRaw.trade.openPrice)
                          : null,
                  closePrice:
                      bestTradeRaw.trade.closePrice !== null &&
                      bestTradeRaw.trade.closePrice !== undefined
                          ? Number(bestTradeRaw.trade.closePrice)
                          : null,
                  volume: round2(Number(bestTradeRaw.trade.volume) || 0),
                  openTime: bestTradeRaw.trade.openTime
                      ? new Date(bestTradeRaw.trade.openTime).toISOString()
                      : null,
                  closeTime: bestTradeRaw.trade.closeTime
                      ? new Date(bestTradeRaw.trade.closeTime).toISOString()
                      : null,
                  localDateLabelPt: `${bestTradeRaw.localParts.day} de ${MONTH_FULL_PT[bestTradeRaw.localParts.monthIndex]}`,
                  localDateLabelEn: `${MONTH_FULL_EN[bestTradeRaw.localParts.monthIndex]} ${bestTradeRaw.localParts.day}`,
                  holdMinutes:
                      bestTradeRaw.holdMinutes !== null ? Math.round(bestTradeRaw.holdMinutes) : null,
              }
            : null;

        let runningCum = 0;
        const monthlyCurve: WrappedMonthlyPoint[] = monthMap.map((m, idx) => {
            runningCum += m.netPnl;
            return {
                monthIndex: idx,
                labelPt: MONTH_LABELS_PT[idx],
                labelEn: MONTH_LABELS_EN[idx],
                netPnl: round2(m.netPnl),
                cumulativePnl: round2(runningCum),
                trades: m.trades,
                wins: m.wins,
                winRate: m.trades > 0 ? round2((m.wins / m.trades) * 100) : 0,
            };
        });

        const activeMonths = monthlyCurve.filter((m) => m.trades > 0);
        const bestMonth =
            activeMonths.length > 0
                ? activeMonths.reduce((best, cur) => (cur.netPnl > best.netPnl ? cur : best))
                : null;

        const weekdays: WrappedWeekdayStat[] = weekdayMap
            .map((w, idx) => ({
                weekdayIndex: idx,
                labelPt: WEEKDAY_LABELS_PT[idx],
                labelEn: WEEKDAY_LABELS_EN[idx],
                netPnl: round2(w.netPnl),
                trades: w.trades,
                winRate: w.trades > 0 ? round2((w.wins / w.trades) * 100) : 0,
            }))
            .filter((w) => w.trades > 0);

        const bestWeekday =
            weekdays.length > 0
                ? weekdays.reduce((best, cur) => (cur.netPnl > best.netPnl ? cur : best))
                : null;

        const activeHours: WrappedHourStat[] = hourMap
            .map((h, hour) => ({
                hour,
                label: `${String(hour).padStart(2, '0')}h`,
                netPnl: round2(h.netPnl),
                trades: h.trades,
            }))
            .filter((h) => h.trades > 0);
        const bestHour =
            activeHours.length > 0
                ? activeHours.reduce((best, cur) => (cur.netPnl > best.netPnl ? cur : best))
                : null;

        const sessionBreakdown: WrappedSessionStat[] = (
            ['asia', 'london', 'overlap', 'ny'] as WrappedSessionBucket[]
        ).map((bucket) => {
            const s = sessionMap.get(bucket)!;
            return {
                bucket,
                labelPt: SESSION_META[bucket].labelPt,
                labelEn: SESSION_META[bucket].labelEn,
                netPnl: round2(s.netPnl),
                trades: s.trades,
                wins: s.wins,
                winRate: s.trades > 0 ? round2((s.wins / s.trades) * 100) : 0,
            };
        });

        const activeSessions = sessionBreakdown.filter((s) => s.trades > 0);
        const bestSession =
            activeSessions.length > 0
                ? activeSessions.reduce((best, cur) => (cur.netPnl > best.netPnl ? cur : best))
                : null;

        let greenDays = 0;
        let redDays = 0;
        let bestDay: { date: string; netPnl: number; trades: number } | null = null;
        for (const [date, d] of dailyMap.entries()) {
            if (d.netPnl > 0.001) greenDays += 1;
            else if (d.netPnl < -0.001) redDays += 1;
            if (!bestDay || d.netPnl > bestDay.netPnl) {
                bestDay = { date, netPnl: round2(d.netPnl), trades: d.trades };
            }
        }
        const greenDaysPct =
            activeTradingDays > 0 ? round2((greenDays / activeTradingDays) * 100) : 0;

        const slCompliancePct = round2((slCount / totalTrades) * 100);
        const tpUsagePct = round2((tpCount / totalTrades) * 100);
        const bestAssetTradeSharePct = bestAsset
            ? round2((bestAsset.trades / totalTrades) * 100)
            : 0;

        // Best Phase (powers dignified negative-year result card)
        let bestPhase: WrappedBestPhase | null = null;
        if (bestMonth && bestMonth.netPnl > 0) {
            const monthReturnPct =
                startBalance > 0 ? round2((bestMonth.netPnl / startBalance) * 100) : null;
            bestPhase = {
                kind: 'MONTH',
                labelPt: MONTH_FULL_PT[bestMonth.monthIndex].replace(/^\w/, (c) => c.toUpperCase()),
                labelEn: MONTH_FULL_EN[bestMonth.monthIndex],
                detailPt: `Foi o teu mês mais forte, com ${bestMonth.winRate.toFixed(0)}% de acerto em ${bestMonth.trades} ${bestMonth.trades === 1 ? 'operação' : 'operações'}.`,
                detailEn: `Your strongest month, with a ${bestMonth.winRate.toFixed(0)}% win rate across ${bestMonth.trades} ${bestMonth.trades === 1 ? 'trade' : 'trades'}.`,
                metricValue:
                    monthReturnPct !== null
                        ? `+${monthReturnPct.toFixed(1)}%`
                        : formatMoneySimple(bestMonth.netPnl, primaryCurrency),
                netPnl: bestMonth.netPnl,
                trades: bestMonth.trades,
            };
        } else if (h1Trades >= 3 && h2Trades >= 3) {
            const h1Wr = round2((h1Wins / h1Trades) * 100);
            const h2Wr = round2((h2Wins / h2Trades) * 100);
            const deltaPts = round2(h2Wr - h1Wr);
            bestPhase = {
                kind: 'IMPROVEMENT',
                labelPt: deltaPts >= 0 ? 'Evolução no 2º Semestre' : 'Consistência de Prática',
                labelEn: deltaPts >= 0 ? 'Second-Half Progress' : 'Consistent Execution',
                detailPt:
                    deltaPts >= 0
                        ? `Subiste a taxa de acerto de ${h1Wr.toFixed(0)}% para ${h2Wr.toFixed(0)}% na segunda metade do ano.`
                        : `Registaste ${totalTrades} operações em ${activeTradingDays} dias para refinar o próximo ano.`,
                detailEn:
                    deltaPts >= 0
                        ? `You lifted your win rate from ${h1Wr.toFixed(0)}% to ${h2Wr.toFixed(0)}% in the second half.`
                        : `You logged ${totalTrades} trades across ${activeTradingDays} days to sharpen next year.`,
                metricValue: deltaPts >= 0 ? `+${deltaPts.toFixed(0)} pts` : `${activeTradingDays} dias`,
                netPnl: null,
                trades: totalTrades,
            };
        }

        // Best mood from psychology correlation (strict trustworthiness gate)
        let bestMoodPt: string | null = null;
        let bestMoodEn: string | null = null;
        let bestMoodWinRate: number | null = null;
        let bestMoodTrades: number | null = null;
        if (journalEntriesCount >= 5) {
            const moodCandidates = Array.from(moodMap.entries()).filter(
                ([, v]) =>
                    v.trades >= 5 &&
                    v.netPnl > 0 &&
                    round2((v.wins / v.trades) * 100) >= 50,
            );
            if (moodCandidates.length > 0) {
                moodCandidates.sort((a, b) => b[1].netPnl - a[1].netPnl);
                const [topMood, topStats] = moodCandidates[0];
                bestMoodPt = topMood;
                bestMoodEn = MOOD_TRANSLATION_EN[topMood] || topMood;
                bestMoodWinRate = round2((topStats.wins / topStats.trades) * 100);
                bestMoodTrades = topStats.trades;
            }
        }

        const psychology: WrappedPsychologyInsight = {
            journalEntriesCount,
            bestMoodPt,
            bestMoodEn,
            bestMoodWinRate,
            bestMoodTrades,
        };

        // Year-over-Year comparison (previous year)
        let yoyComparison: WrappedYoyComparison | null = null;
        const prevYear = targetYear - 1;
        if (availableYears.includes(prevYear)) {
            const pStart = new Date(Date.UTC(prevYear - 1, 11, 31, 0, 0, 0, 0));
            const pEnd = new Date(Date.UTC(prevYear + 1, 0, 2, 0, 0, 0, 0));
            const prevRaw = await this.tradeRepo
                .createQueryBuilder('t')
                .where('t.accountId IN (:...accountIds)', { accountIds })
                .andWhere('t.status = :status', { status: 'CLOSED' })
                .andWhere('t.closeTime >= :pStart', { pStart })
                .andWhere('t.closeTime < :pEnd', { pEnd })
                .getMany();
            const prevTrades = prevRaw.filter((t) => {
                if (!t.closeTime) return false;
                return extractLocalParts(new Date(t.closeTime), effectiveTz).year === prevYear;
            });
            if (prevTrades.length >= 5) {
                let prevWins = 0;
                for (const pt of prevTrades) {
                    const pPnl =
                        (Number(pt.profit) || 0) + (Number(pt.commission) || 0) + (Number(pt.swap) || 0);
                    if (pPnl > 0.001) prevWins += 1;
                }
                const prevWr = round2((prevWins / prevTrades.length) * 100);
                yoyComparison = {
                    previousYear: prevYear,
                    winRateDeltaPts: round2(winRate - prevWr),
                    tradesDelta: totalTrades - prevTrades.length,
                };
            }
        }

        const archetype = classifyArchetype({
            winRate,
            payoffRatio,
            profitFactor,
            totalTrades,
            slCompliancePct,
            bestAssetTradeSharePct,
            netPnl,
        });

        const assetHead = bestAsset
            ? buildAssetHeadline(bestAsset.symbol)
            : { pt: 'Os teus mercados.', en: 'Your markets.' };

        const bestTradeSidePt =
            bestTrade?.side === 'SELL' ? 'vendeste' : bestTrade?.side === 'BUY' ? 'compraste' : 'operaste';
        const bestTradeSideEn =
            bestTrade?.side === 'SELL' ? 'sold' : bestTrade?.side === 'BUY' ? 'bought' : 'executed';

        const pfDisplay = profitFactor >= 99.99 && grossLoss === 0 ? '∞' : profitFactor.toFixed(2);
        const formattedNet = formatMoneySimple(netPnl, primaryCurrency);
        const bestAssetLabel = bestAsset?.symbol || '—';

        const narratives = {
            coverPt: isPreliminary
                ? `${firstName}, o teu ${targetYear} até agora.`
                : `${firstName}, o teu ${targetYear} no mercado.`,
            coverEn: isPreliminary
                ? `${firstName}, your ${targetYear} so far.`
                : `${firstName}, your ${targetYear} in the markets.`,
            rhythmPt: `Em ${activeTradingDays} ${activeTradingDays === 1 ? 'dia de mercado' : 'dias de mercado'}.`,
            rhythmEn: `Across ${activeTradingDays} ${activeTradingDays === 1 ? 'market day' : 'market days'}.`,
            timingPt: 'Foi quando o mercado mais jogou a teu favor.',
            timingEn: 'That was when the market worked most in your favor.',
            assetHeadlinePt: assetHead.pt,
            assetHeadlineEn: assetHead.en,
            assetSubPt: bestAsset
                ? `${bestAsset.trades} ${bestAsset.trades === 1 ? 'operação' : 'operações'} · ${bestAsset.winRate.toFixed(0)}% de acerto`
                : '',
            assetSubEn: bestAsset
                ? `${bestAsset.trades} ${bestAsset.trades === 1 ? 'trade' : 'trades'} · ${bestAsset.winRate.toFixed(0)}% win rate`
                : '',
            bestTradeHeadlinePt: bestTrade
                ? `${bestTrade.localDateLabelPt}. ${bestTradeSidePt.charAt(0).toUpperCase() + bestTradeSidePt.slice(1)} no momento certo.`
                : 'O teu melhor momento do ano.',
            bestTradeHeadlineEn: bestTrade
                ? `${bestTrade.localDateLabelEn}. You ${bestTradeSideEn} at the right moment.`
                : 'Your standout moment of the year.',
            disciplinePt:
                slCompliancePct >= 50
                    ? `Em ${Math.round(slCompliancePct)} de cada 100 operações, protegeste o capital.`
                    : `Registaste ${longestWinStreak} ${longestWinStreak === 1 ? 'vitória seguida' : 'vitórias seguidas'} no teu melhor momento.`,
            disciplineEn:
                slCompliancePct >= 50
                    ? `In ${Math.round(slCompliancePct)} of every 100 trades, you protected your capital.`
                    : `You strung together ${longestWinStreak} consecutive wins at your peak.`,
            resultPt: isPositiveYear
                ? `Fechaste o ano com Fator de Lucro ${pfDisplay} e ${winRate.toFixed(0)}% de acerto.`
                : `${targetYear} foi um ano de construção. Cada dado fortalece o próximo ciclo.`,
            resultEn: isPositiveYear
                ? `You closed the year with a ${pfDisplay} Profit Factor and ${winRate.toFixed(0)}% win rate.`
                : `${targetYear} was a year of building. Every lesson sharpens the next cycle.`,
        };

        const rCaptionPart =
            totalRMultiple !== null ? ` (${totalRMultiple >= 0 ? '+' : ''}${totalRMultiple.toFixed(1)}R)` : '';
        const assetSentencePt = bestAsset ? `${assetHead.pt} ` : '';
        const assetSentenceEn = bestAsset ? `${assetHead.en} ` : '';
        const publicResultPt = isPositiveYear
            ? returnPct !== null
                ? `+${returnPct.toFixed(1)}%`
                : formattedNet
            : bestPhase
            ? `melhor fase: ${bestPhase.labelPt}`
            : `${winRate.toFixed(0)}% de acerto`;
        const publicResultEn = isPositiveYear
            ? returnPct !== null
                ? `+${returnPct.toFixed(1)}%`
                : formattedNet
            : bestPhase
            ? `best phase: ${bestPhase.labelEn}`
            : `${winRate.toFixed(0)}% win rate`;

        const shareCaptions = {
            publicPt: `Fechei ${targetYear} com ${publicResultPt}${isPositiveYear ? rCaptionPart : ''} e ${winRate.toFixed(0)}% de acerto. ${assetSentencePt}Perfil: ${archetype.titlePt}.\n#TorexWrapped${targetYear}`,
            publicEn: `Closed ${targetYear} at ${publicResultEn}${isPositiveYear ? rCaptionPart : ''} with a ${winRate.toFixed(0)}% win rate. ${assetSentenceEn}Profile: ${archetype.titleEn}.\n#TorexWrapped${targetYear}`,
            privatePt: isPositiveYear
                ? `Fechei ${targetYear} com Fator de Lucro ${pfDisplay} e ${winRate.toFixed(0)}% de acerto${rCaptionPart}. ${assetSentencePt}Perfil: ${archetype.titlePt}.\n#TorexWrapped${targetYear}`
                : `${targetYear} foi um ano de construção no mercado. ${assetSentencePt}Perfil: ${archetype.titlePt}.\n#TorexWrapped${targetYear}`,
            privateEn: isPositiveYear
                ? `Closed ${targetYear} with a ${pfDisplay} Profit Factor and ${winRate.toFixed(0)}% win rate${rCaptionPart}. ${assetSentenceEn}Profile: ${archetype.titleEn}.\n#TorexWrapped${targetYear}`
                : `${targetYear} was a year of building in the markets. ${assetSentenceEn}Profile: ${archetype.titleEn}.\n#TorexWrapped${targetYear}`,
        };

        return {
            year: targetYear,
            availableYears,
            edition,
            hasData: true,
            isYearEndSeason,
            isPreliminary,
            isPositiveYear,
            defaultPrivacyMode: !isPositiveYear,
            timezone: effectiveTz,
            generatedAt: now.toISOString(),
            currency: primaryCurrency,
            scopeLabel,
            trader,
            overview: {
                totalTrades,
                wins,
                losses,
                breakeven,
                activeTradingDays,
                uniqueSymbols: assetMap.size,
                totalVolume: round2(totalVolume),
                startBalance,
                netPnl,
                returnPct,
                grossProfit: round2(grossProfit),
                grossLoss: round2(grossLoss),
                winRate,
                profitFactor,
                expectancy,
                avgWin,
                avgLoss,
                payoffRatio,
                avgRMultiple,
                totalRMultiple,
                avgHoldMinutes,
            },
            bestAsset,
            topAssets,
            bestTrade,
            monthlyCurve,
            bestMonth,
            bestWeekday,
            bestHour,
            bestSession,
            sessionBreakdown,
            bestPhase,
            psychology,
            yoyComparison,
            discipline: {
                longestWinStreak,
                longestLossStreak,
                slCompliancePct,
                tpUsagePct,
                greenDays,
                redDays,
                greenDaysPct,
                bestDay,
            },
            archetype,
            narratives,
            shareCaptions,
        };
    }
}
