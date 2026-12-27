import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import html2canvas from 'html2canvas';
import {
    Award,
    Check,
    ChevronLeft,
    ChevronRight,
    Copy,
    Download,
    Eye,
    EyeOff,
    Loader2,
    Pause,
    Play,
    RectangleVertical,
    Share2,
    SlidersHorizontal,
    Square,
    Users,
    X,
} from 'lucide-react';
import api from '../api';
import { useAccount } from '../context/AccountContext';
import { useLocale } from '../context/LocaleContext';
import { WrappedCardCanvas } from '../components/wrapped/WrappedCardCanvas';
import { WrappedCardDeck } from '../components/wrapped/WrappedCardDeck';
import {
    TradingWrappedReport,
    WRAPPED_COMPACT_ORDER,
    WRAPPED_FULL_ORDER,
    WrappedAspect,
    WrappedCardId,
} from '../components/wrapped/types';

const AUTO_ADVANCE_MS = 7000;
const PRIVACY_STORAGE_KEY = 'torex_wrapped_privacy';
const SMOOTH_EASE = [0.22, 1, 0.36, 1] as const;

export const TradingWrapped: React.FC = () => {
    const { year: yearParam } = useParams<{ year?: string }>();
    const navigate = useNavigate();
    const { selectedAccountId } = useAccount();
    const { locale } = useLocale();
    const isEn = locale === 'en';
    const lang: 'pt' | 'en' = isEn ? 'en' : 'pt';

    const [report, setReport] = useState<TradingWrappedReport | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [navState, setNavState] = useState<{ index: number; direction: 1 | -1 }>({
        index: 0,
        direction: 1,
    });
    const activeIndex = navState.index;
    const direction = navState.direction;
    const [aspect, setAspect] = useState<WrappedAspect>('story');
    const [privacyMode, setPrivacyMode] = useState<boolean>(() => {
        try {
            return localStorage.getItem(PRIVACY_STORAGE_KEY) === '1';
        } catch {
            return false;
        }
    });
    const [isPlaying, setIsPlaying] = useState(true);
    const [progressPct, setProgressPct] = useState(0);
    const [showControls, setShowControls] = useState(false);
    const [showSafeZones, setShowSafeZones] = useState(false);
    const [referralCode, setReferralCode] = useState('');
    const [exporting, setExporting] = useState(false);
    const [copied, setCopied] = useState<'caption' | 'link' | null>(null);
    const [feedback, setFeedback] = useState<string | null>(null);

    const exportCardRef = useRef<HTMLDivElement>(null);
    const posterRef = useRef<HTMLDivElement>(null);
    const isHoldingRef = useRef(false);
    const progressRef = useRef(0);

    const requestedYear = useMemo(() => {
        if (!yearParam) return undefined;
        const n = parseInt(yearParam, 10);
        return Number.isInteger(n) && n >= 2000 && n <= 2100 ? n : undefined;
    }, [yearParam]);

    const browserTz = useMemo(() => {
        try {
            return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        } catch {
            return 'UTC';
        }
    }, []);

    useEffect(() => {
        let mounted = true;
        api.get('/referrals/me')
            .then((res) => {
                if (mounted && res.data?.referralCode) {
                    setReferralCode(String(res.data.referralCode));
                }
            })
            .catch(() => {});
        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        let mounted = true;
        setLoading(true);
        setError(null);

        const params: Record<string, string | number> = {
            locale: lang,
            tz: browserTz,
        };
        if (requestedYear) params.year = requestedYear;
        if (selectedAccountId && selectedAccountId !== 'all') {
            params.accountId = selectedAccountId;
        }

        api.get('/dashboard/wrapped', { params })
            .then((res) => {
                if (!mounted) return;
                const data = res.data as TradingWrappedReport;
                setReport(data);
                setNavState({ index: 0, direction: 1 });
                progressRef.current = 0;
                setProgressPct(0);

                // Default to privacy mode automatically on negative years unless user explicitly chose
                try {
                    const stored = localStorage.getItem(PRIVACY_STORAGE_KEY);
                    if (stored === null && data.defaultPrivacyMode) {
                        setPrivacyMode(true);
                    }
                } catch {
                    if (data.defaultPrivacyMode) setPrivacyMode(true);
                }
            })
            .catch((err: any) => {
                if (!mounted) return;
                setError(
                    err?.response?.data?.message ||
                        (isEn
                            ? 'Unable to load your Trading Wrapped right now.'
                            : 'Não foi possível carregar o teu Trading Wrapped agora.'),
                );
            })
            .finally(() => {
                if (mounted) setLoading(false);
            });

        return () => {
            mounted = false;
        };
    }, [requestedYear, selectedAccountId, lang, browserTz, isEn]);

    const cardDeck = useMemo(() => {
        if (!report) return WRAPPED_FULL_ORDER;
        if (report.edition === 'COMPACT') return WRAPPED_COMPACT_ORDER;
        return WRAPPED_FULL_ORDER;
    }, [report]);

    const activeCard = cardDeck[activeIndex] || cardDeck[0];

    const goToIndex = useCallback(
        (nextIdx: number) => {
            const clamped = Math.max(0, Math.min(cardDeck.length - 1, nextIdx));
            progressRef.current = 0;
            setProgressPct(0);
            setNavState((prev) => ({
                index: clamped,
                direction: clamped >= prev.index ? 1 : -1,
            }));
        },
        [cardDeck.length],
    );

    const goNext = useCallback(() => {
        setNavState((prev) => {
            if (prev.index + 1 >= cardDeck.length) return prev;
            progressRef.current = 0;
            setProgressPct(0);
            return { index: prev.index + 1, direction: 1 };
        });
    }, [cardDeck.length]);

    const goPrev = useCallback(() => {
        setNavState((prev) => {
            if (prev.index <= 0) return prev;
            progressRef.current = 0;
            setProgressPct(0);
            return { index: prev.index - 1, direction: -1 };
        });
    }, []);

    // Silky 60fps auto-advance timer (requestAnimationFrame)
    useEffect(() => {
        if (!report?.hasData || report.edition === 'EARLY' || !isPlaying) return;
        if (activeIndex >= cardDeck.length - 1 && progressRef.current >= 100) return;

        let rafId = 0;
        let lastTime = performance.now();

        const tick = (now: number) => {
            const delta = Math.min(100, Math.max(0, now - lastTime));
            lastTime = now;

            if (!isHoldingRef.current && !showControls && !exporting) {
                const next = progressRef.current + (delta / AUTO_ADVANCE_MS) * 100;
                if (next >= 100) {
                    if (activeIndex < cardDeck.length - 1) {
                        progressRef.current = 0;
                        setProgressPct(0);
                        setNavState({ index: activeIndex + 1, direction: 1 });
                        return;
                    }
                    progressRef.current = 100;
                    setProgressPct(100);
                    setIsPlaying(false);
                    return;
                }
                progressRef.current = next;
                setProgressPct(next);
            }

            rafId = window.requestAnimationFrame(tick);
        };

        rafId = window.requestAnimationFrame(tick);
        return () => window.cancelAnimationFrame(rafId);
    }, [report, isPlaying, activeIndex, cardDeck.length, showControls, exporting]);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (showControls) {
                    setShowControls(false);
                } else {
                    navigate('/dashboard');
                }
                return;
            }
            if (e.key === 'ArrowRight') goNext();
            else if (e.key === 'ArrowLeft') goPrev();
            else if (e.key === ' ') {
                e.preventDefault();
                setIsPlaying((p) => !p);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [goNext, goPrev, showControls, navigate]);

    const togglePrivacy = () => {
        setPrivacyMode((prev) => {
            const next = !prev;
            try {
                localStorage.setItem(PRIVACY_STORAGE_KEY, next ? '1' : '0');
            } catch {
                // ignore storage errors
            }
            return next;
        });
    };

    const shareUrl = useMemo(() => {
        const origin = typeof window !== 'undefined' ? window.location.origin : 'https://torexjournal.com';
        return referralCode
            ? `${origin}/register?ref=${encodeURIComponent(referralCode)}`
            : `${origin}/register`;
    }, [referralCode]);

    const activeCaption = useMemo(() => {
        if (!report) return '';
        const base = privacyMode
            ? isEn
                ? report.shareCaptions.privateEn
                : report.shareCaptions.privatePt
            : isEn
            ? report.shareCaptions.publicEn
            : report.shareCaptions.publicPt;
        return `${base}\n${shareUrl}`;
    }, [report, privacyMode, isEn, shareUrl]);

    const showNotice = (msg: string) => {
        setFeedback(msg);
        window.setTimeout(() => setFeedback(null), 2600);
    };

    const renderNodeToBlob = async (node: HTMLDivElement): Promise<Blob | null> => {
        if (typeof document !== 'undefined' && (document as any).fonts?.ready) {
            await (document as any).fonts.ready.catch(() => {});
        }
        const canvas = await html2canvas(node, {
            scale: 3,
            backgroundColor: '#050A06',
            useCORS: true,
            logging: false,
        } as any);
        return await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((blob) => resolve(blob), 'image/png'),
        );
    };

    const downloadBlob = (blob: Blob, filename: string) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const handleDownloadCard = async (target: 'active' | 'poster' = 'active') => {
        if (!report) return;
        const node = target === 'poster' ? posterRef.current : exportCardRef.current;
        if (!node) return;
        const cardSlug: WrappedCardId = target === 'poster' ? 'poster' : activeCard.id;

        setExporting(true);
        try {
            const blob = await renderNodeToBlob(node);
            if (!blob) throw new Error('PNG failed');
            downloadBlob(blob, `torex-wrapped-${report.year}-${cardSlug}.png`);
            showNotice(isEn ? 'HD PNG saved.' : 'Cartão PNG guardado em HD.');
        } catch {
            showNotice(isEn ? 'Export failed. Try again.' : 'Não foi possível exportar. Tenta novamente.');
        } finally {
            setExporting(false);
        }
    };

    const handleCopy = async (kind: 'caption' | 'link') => {
        const text = kind === 'caption' ? activeCaption : shareUrl;
        try {
            await navigator.clipboard.writeText(text);
            setCopied(kind);
            showNotice(
                kind === 'caption'
                    ? isEn
                        ? 'Caption copied.'
                        : 'Legenda copiada.'
                    : isEn
                    ? 'Invite link copied.'
                    : 'Link de convite copiado.',
            );
            window.setTimeout(() => setCopied(null), 2200);
        } catch {
            showNotice(isEn ? 'Copy failed.' : 'Falha ao copiar.');
        }
    };

    const handleShare = async () => {
        if (!report || !exportCardRef.current) return;
        setExporting(true);
        try {
            const blob = await renderNodeToBlob(exportCardRef.current);
            const filename = `torex-wrapped-${report.year}-${activeCard.id}.png`;
            if (blob && typeof navigator.share === 'function') {
                const file = new File([blob], filename, { type: 'image/png' });
                if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
                    await navigator.share({
                        title: `Torex Wrapped ${report.year}`,
                        text: activeCaption,
                        files: [file],
                    });
                    return;
                }
            }
            if (blob) downloadBlob(blob, filename);
            await navigator.clipboard.writeText(activeCaption).catch(() => {});
            showNotice(
                isEn
                    ? 'Card saved & caption copied.'
                    : 'Cartão guardado e legenda copiada.',
            );
        } catch {
            // user cancelled native share
        } finally {
            setExporting(false);
        }
    };

    const yearOptions = useMemo(() => {
        const set = new Set<number>();
        if (report?.year) set.add(report.year);
        (report?.availableYears || []).forEach((y) => set.add(y));
        if (set.size === 0) set.add(new Date().getUTCFullYear());
        return Array.from(set).sort((a, b) => b - a);
    }, [report]);

    if (loading) {
        return (
            <div className="h-[100dvh] w-screen bg-[#030704] text-white flex flex-col items-center justify-center gap-3 px-4">
                <Loader2 className="h-7 w-7 animate-spin text-[#5CE038]" />
                <p className="text-sm font-medium text-slate-300">
                    {isEn ? 'Preparing your story...' : 'A preparar a tua história...'}
                </p>
            </div>
        );
    }

    if (error || !report) {
        return (
            <div className="h-[100dvh] w-screen bg-[#030704] text-white flex flex-col items-center justify-center px-4 relative">
                <button
                    type="button"
                    onClick={() => navigate('/dashboard')}
                    className="absolute right-4 top-4 h-9 w-9 inline-flex items-center justify-center rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                    aria-label={isEn ? 'Close' : 'Fechar'}
                >
                    <X size={16} />
                </button>
                <div className="max-w-md w-full rounded-2xl border border-white/10 bg-[#071309] p-8 text-center space-y-4">
                    <Award className="h-10 w-10 text-[#5CE038] mx-auto" />
                    <h1 className="text-xl font-bold text-white">Torex Journal</h1>
                    <p className="text-sm text-slate-300">{error || (isEn ? 'Unavailable.' : 'Indisponível.')}</p>
                    <Link
                        to="/dashboard"
                        className="inline-flex items-center gap-2 rounded-xl bg-[#5CE038] hover:bg-[#7AE84E] px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors"
                    >
                        {isEn ? 'Back to Dashboard' : 'Voltar ao Dashboard'}
                    </Link>
                </div>
            </div>
        );
    }

    if (!report.hasData || report.edition === 'EARLY') {
        const remainingTrades = Math.max(0, 10 - report.overview.totalTrades);
        const remainingDays = Math.max(0, 3 - report.overview.activeTradingDays);
        return (
            <div className="h-[100dvh] w-screen bg-[#030704] text-white flex flex-col items-center justify-center px-4 relative">
                <button
                    type="button"
                    onClick={() => navigate('/dashboard')}
                    className="absolute right-4 top-4 h-9 w-9 inline-flex items-center justify-center rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                    aria-label={isEn ? 'Close' : 'Fechar'}
                >
                    <X size={16} />
                </button>
                <div className="max-w-lg w-full rounded-2xl border border-white/10 bg-[#071309] p-8 text-center space-y-4">
                    <div
                        className="mx-auto h-16 w-16 rounded-2xl p-2 flex items-center justify-center border border-[#6CE022]/40"
                        style={{
                            background:
                                'radial-gradient(circle at 50% 30%, rgba(92,224,56,0.2), rgba(6,24,8,0.92))',
                            boxShadow: '0 0 22px rgba(92,224,56,0.18)',
                        }}
                    >
                        <img
                            src="/apple-touch-icon.png"
                            alt="Torex Journal"
                            className="h-full w-full object-contain"
                        />
                    </div>
                    <h1 className="text-xl font-bold text-white">
                        {isEn ? `Your ${report.year} Recap` : `A tua retrospectiva de ${report.year}`}
                    </h1>
                    <p className="text-sm text-slate-300 leading-relaxed">
                        {report.edition === 'EARLY'
                            ? isEn
                                ? `You currently have ${report.overview.totalTrades} closed trades across ${report.overview.activeTradingDays} active days in ${report.year}. To unlock your recap, reach at least 10 closed trades across 3 active days${remainingTrades > 0 ? ` (${remainingTrades} trades left)` : ''}${remainingDays > 0 ? ` (${remainingDays} active days left)` : ''}.`
                                : `Tens ${report.overview.totalTrades} operações fechadas em ${report.overview.activeTradingDays} dias ativos em ${report.year}. Para desbloquear a retrospectiva, precisas de pelo menos 10 operações fechadas em 3 dias ativos${remainingTrades > 0 ? ` (faltam ${remainingTrades} operações)` : ''}${remainingDays > 0 ? ` (faltam ${remainingDays} dias ativos)` : ''}.`
                            : isEn
                            ? `Connect your broker or import your history (at least 10 closed trades across 3 active days) to unlock your ${report.year} recap.`
                            : `Liga a tua corretora ou importa o teu histórico (mínimo de 10 operações fechadas em 3 dias ativos) para desbloquear a retrospectiva de ${report.year}.`}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                        <Link
                            to="/add-trades"
                            className="inline-flex items-center gap-2 rounded-xl bg-[#5CE038] hover:bg-[#7AE84E] px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors"
                        >
                            {isEn ? 'Sync trades' : 'Sincronizar operações'}
                        </Link>
                        {report.availableYears.length > 0 && report.availableYears[0] !== report.year && (
                            <button
                                type="button"
                                onClick={() => navigate(`/wrapped/${report.availableYears[0]}`)}
                                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10 cursor-pointer"
                            >
                                {isEn ? `View ${report.availableYears[0]}` : `Ver ${report.availableYears[0]}`}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="h-[100dvh] w-screen bg-[#030704] text-white flex flex-col justify-between items-center relative overflow-y-auto overflow-x-hidden px-4 py-3.5 sm:py-5">
            {/* Compact Top Story Progress + Minimal Floating Controls */}
            <div className="w-full max-w-md space-y-2 z-30 shrink-0">
                <div className="flex gap-1">
                    {cardDeck.map((card, idx) => {
                        const widthPct =
                            idx < activeIndex ? 100 : idx === activeIndex ? progressPct : 0;
                        return (
                            <button
                                key={card.id}
                                type="button"
                                onClick={() => goToIndex(idx)}
                                className="flex-1 py-1.5 cursor-pointer"
                                aria-label={isEn ? card.labelEn : card.labelPt}
                            >
                                <div className="h-1 rounded-full bg-white/15 overflow-hidden">
                                    <div
                                        className="h-full rounded-full bg-[#5CE038]"
                                        style={{ width: `${widthPct}%` }}
                                    />
                                </div>
                            </button>
                        );
                    })}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-300">
                    <span className="font-semibold text-white">
                        {activeIndex + 1}/{cardDeck.length} ·{' '}
                        {isEn ? activeCard.labelEn : activeCard.labelPt}
                        {report.edition === 'COMPACT' && (
                            <span className="ml-2 text-[11px] font-normal text-slate-400">
                                ({isEn ? 'Compact' : 'Versão curta'})
                            </span>
                        )}
                    </span>

                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setIsPlaying((p) => !p)}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 hover:text-white cursor-pointer"
                            aria-label={isPlaying ? 'Pausar' : 'Reproduzir'}
                        >
                            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowControls((s) => !s)}
                            className={`h-8 inline-flex items-center gap-1 rounded-full border px-3 font-semibold cursor-pointer ${
                                showControls
                                    ? 'border-[#5CE038]/50 bg-[#5CE038]/15 text-[#7AE84E]'
                                    : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10 hover:text-white'
                            }`}
                        >
                            <SlidersHorizontal size={12} />
                            <span>{isEn ? 'Options' : 'Opções'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate('/dashboard')}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 hover:text-white cursor-pointer"
                            aria-label={isEn ? 'Close' : 'Fechar'}
                        >
                            <X size={15} />
                        </button>
                    </div>
                </div>
            </div>

            {feedback && (
                <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] rounded-full border border-[#5CE038]/40 bg-[#081A0B]/95 backdrop-blur-md px-4 py-1.5 text-xs font-semibold text-[#7AE84E] shadow-xl">
                    {feedback}
                </div>
            )}

            {/* Floating Options Overlay (never shifts the card deck) */}
            <AnimatePresence initial={false}>
                {showControls && (
                    <>
                        <motion.div
                            key="controls-backdrop"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            onClick={() => setShowControls(false)}
                            className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px]"
                        />
                        <motion.div
                            key="controls-sheet"
                            initial={{ opacity: 0, y: -12, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -8, scale: 0.97 }}
                            transition={{ duration: 0.26, ease: SMOOTH_EASE }}
                            className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-white/15 bg-[#071309]/95 backdrop-blur-xl p-4 space-y-4 shadow-2xl overflow-hidden"
                        >
                            <div className="flex flex-wrap items-center gap-2">
                                <select
                                    value={report.year}
                                    onChange={(e) => {
                                        setShowControls(false);
                                        navigate(`/wrapped/${e.target.value}`);
                                    }}
                                    className="h-8 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs font-semibold text-white"
                                >
                                    {yearOptions.map((y) => (
                                        <option key={y} value={y}>
                                            {y}
                                        </option>
                                    ))}
                                </select>

                                <div className="inline-flex rounded-lg border border-white/15 bg-black/40 p-0.5">
                                    <button
                                        type="button"
                                        onClick={() => setAspect('story')}
                                        className={`inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-semibold cursor-pointer ${
                                            aspect === 'story' ? 'bg-white/15 text-white' : 'text-slate-400'
                                        }`}
                                    >
                                        <RectangleVertical size={12} /> 9:16
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setAspect('feed')}
                                        className={`inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-semibold cursor-pointer ${
                                            aspect === 'feed' ? 'bg-white/15 text-white' : 'text-slate-400'
                                        }`}
                                    >
                                        <Square size={12} /> 4:5
                                    </button>
                                </div>

                                <button
                                    type="button"
                                    onClick={togglePrivacy}
                                    className={`h-8 inline-flex items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ${
                                        privacyMode
                                            ? 'border-amber-400/45 bg-amber-500/15 text-amber-300'
                                            : 'border-white/15 bg-black/40 text-slate-300 hover:text-white'
                                    }`}
                                >
                                    {privacyMode ? <EyeOff size={13} /> : <Eye size={13} />}
                                    <span>{privacyMode ? (isEn ? 'Private ON' : 'Privado ON') : isEn ? 'Hide $' : 'Ocultar $'}</span>
                                </button>

                                {aspect === 'story' && (
                                    <button
                                        type="button"
                                        onClick={() => setShowSafeZones((z) => !z)}
                                        className={`h-8 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ${
                                            showSafeZones
                                                ? 'border-rose-400/45 bg-rose-500/15 text-rose-300'
                                                : 'border-white/15 bg-black/40 text-slate-300'
                                        }`}
                                    >
                                        {isEn ? 'Safe zones' : 'Guias IG'}
                                    </button>
                                )}
                            </div>

                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                                        {isEn ? 'Caption with invite link' : 'Legenda com link de convite'}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => handleCopy('caption')}
                                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:text-white cursor-pointer"
                                    >
                                        {copied === 'caption' ? <Check size={12} className="text-[#7AE84E]" /> : <Copy size={12} />}
                                        <span>{copied === 'caption' ? (isEn ? 'Copied' : 'Copiado') : isEn ? 'Copy' : 'Copiar'}</span>
                                    </button>
                                </div>
                                <textarea
                                    readOnly
                                    rows={4}
                                    value={activeCaption}
                                    className="w-full resize-none rounded-xl border border-white/15 bg-black/40 p-2.5 text-xs leading-relaxed text-slate-100 font-mono focus:outline-none"
                                />
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            {/* Centered Distraction-Free Card-Deck Stage */}
            <div className="flex-1 w-full flex flex-col items-center justify-center min-h-0">
                <div className="w-full flex items-center justify-center gap-3 sm:gap-8">
                    <button
                        type="button"
                        onClick={goPrev}
                        disabled={activeIndex === 0}
                        className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300 hover:border-[#5CE038]/50 hover:text-white disabled:opacity-25 transition-colors cursor-pointer z-20"
                        aria-label={isEn ? 'Previous' : 'Anterior'}
                    >
                        <ChevronLeft size={20} />
                    </button>

                    <div className="origin-center [@media(max-height:820px)]:scale-[0.88] [@media(max-height:720px)]:scale-[0.78] [@media(max-height:640px)]:scale-[0.70] pb-4 pr-3 sm:pr-5">
                        <WrappedCardDeck
                            report={report}
                            cardDeck={cardDeck}
                            activeIndex={activeIndex}
                            direction={direction}
                            aspect={aspect}
                            privacyMode={privacyMode}
                            locale={lang}
                            showSafeZones={showSafeZones}
                            onNext={goNext}
                            onPrev={goPrev}
                            onHoldChange={(holding) => {
                                isHoldingRef.current = holding;
                            }}
                        />
                    </div>

                    <button
                        type="button"
                        onClick={goNext}
                        disabled={activeIndex === cardDeck.length - 1}
                        className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300 hover:border-[#5CE038]/50 hover:text-white disabled:opacity-25 transition-colors cursor-pointer z-20"
                        aria-label={isEn ? 'Next' : 'Próximo'}
                    >
                        <ChevronRight size={20} />
                    </button>
                </div>

                <p className="mt-1 text-[11px] font-medium text-slate-400 tracking-wide">
                    {isEn ? 'Swipe card or use arrows' : 'Arrasta a carta ou usa as setas'}
                </p>
            </div>

            {/* Compact Floating Bottom Action Bar */}
            <div className="w-full max-w-md flex flex-col items-center gap-2 z-30 shrink-0">
                <div className="w-full flex flex-wrap items-center justify-center gap-2">
                    <button
                        type="button"
                        onClick={() => handleDownloadCard('active')}
                        disabled={exporting}
                        className="flex-1 min-w-[126px] h-10 inline-flex items-center justify-center gap-2 rounded-full bg-[#5CE038] hover:bg-[#7AE84E] disabled:opacity-60 text-xs sm:text-sm font-bold text-slate-950 transition-all cursor-pointer"
                    >
                        {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                        <span>{isEn ? 'Save PNG' : 'Baixar PNG'}</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleShare}
                        disabled={exporting}
                        className="flex-1 min-w-[126px] h-10 inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 disabled:opacity-60 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
                    >
                        <Share2 size={15} className="text-[#7AE84E]" />
                        <span>{isEn ? 'Share' : 'Partilhar'}</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => handleDownloadCard('poster')}
                        disabled={exporting}
                        className="h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer"
                        title={isEn ? 'Download Summary Poster' : 'Baixar Resumo Completo'}
                    >
                        <Award size={15} className="text-[#F5B82E]" />
                        <span>{isEn ? 'Poster' : 'Resumo'}</span>
                    </button>
                </div>

                {/* Retention CTAs on Closing Card */}
                <AnimatePresence initial={false}>
                    {activeCard.id === 'closing' && (
                        <motion.div
                            key="closing-ctas"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 8 }}
                            transition={{ duration: 0.28, ease: SMOOTH_EASE }}
                            className="w-full flex flex-wrap items-center justify-center gap-2"
                        >
                            <button
                                type="button"
                                onClick={() => handleCopy('link')}
                                className="inline-flex items-center gap-2 rounded-full border border-[#5CE038]/40 bg-[#5CE038]/12 hover:bg-[#5CE038]/20 px-4 py-1.5 text-xs font-semibold text-[#7AE84E] cursor-pointer"
                            >
                                <Users size={14} />
                                <span>
                                    {copied === 'link'
                                        ? isEn
                                            ? 'Invite link copied!'
                                            : 'Link copiado!'
                                        : isEn
                                        ? 'Invite friends'
                                        : 'Convidar amigos'}
                                </span>
                            </button>
                            <Link
                                to="/dashboard"
                                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-1.5 text-xs font-semibold text-white"
                            >
                                {isEn ? 'Back to Dashboard' : 'Ir ao Dashboard'}
                            </Link>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* Off-screen clean untransformed export nodes for crisp 3x HD PNG capture */}
            <div
                aria-hidden
                style={{ position: 'fixed', left: '-10000px', top: 0, pointerEvents: 'none' }}
            >
                <WrappedCardCanvas
                    ref={exportCardRef}
                    report={report}
                    cardId={activeCard.id}
                    aspect={aspect}
                    privacyMode={privacyMode}
                    locale={lang}
                />
                <WrappedCardCanvas
                    ref={posterRef}
                    report={report}
                    cardId="poster"
                    aspect={aspect}
                    privacyMode={privacyMode}
                    locale={lang}
                />
            </div>
        </div>
    );
};

export default TradingWrapped;
