import React, { forwardRef } from 'react';
import {
    TradingWrappedReport,
    WrappedAspect,
    WrappedCardId,
    WrappedMonthlyPoint,
} from './types';
import { TorexWrappedBrandMark, TraderIdentitySeal } from './TorexWrappedBrandMark';

interface WrappedCardCanvasProps {
    report: TradingWrappedReport;
    cardId: WrappedCardId;
    aspect: WrappedAspect;
    privacyMode: boolean;
    locale: 'pt' | 'en';
    showSafeZones?: boolean;
}

function formatMoney(amount: number, currency: string): string {
    const code = (currency || 'USD').toUpperCase();
    const sym = code === 'USD' ? '$' : `${code} `;
    const sign = amount >= 0 ? '+' : '-';
    const abs = Math.abs(Number(amount || 0)).toLocaleString('en-US', {
        minimumFractionDigits: Math.abs(amount) >= 1000 ? 0 : 2,
        maximumFractionDigits: Math.abs(amount) >= 1000 ? 0 : 2,
    });
    return `${sign}${sym}${abs}`;
}

function formatPf(pf: number, grossLoss: number): string {
    if (grossLoss <= 0 && pf >= 99) return '∞';
    return pf.toFixed(2);
}

function formatHold(minutes: number | null | undefined, isEn: boolean): string {
    if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return '—';
    if (minutes < 60) return `${Math.max(1, Math.round(minutes))} min`;
    const hours = minutes / 60;
    if (hours < 24) return `${hours.toFixed(1)}h`;
    return isEn ? `${(hours / 24).toFixed(1)}d` : `${(hours / 24).toFixed(1)}d`;
}

const FullBleedEquityCurve: React.FC<{
    points: WrappedMonthlyPoint[];
    accent: string;
    height: number;
    peakLabel?: string;
}> = ({ points, accent, height, peakLabel }) => {
    const width = 360;
    const padX = 12;
    const padTop = 26;
    const padBottom = 10;
    const values = points.map((p) => p.cumulativePnl);
    const min = Math.min(0, ...values);
    const max = Math.max(0, ...values);
    const range = max - min || 1;

    const coords = points.map((p, idx) => {
        const x = padX + (idx / Math.max(1, points.length - 1)) * (width - padX * 2);
        const y = height - padBottom - ((p.cumulativePnl - min) / range) * (height - padTop - padBottom);
        return { x, y, p };
    });

    const peak = coords.reduce((best, cur) => (cur.p.cumulativePnl > best.p.cumulativePnl ? cur : best), coords[0]);
    const linePath = coords
        .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
        .join(' ');
    const zeroY = height - padBottom - ((0 - min) / range) * (height - padTop - padBottom);
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
        height - padBottom
    ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(height - padBottom).toFixed(1)} Z`;
    const gradId = `torex-full-eq-${accent.replace('#', '')}-${height}`;
    const anchor = peak.x > width * 0.72 ? 'end' : peak.x < width * 0.28 ? 'start' : 'middle';

    return (
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height, display: 'block', overflow: 'visible' }}>
            <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={accent} stopOpacity="0.32" />
                    <stop offset="100%" stopColor={accent} stopOpacity="0.0" />
                </linearGradient>
            </defs>
            <line
                x1={padX}
                y1={zeroY}
                x2={width - padX}
                y2={zeroY}
                stroke="rgba(148,163,184,0.22)"
                strokeDasharray="4 4"
                strokeWidth="1"
            />
            <path d={areaPath} fill={`url(#${gradId})`} />
            <path
                d={linePath}
                fill="none"
                stroke={accent}
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <circle cx={peak.x} cy={peak.y} r="7" fill={accent} fillOpacity="0.26" />
            <circle cx={peak.x} cy={peak.y} r="3.8" fill="#FFFFFF" stroke={accent} strokeWidth="2" />
            {peakLabel && (
                <text
                    x={peak.x}
                    y={Math.max(12, peak.y - 11)}
                    textAnchor={anchor}
                    fill="#F8FAFC"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="Inter, system-ui, sans-serif"
                >
                    {peakLabel}
                </text>
            )}
        </svg>
    );
};

export const WrappedCardCanvas = forwardRef<HTMLDivElement, WrappedCardCanvasProps>(
    ({ report, cardId, aspect, privacyMode, locale, showSafeZones = false }, ref) => {
        const isEn = locale === 'en';
        const isStory = aspect === 'story';
        const isReveal = cardId === 'archetype';
        const nextYear = report.year + 1;

        const width = isStory ? 360 : 400;
        const height = isStory ? 640 : 500;

        // Strict Instagram / WhatsApp Stories safe zones (scaled 1/3 from 1080×1920)
        // Top ~72px (~216px @1920), Bottom ~82px (~246px @1920)
        const padTop = isStory ? 72 : 24;
        const padBottom = isStory ? 82 : 22;
        const padX = isStory ? 26 : 28;

        const pfDisplay = formatPf(report.overview.profitFactor, report.overview.grossLoss);

        const accentByCard: Record<WrappedCardId, string> = {
            cover: '#5CE038',
            rhythm: '#5CE038',
            timing: '#A78BFA',
            asset: '#F5B82E',
            'best-trade': '#38BDF8',
            discipline: '#7AE84E',
            archetype: '#FFFFFF',
            result: report.isPositiveYear ? '#5CE038' : '#F5B82E',
            poster: report.isPositiveYear ? '#5CE038' : '#F5B82E',
            closing: '#5CE038',
        };
        const accent = accentByCard[cardId];

        // Deep forest-obsidian harmonized with the official Torex green bull logo (anti-banding)
        const cardBackground = isReveal
            ? 'linear-gradient(155deg, #2D8A18 0%, #154E11 52%, #061F07 100%)'
            : cardId === 'asset'
            ? 'linear-gradient(180deg, #120E06 0%, #060906 100%)'
            : cardId === 'timing'
            ? 'linear-gradient(180deg, #0C0A15 0%, #050806 100%)'
            : cardId === 'best-trade'
            ? 'linear-gradient(180deg, #061016 0%, #050906 100%)'
            : cardId === 'closing'
            ? 'linear-gradient(165deg, #0A1E0C 0%, #050A06 64%, #120F06 100%)'
            : 'linear-gradient(180deg, #071309 0%, #050A06 100%)';

        const privateHeroValue =
            report.overview.returnPct !== null
                ? `${report.overview.returnPct >= 0 ? '+' : ''}${report.overview.returnPct.toFixed(1)}%`
                : report.overview.totalRMultiple !== null
                ? `${report.overview.totalRMultiple >= 0 ? '+' : ''}${report.overview.totalRMultiple.toFixed(1)}R`
                : `PF ${pfDisplay}`;

        const publicHeroValue = report.isPositiveYear
            ? formatMoney(report.overview.netPnl, report.currency)
            : privateHeroValue;

        const heroReturn = privacyMode ? privateHeroValue : publicHeroValue;

        const peakMonth = report.monthlyCurve.reduce(
            (best, cur) => (cur.cumulativePnl > best.cumulativePnl ? cur : best),
            report.monthlyCurve[0],
        );
        const peakLabel =
            peakMonth && peakMonth.trades > 0
                ? isEn
                    ? `Peak · ${peakMonth.labelEn}`
                    : `Pico · ${peakMonth.labelPt}`
                : undefined;

        const renderBody = () => {
            // LAYOUT 1: STATEMENT (Cover)
            if (cardId === 'cover') {
                return (
                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            textAlign: 'center',
                            gap: isStory ? 20 : 14,
                        }}
                    >
                        <div
                            style={{
                                width: isStory ? 100 : 84,
                                height: isStory ? 100 : 84,
                                borderRadius: 26,
                                overflow: 'hidden',
                                border: '1.5px solid rgba(122,232,78,0.45)',
                                boxShadow: '0 14px 36px rgba(92,224,56,0.26)',
                                background: '#060E07',
                            }}
                        >
                            <img
                                src="/wrapped/bull-hero.png"
                                alt="Torex Bull"
                                style={{
                                    width: '100%',
                                    height: '100%',
                                    objectFit: 'cover',
                                    display: 'block',
                                }}
                            />
                        </div>

                        <div
                            style={{
                                fontSize: isStory ? 68 : 58,
                                fontWeight: 900,
                                letterSpacing: '-0.05em',
                                lineHeight: 0.92,
                                color: '#FFFFFF',
                                fontVariantNumeric: 'tabular-nums',
                            }}
                        >
                            {report.year}
                        </div>

                        <p
                            style={{
                                margin: 0,
                                fontSize: isStory ? 19 : 17,
                                fontWeight: 700,
                                lineHeight: 1.3,
                                letterSpacing: '-0.02em',
                                color: '#E2E8F0',
                                maxWidth: 260,
                            }}
                        >
                            {isEn ? report.narratives.coverEn : report.narratives.coverPt}
                        </p>

                        <span
                            style={{
                                fontSize: 11.5,
                                fontWeight: 500,
                                color: '#7AE84E',
                                letterSpacing: '0.02em',
                            }}
                        >
                            {report.isPreliminary
                                ? isEn
                                    ? 'Preliminary year-end edition'
                                    : 'Edição preliminar de fim de ano'
                                : isEn
                                ? 'Your full year, distilled.'
                                : 'Todo o teu ano em perspectiva.'}
                        </span>
                    </div>
                );
            }

            // LAYOUT 2: HERO NUMBER (Rhythm)
            if (cardId === 'rhythm') {
                const total = Math.max(1, report.overview.totalTrades);
                const winPct = Math.round((report.overview.wins / total) * 100);
                const lossPct = Math.max(0, 100 - winPct);
                return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: isStory ? 22 : 16 }}>
                        <div>
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'flex-start',
                                    gap: 12,
                                }}
                            >
                                <div
                                    style={{
                                        fontSize: isStory ? 84 : 72,
                                        fontWeight: 900,
                                        letterSpacing: '-0.055em',
                                        lineHeight: 0.9,
                                        color: '#FFFFFF',
                                        fontVariantNumeric: 'tabular-nums',
                                    }}
                                >
                                    {report.overview.totalTrades}
                                </div>
                                <div
                                    style={{
                                        width: isStory ? 96 : 82,
                                        height: isStory ? 96 : 82,
                                        borderRadius: 20,
                                        overflow: 'hidden',
                                        border: '1px solid rgba(92,224,56,0.28)',
                                        boxShadow: '0 10px 26px rgba(0,0,0,0.45)',
                                        background: '#060D07',
                                        flexShrink: 0,
                                    }}
                                >
                                    <img
                                        src="/wrapped/bull-charging.png"
                                        alt="Torex Bull"
                                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                    />
                                </div>
                            </div>
                            <p
                                style={{
                                    margin: '12px 0 0',
                                    fontSize: isStory ? 19 : 17,
                                    fontWeight: 700,
                                    lineHeight: 1.28,
                                    letterSpacing: '-0.02em',
                                    color: '#E2E8F0',
                                }}
                            >
                                {isEn
                                    ? `You took ${report.overview.totalTrades} positions in ${report.year}.`
                                    : `Abriste ${report.overview.totalTrades} posições em ${report.year}.`}
                            </p>
                            <p style={{ margin: '6px 0 0', fontSize: 12.5, color: '#94A3B8' }}>
                                {isEn ? report.narratives.rhythmEn : report.narratives.rhythmPt}
                            </p>
                        </div>

                        {/* Sleek open win/loss ratio line */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    fontSize: 11,
                                    fontWeight: 700,
                                    fontVariantNumeric: 'tabular-nums',
                                }}
                            >
                                <span style={{ color: '#7AE84E' }}>
                                    {winPct}% {isEn ? 'wins' : 'vitórias'}
                                </span>
                                <span style={{ color: '#FB7185' }}>
                                    {lossPct}% {isEn ? 'losses' : 'perdas'}
                                </span>
                            </div>
                            <div
                                style={{
                                    display: 'flex',
                                    height: 6,
                                    borderRadius: 99,
                                    overflow: 'hidden',
                                    background: 'rgba(255,255,255,0.08)',
                                    gap: 2,
                                }}
                            >
                                <div style={{ width: `${winPct}%`, background: '#5CE038' }} />
                                <div style={{ width: `${lossPct}%`, background: '#F43F5E' }} />
                            </div>
                        </div>

                        {/* Open typographic 3-col strip (no boxes, no Tempo Médio) */}
                        <div
                            style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 1fr 1fr',
                                paddingTop: 14,
                                borderTop: '1px solid rgba(255,255,255,0.1)',
                                gap: 10,
                            }}
                        >
                            <div>
                                <div style={{ fontSize: 22, fontWeight: 800, color: '#FFFFFF', fontVariantNumeric: 'tabular-nums' }}>
                                    {report.overview.activeTradingDays}
                                </div>
                                <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>
                                    {isEn ? 'Days' : 'Dias ativos'}
                                </div>
                            </div>
                            <div style={{ borderLeft: '1px solid rgba(255,255,255,0.1)', paddingLeft: 12 }}>
                                <div style={{ fontSize: 22, fontWeight: 800, color: '#FFFFFF', fontVariantNumeric: 'tabular-nums' }}>
                                    {report.overview.uniqueSymbols}
                                </div>
                                <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>
                                    {isEn ? 'Markets' : 'Mercados'}
                                </div>
                            </div>
                            <div style={{ borderLeft: '1px solid rgba(255,255,255,0.1)', paddingLeft: 12 }}>
                                <div style={{ fontSize: 22, fontWeight: 800, color: '#7AE84E', fontVariantNumeric: 'tabular-nums' }}>
                                    {report.overview.winRate.toFixed(0)}%
                                </div>
                                <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>
                                    {isEn ? 'Win rate' : 'Acerto'}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            }

            // LAYOUT 2B: TIMING (Temporal Hero)
            if (cardId === 'timing') {
                const dayName = report.bestWeekday
                    ? isEn
                        ? report.bestWeekday.labelEn
                        : report.bestWeekday.labelPt
                    : '—';
                const hourLabel = report.bestHour?.label || '';
                const sessLabel = report.bestSession
                    ? isEn
                        ? report.bestSession.labelEn
                        : report.bestSession.labelPt
                    : '—';
                const monthLabel = report.bestMonth
                    ? isEn
                        ? report.bestMonth.labelEn
                        : report.bestMonth.labelPt
                    : '—';
                return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: isStory ? 24 : 18 }}>
                        <div
                            style={{
                                fontSize: 11,
                                fontWeight: 700,
                                letterSpacing: '0.14em',
                                color: '#A78BFA',
                                textTransform: 'uppercase',
                            }}
                        >
                            {isEn ? 'YOUR BEST WINDOW' : 'O TEU MELHOR MOMENTO'}
                        </div>

                        <div>
                            <div
                                style={{
                                    fontSize: isStory ? 38 : 34,
                                    fontWeight: 900,
                                    letterSpacing: '-0.035em',
                                    lineHeight: 1.06,
                                    color: '#FFFFFF',
                                }}
                            >
                                {dayName}
                                {hourLabel ? (
                                    <>
                                        <br />
                                        <span style={{ color: '#C4B5FD' }}>{hourLabel}.</span>
                                    </>
                                ) : null}
                            </div>
                            <p style={{ margin: '12px 0 0', fontSize: 14, color: '#CBD5E1', lineHeight: 1.45 }}>
                                {isEn ? report.narratives.timingEn : report.narratives.timingPt}
                            </p>
                        </div>

                        <div
                            style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 12,
                                paddingTop: 14,
                                borderTop: '1px solid rgba(255,255,255,0.1)',
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                <span style={{ fontSize: 12, color: '#94A3B8' }}>
                                    {isEn ? 'Strongest session' : 'Sessão mais forte'}
                                </span>
                                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#FFFFFF' }}>
                                    {sessLabel}
                                </span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                <span style={{ fontSize: 12, color: '#94A3B8' }}>
                                    {isEn ? 'Strongest month' : 'Mês mais forte'}
                                </span>
                                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#C4B5FD' }}>
                                    {monthLabel}
                                </span>
                            </div>
                        </div>
                    </div>
                );
            }

            // LAYOUT 3: PODIUM RANKING (Top Asset)
            if (cardId === 'asset') {
                const top = report.bestAsset;
                const maxTrades = Math.max(1, ...report.topAssets.map((a) => a.trades));
                return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: isStory ? 22 : 16 }}>
                        <div>
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: 12,
                                }}
                            >
                                <div
                                    style={{
                                        fontSize: isStory ? 44 : 38,
                                        fontWeight: 900,
                                        letterSpacing: '-0.04em',
                                        lineHeight: 0.98,
                                        color: '#F5B82E',
                                        minWidth: 0,
                                    }}
                                >
                                    {top?.symbol || '—'}
                                </div>
                                <div
                                    style={{
                                        width: isStory ? 76 : 66,
                                        height: isStory ? 76 : 66,
                                        borderRadius: 18,
                                        overflow: 'hidden',
                                        border: '1px solid rgba(245,184,46,0.42)',
                                        boxShadow: '0 10px 24px rgba(245,184,46,0.16)',
                                        background: '#0B0905',
                                        flexShrink: 0,
                                    }}
                                >
                                    <img
                                        src="/wrapped/bull-hunter.png"
                                        alt="Torex Bull"
                                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                    />
                                </div>
                            </div>
                            <p
                                style={{
                                    margin: '10px 0 0',
                                    fontSize: isStory ? 18 : 16,
                                    fontWeight: 700,
                                    color: '#FFFFFF',
                                    letterSpacing: '-0.02em',
                                }}
                            >
                                {isEn ? report.narratives.assetHeadlineEn : report.narratives.assetHeadlinePt}
                            </p>
                            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#94A3B8' }}>
                                {isEn ? report.narratives.assetSubEn : report.narratives.assetSubPt}
                            </p>
                        </div>

                        {/* Open Podium Bars (no outer boxes) */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 10 }}>
                            {report.topAssets.map((asset, idx) => {
                                const widthPct = Math.max(22, Math.round((asset.trades / maxTrades) * 100));
                                const barColor = idx === 0 ? '#F5B82E' : idx === 1 ? '#CBD5E1' : '#64748B';
                                return (
                                    <div key={asset.symbol} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                        <div
                                            style={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'baseline',
                                            }}
                                        >
                                            <span style={{ fontSize: 13.5, fontWeight: 800, color: idx === 0 ? '#F5B82E' : '#F8FAFC' }}>
                                                {idx + 1}. {asset.symbol}
                                            </span>
                                            <span style={{ fontSize: 11.5, color: '#CBD5E1', fontVariantNumeric: 'tabular-nums' }}>
                                                {asset.winRate.toFixed(0)}% {isEn ? 'win' : 'acerto'}
                                            </span>
                                        </div>
                                        <div
                                            style={{
                                                height: idx === 0 ? 8 : 5,
                                                borderRadius: 99,
                                                background: 'rgba(255,255,255,0.08)',
                                                overflow: 'hidden',
                                            }}
                                        >
                                            <div
                                                style={{
                                                    width: `${widthPct}%`,
                                                    height: '100%',
                                                    borderRadius: 99,
                                                    background: barColor,
                                                }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                );
            }

            // LAYOUT 2C: SINGLE HIGHLIGHT (Best Trade)
            if (cardId === 'best-trade') {
                const bt = report.bestTrade;
                const heroVal = bt
                    ? privacyMode
                        ? bt.rMultiple !== null
                            ? `${bt.rMultiple >= 0 ? '+' : ''}${bt.rMultiple.toFixed(1)}R`
                            : bt.symbol
                        : formatMoney(bt.netPnl, report.currency)
                    : '—';
                const holdText = bt?.holdMinutes ? formatHold(bt.holdMinutes, isEn) : null;
                return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: isStory ? 20 : 14 }}>
                        <div
                            style={{
                                fontSize: 11,
                                fontWeight: 700,
                                letterSpacing: '0.14em',
                                color: '#38BDF8',
                                textTransform: 'uppercase',
                            }}
                        >
                            {isEn ? 'STANDOUT TRADE' : 'O MELHOR TRADE'}
                        </div>

                        <p
                            style={{
                                margin: 0,
                                fontSize: isStory ? 21 : 19,
                                fontWeight: 700,
                                lineHeight: 1.25,
                                letterSpacing: '-0.02em',
                                color: '#F8FAFC',
                            }}
                        >
                            {isEn
                                ? report.narratives.bestTradeHeadlineEn
                                : report.narratives.bestTradeHeadlinePt}
                        </p>

                        <div
                            style={{
                                fontSize: isStory ? 54 : 46,
                                fontWeight: 900,
                                letterSpacing: '-0.04em',
                                lineHeight: 0.98,
                                color: '#38BDF8',
                                fontVariantNumeric: 'tabular-nums',
                                paddingTop: 4,
                            }}
                        >
                            {heroVal}
                        </div>

                        {bt && (
                            <div
                                style={{
                                    paddingTop: 14,
                                    borderTop: '1px solid rgba(255,255,255,0.1)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 10,
                                    fontSize: 12.5,
                                    color: '#CBD5E1',
                                    fontWeight: 600,
                                }}
                            >
                                <span>{bt.symbol}</span>
                                <span style={{ color: '#475569' }}>·</span>
                                <span>{bt.side === 'SELL' ? (isEn ? 'Sell' : 'Venda') : isEn ? 'Buy' : 'Compra'}</span>
                                {holdText && (
                                    <>
                                        <span style={{ color: '#475569' }}>·</span>
                                        <span>{holdText}</span>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                );
            }

            // LAYOUT 2D: DISCIPLINE + PSYCHOLOGY / YoY (Torex Differentiator)
            if (cardId === 'discipline') {
                const useSlHero = report.discipline.slCompliancePct >= 50;
                const heroNumber = useSlHero
                    ? `${Math.round(report.discipline.slCompliancePct)}%`
                    : `${report.discipline.longestWinStreak}`;
                const hasMood = Boolean(report.psychology?.bestMoodPt);
                const hasJournal = (report.psychology?.journalEntriesCount || 0) >= 5;
                const hasYoy = Boolean(report.yoyComparison && report.yoyComparison.winRateDeltaPts !== 0);

                return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: isStory ? 22 : 16 }}>
                        <div>
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'flex-start',
                                    gap: 12,
                                }}
                            >
                                <div
                                    style={{
                                        fontSize: isStory ? 76 : 66,
                                        fontWeight: 900,
                                        letterSpacing: '-0.05em',
                                        lineHeight: 0.92,
                                        color: '#7AE84E',
                                        fontVariantNumeric: 'tabular-nums',
                                    }}
                                >
                                    {heroNumber}
                                </div>
                                <div
                                    style={{
                                        width: isStory ? 74 : 64,
                                        height: isStory ? 74 : 64,
                                        borderRadius: 18,
                                        overflow: 'hidden',
                                        border: '1px solid rgba(122,232,78,0.38)',
                                        boxShadow: '0 10px 24px rgba(92,224,56,0.16)',
                                        background: '#091E0B',
                                        flexShrink: 0,
                                    }}
                                >
                                    <img
                                        src="/wrapped/bull-guardian.png"
                                        alt="Torex Bull"
                                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                    />
                                </div>
                            </div>
                            <p
                                style={{
                                    margin: '12px 0 0',
                                    fontSize: isStory ? 18 : 16,
                                    fontWeight: 700,
                                    lineHeight: 1.3,
                                    letterSpacing: '-0.02em',
                                    color: '#F8FAFC',
                                }}
                            >
                                {isEn ? report.narratives.disciplineEn : report.narratives.disciplinePt}
                            </p>
                        </div>

                        <div
                            style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 11,
                                paddingTop: 14,
                                borderTop: '1px solid rgba(255,255,255,0.1)',
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                <span style={{ fontSize: 12, color: '#94A3B8' }}>
                                    {isEn ? 'Best winning streak' : 'Maior sequência'}
                                </span>
                                <span style={{ fontSize: 13, fontWeight: 700, color: '#FFFFFF', fontVariantNumeric: 'tabular-nums' }}>
                                    {report.discipline.longestWinStreak}{' '}
                                    {isEn ? 'wins in a row' : 'vitórias seguidas'}
                                </span>
                            </div>

                            {hasMood && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                    <span style={{ fontSize: 12, color: '#94A3B8' }}>
                                        {isEn ? 'Best mindset' : 'Melhor estado mental'}
                                    </span>
                                    <span style={{ fontSize: 13, fontWeight: 700, color: '#7AE84E' }}>
                                        {(isEn ? report.psychology.bestMoodEn : report.psychology.bestMoodPt) || ''}
                                        {report.psychology.bestMoodWinRate !== null &&
                                        report.psychology.bestMoodWinRate !== undefined
                                            ? ` · ${Math.round(report.psychology.bestMoodWinRate)}%`
                                            : ''}
                                    </span>
                                </div>
                            )}

                            {hasJournal && !hasMood && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                    <span style={{ fontSize: 12, color: '#94A3B8' }}>
                                        {isEn ? 'Journal entries' : 'Notas no diário'}
                                    </span>
                                    <span style={{ fontSize: 13, fontWeight: 700, color: '#7AE84E', fontVariantNumeric: 'tabular-nums' }}>
                                        {report.psychology.journalEntriesCount}
                                    </span>
                                </div>
                            )}

                            {hasYoy && report.yoyComparison && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                    <span style={{ fontSize: 12, color: '#94A3B8' }}>
                                        {isEn ? `vs ${report.yoyComparison.previousYear}` : `Face a ${report.yoyComparison.previousYear}`}
                                    </span>
                                    <span
                                        style={{
                                            fontSize: 13,
                                            fontWeight: 700,
                                            color: report.yoyComparison.winRateDeltaPts >= 0 ? '#7AE84E' : '#F5B82E',
                                            fontVariantNumeric: 'tabular-nums',
                                        }}
                                    >
                                        {report.yoyComparison.winRateDeltaPts >= 0 ? '+' : ''}
                                        {report.yoyComparison.winRateDeltaPts.toFixed(0)} pts{' '}
                                        {isEn ? 'win rate' : 'de acerto'}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>
                );
            }

            // LAYOUT 4: SOLID-COLOR REVEAL (Archetype Climax)
            if (cardId === 'archetype') {
                return (
                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            textAlign: 'center',
                            gap: isStory ? 18 : 14,
                            padding: '8px 0',
                        }}
                    >
                        <div
                            style={{
                                width: isStory ? 96 : 80,
                                height: isStory ? 96 : 80,
                                borderRadius: 999,
                                overflow: 'hidden',
                                border: '2px solid rgba(241,245,242,0.52)',
                                boxShadow: '0 14px 34px rgba(0,0,0,0.38)',
                                background: '#091E0B',
                            }}
                        >
                            <img
                                src="/wrapped/bull-guardian.png"
                                alt="Torex Bull"
                                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                            />
                        </div>

                        <div
                            style={{
                                fontSize: 11,
                                fontWeight: 700,
                                letterSpacing: '0.18em',
                                color: 'rgba(255,255,255,0.85)',
                                textTransform: 'uppercase',
                            }}
                        >
                            {isEn ? 'YOUR PROFILE' : 'O TEU PERFIL'}
                        </div>

                        <div
                            style={{
                                fontSize: isStory ? 38 : 34,
                                fontWeight: 900,
                                letterSpacing: '-0.035em',
                                lineHeight: 1.06,
                                color: '#FFFFFF',
                            }}
                        >
                            {isEn ? report.archetype.titleEn : report.archetype.titlePt}
                        </div>

                        <p
                            style={{
                                margin: 0,
                                fontSize: isStory ? 14.5 : 13.5,
                                fontWeight: 500,
                                lineHeight: 1.45,
                                color: 'rgba(255,255,255,0.9)',
                                maxWidth: 260,
                            }}
                        >
                            {isEn ? report.archetype.subtitleEn : report.archetype.subtitlePt}
                        </p>
                    </div>
                );
            }

            // LAYOUT 5: FULL-BLEED EQUITY CHART (Result — Adaptive Positive/Negative)
            if (cardId === 'result') {
                if (!report.isPositiveYear) {
                    const phase = report.bestPhase;
                    return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: isStory ? 20 : 15 }}>
                            <div
                                style={{
                                    fontSize: 11,
                                    fontWeight: 700,
                                    letterSpacing: '0.14em',
                                    color: '#F5B82E',
                                    textTransform: 'uppercase',
                                }}
                            >
                                {isEn ? 'YOUR BEST CHAPTER' : 'A TUA MELHOR FASE'}
                            </div>

                            <div>
                                <div
                                    style={{
                                        fontSize: isStory ? 44 : 38,
                                        fontWeight: 900,
                                        letterSpacing: '-0.035em',
                                        lineHeight: 1.0,
                                        color: '#FFFFFF',
                                    }}
                                >
                                    {phase ? (isEn ? phase.labelEn : phase.labelPt) : `${report.discipline.greenDaysPct.toFixed(0)}%`}
                                </div>
                                {phase && (
                                    <div
                                        style={{
                                            fontSize: 22,
                                            fontWeight: 800,
                                            color: '#F5B82E',
                                            marginTop: 6,
                                            fontVariantNumeric: 'tabular-nums',
                                        }}
                                    >
                                        {privacyMode && phase.netPnl !== null
                                            ? `${report.overview.winRate.toFixed(0)}% ${isEn ? 'win rate' : 'acerto'}`
                                            : phase.metricValue}
                                    </div>
                                )}
                                <p style={{ margin: '10px 0 0', fontSize: 13, color: '#CBD5E1', lineHeight: 1.5 }}>
                                    {phase
                                        ? isEn
                                            ? phase.detailEn
                                            : phase.detailPt
                                        : isEn
                                        ? report.narratives.resultEn
                                        : report.narratives.resultPt}
                                </p>
                            </div>

                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    paddingTop: 14,
                                    borderTop: '1px solid rgba(255,255,255,0.1)',
                                    fontSize: 12,
                                    color: '#94A3B8',
                                }}
                            >
                                <span>
                                    {isEn ? 'Green days' : 'Dias positivos'}:{' '}
                                    <strong style={{ color: '#FFFFFF' }}>
                                        {report.discipline.greenDaysPct.toFixed(0)}%
                                    </strong>
                                </span>
                                <span>
                                    {isEn ? 'SL used' : 'Com Stop'}:{' '}
                                    <strong style={{ color: '#FFFFFF' }}>
                                        {report.discipline.slCompliancePct.toFixed(0)}%
                                    </strong>
                                </span>
                            </div>
                        </div>
                    );
                }

                return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: isStory ? 16 : 12 }}>
                        <div>
                            <div
                                style={{
                                    fontSize: 11,
                                    fontWeight: 700,
                                    letterSpacing: '0.14em',
                                    color: '#7AE84E',
                                    textTransform: 'uppercase',
                                }}
                            >
                                {isEn ? 'THE RESULT' : 'O RESULTADO'}
                            </div>
                            <div
                                style={{
                                    fontSize: isStory ? 44 : 38,
                                    fontWeight: 900,
                                    letterSpacing: '-0.04em',
                                    lineHeight: 1.05,
                                    color: '#FFFFFF',
                                    marginTop: 6,
                                    fontVariantNumeric: 'tabular-nums',
                                }}
                            >
                                {heroReturn}
                            </div>
                        </div>

                        <div style={{ margin: `0 -${padX}px` }}>
                            <FullBleedEquityCurve
                                points={report.monthlyCurve}
                                accent="#5CE038"
                                height={isStory ? 148 : 114}
                                peakLabel={peakLabel}
                            />
                        </div>

                        <div
                            style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 1fr',
                                paddingTop: 12,
                                borderTop: '1px solid rgba(255,255,255,0.1)',
                                gap: 14,
                            }}
                        >
                            <div>
                                <div style={{ fontSize: 22, fontWeight: 800, color: '#7AE84E', fontVariantNumeric: 'tabular-nums' }}>
                                    {pfDisplay}
                                </div>
                                <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>
                                    {isEn ? 'Profit Factor' : 'Fator de Lucro'}
                                </div>
                            </div>
                            <div style={{ borderLeft: '1px solid rgba(255,255,255,0.1)', paddingLeft: 14 }}>
                                <div style={{ fontSize: 22, fontWeight: 800, color: '#FFFFFF', fontVariantNumeric: 'tabular-nums' }}>
                                    {report.overview.winRate.toFixed(0)}%
                                </div>
                                <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>
                                    {isEn ? 'Win Rate' : 'Taxa de Acerto'}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            }

            // POSTER (Shareable Summary — Clean, Zero Clutter)
            if (cardId === 'poster') {
                return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: isStory ? 16 : 12 }}>
                        <div>
                            <div
                                style={{
                                    fontSize: isStory ? 38 : 34,
                                    fontWeight: 900,
                                    letterSpacing: '-0.04em',
                                    lineHeight: 1.0,
                                    color: report.isPositiveYear ? '#7AE84E' : '#F5B82E',
                                    fontVariantNumeric: 'tabular-nums',
                                }}
                            >
                                {report.isPositiveYear
                                    ? heroReturn
                                    : `${report.overview.winRate.toFixed(0)}%`}
                            </div>
                            <div style={{ fontSize: 12, color: '#CBD5E1', marginTop: 4, fontWeight: 600 }}>
                                {report.isPositiveYear
                                    ? `${report.overview.totalTrades} ${isEn ? 'trades' : 'operações'} · ${
                                          isEn ? report.archetype.titleEn : report.archetype.titlePt
                                      }`
                                    : `${isEn ? 'Win rate' : 'Taxa de acerto'} · ${
                                          isEn ? report.archetype.titleEn : report.archetype.titlePt
                                      }`}
                            </div>
                        </div>

                        {report.isPositiveYear && (
                            <div style={{ margin: `0 -${padX}px` }}>
                                <FullBleedEquityCurve
                                    points={report.monthlyCurve}
                                    accent="#5CE038"
                                    height={isStory ? 86 : 68}
                                />
                            </div>
                        )}

                        <div
                            style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 1fr',
                                rowGap: 14,
                                columnGap: 16,
                                paddingTop: 14,
                                borderTop: '1px solid rgba(255,255,255,0.1)',
                            }}
                        >
                            <div>
                                <div style={{ fontSize: 19, fontWeight: 800, color: '#F5B82E' }}>
                                    {report.bestAsset?.symbol || '—'}
                                </div>
                                <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>
                                    {isEn ? 'Top market' : 'Melhor mercado'}
                                </div>
                            </div>
                            <div>
                                <div style={{ fontSize: 19, fontWeight: 800, color: '#FFFFFF', fontVariantNumeric: 'tabular-nums' }}>
                                    {report.overview.winRate.toFixed(0)}%
                                </div>
                                <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>
                                    {isEn ? 'Win Rate' : 'Taxa de Acerto'}
                                </div>
                            </div>
                            <div>
                                <div style={{ fontSize: 19, fontWeight: 800, color: '#FFFFFF', fontVariantNumeric: 'tabular-nums' }}>
                                    {pfDisplay}
                                </div>
                                <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>
                                    {isEn ? 'Profit Factor' : 'Fator de Lucro'}
                                </div>
                            </div>
                            <div>
                                <div style={{ fontSize: 19, fontWeight: 800, color: '#7AE84E', fontVariantNumeric: 'tabular-nums' }}>
                                    {report.discipline.longestWinStreak}
                                </div>
                                <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>
                                    {isEn ? 'Best streak' : 'Melhor sequência'}
                                </div>
                            </div>
                        </div>

                        <div
                            style={{
                                fontSize: 11,
                                fontWeight: 700,
                                color: '#7AE84E',
                                fontFamily: 'ui-monospace, "JetBrains Mono", monospace',
                                letterSpacing: '0.04em',
                            }}
                        >
                            #TorexWrapped{report.year}
                        </div>
                    </div>
                );
            }

            // CLOSING (Statement — Thank You & Next Year)
            return (
                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        textAlign: 'center',
                        gap: isStory ? 14 : 11,
                    }}
                >
                    <div
                        style={{
                            width: isStory ? 92 : 76,
                            height: isStory ? 92 : 76,
                            borderRadius: 24,
                            overflow: 'hidden',
                            border: '1.5px solid rgba(122,232,78,0.45)',
                            boxShadow: '0 14px 34px rgba(92,224,56,0.22)',
                            background: '#071409',
                        }}
                    >
                        <img
                            src="/wrapped/bull-future.png"
                            alt="Torex Bull"
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                    </div>

                    <div
                        style={{
                            fontSize: 12,
                            fontWeight: 700,
                            letterSpacing: '0.16em',
                            color: '#7AE84E',
                            fontFamily: 'ui-monospace, "JetBrains Mono", monospace',
                        }}
                    >
                        {report.year} → {nextYear}
                    </div>

                    <h2
                        style={{
                            margin: 0,
                            fontSize: isStory ? 28 : 24,
                            fontWeight: 900,
                            lineHeight: 1.15,
                            letterSpacing: '-0.03em',
                            color: '#FFFFFF',
                        }}
                    >
                        {isEn
                            ? 'Thank you for trusting Torex.'
                            : 'Parabéns por confiar na Torex.'}
                    </h2>

                    <p
                        style={{
                            margin: 0,
                            fontSize: isStory ? 13 : 12,
                            lineHeight: 1.55,
                            color: '#CBD5E1',
                            maxWidth: 270,
                        }}
                    >
                        {isEn
                            ? `Every step in ${report.year} built the foundation for ${nextYear}. We keep walking with you.`
                            : `Cada passo em ${report.year} preparou o terreno para ${nextYear}. Seguimos ao teu lado no próximo ciclo.`}
                    </p>

                    <div
                        style={{
                            padding: '8px 18px',
                            borderRadius: 999,
                            background: 'rgba(92,224,56,0.14)',
                            border: '1px solid rgba(122,232,78,0.42)',
                            color: '#7AE84E',
                            fontSize: 12,
                            fontWeight: 700,
                        }}
                    >
                        {isEn ? `See you in ${nextYear}` : `Nos vemos em ${nextYear}`}
                    </div>
                </div>
            );
        };

        return (
            <div
                ref={ref}
                style={{
                    width,
                    height,
                    borderRadius: 24,
                    position: 'relative',
                    overflow: 'hidden',
                    background: cardBackground,
                    border: isReveal
                        ? '1px solid rgba(255,255,255,0.2)'
                        : '1px solid rgba(255,255,255,0.11)',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
                    padding: `${padTop}px ${padX}px ${padBottom}px`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    color: '#F8FAFC',
                    fontFamily:
                        'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                    boxSizing: 'border-box',
                }}
            >
                {/* Optional visual guide showing Instagram/WhatsApp Stories UI-covered areas */}
                {showSafeZones && isStory && (
                    <>
                        <div
                            aria-hidden
                            style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                right: 0,
                                height: 66,
                                background: 'rgba(244,63,94,0.18)',
                                borderBottom: '1px dashed rgba(244,63,94,0.75)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 11,
                                fontWeight: 700,
                                color: '#FDA4AF',
                                zIndex: 20,
                                pointerEvents: 'none',
                            }}
                        >
                            UI Stories (topo)
                        </div>
                        <div
                            aria-hidden
                            style={{
                                position: 'absolute',
                                bottom: 0,
                                left: 0,
                                right: 0,
                                height: 76,
                                background: 'rgba(244,63,94,0.18)',
                                borderTop: '1px dashed rgba(244,63,94,0.75)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 11,
                                fontWeight: 700,
                                color: '#FDA4AF',
                                zIndex: 20,
                                pointerEvents: 'none',
                            }}
                        >
                            UI Stories (base)
                        </div>
                    </>
                )}

                {/* Top brand inside safe zone */}
                <div style={{ position: 'relative', zIndex: 2, flexShrink: 0 }}>
                    <TorexWrappedBrandMark
                        year={report.year}
                        accentColor={accent}
                        inverted={isReveal}
                    />
                </div>

                {/* Main story content */}
                <div
                    style={{
                        position: 'relative',
                        zIndex: 2,
                        flex: '1 1 auto',
                        minHeight: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        padding: '6px 0',
                    }}
                >
                    {renderBody()}
                </div>

                {/* Bottom identity strip inside safe zone (no broker/account name) */}
                <div
                    style={{
                        position: 'relative',
                        zIndex: 2,
                        flexShrink: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 7,
                        marginTop: 4,
                    }}
                >
                    <TraderIdentitySeal
                        firstName={report.trader.firstName}
                        handle={report.trader.handle}
                        accentColor={isReveal ? '#FFFFFF' : accent}
                        inverted={isReveal}
                    />
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: 11,
                            lineHeight: 1.3,
                            fontWeight: 600,
                            letterSpacing: '0.06em',
                            color: isReveal ? 'rgba(255,255,255,0.78)' : 'rgba(148,163,184,0.72)',
                            fontFamily: 'ui-monospace, "JetBrains Mono", monospace',
                        }}
                    >
                        <span>torexjournal.com</span>
                        <span>
                            {privacyMode
                                ? isEn
                                    ? 'Private'
                                    : 'Privado'
                                : String(report.year)}
                        </span>
                    </div>
                </div>
            </div>
        );
    },
);

WrappedCardCanvas.displayName = 'WrappedCardCanvas';
