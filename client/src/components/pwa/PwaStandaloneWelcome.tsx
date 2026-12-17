import React, { useEffect, useState } from 'react';
import {
    ArrowRight,
    BellRing,
    BookOpenCheck,
    CheckCircle2,
    FileSpreadsheet,
    Sparkles,
    TrendingUp,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import {
    getLocalPushStatus,
    markStandaloneWelcomeSeen,
    subscribeUserToPush,
} from '../../lib/pwaManager';

interface CandleSpec {
    x: number;
    open: number;
    close: number;
    high: number;
    low: number;
}

const OHLC_SERIES: CandleSpec[] = [
    { x: 60, open: 260, close: 230, high: 215, low: 280 },
    { x: 115, open: 230, close: 252, high: 220, low: 266 },
    { x: 170, open: 252, close: 210, high: 196, low: 262 },
    { x: 225, open: 210, close: 178, high: 164, low: 224 },
    { x: 280, open: 178, close: 196, high: 165, low: 208 },
    { x: 335, open: 196, close: 156, high: 142, low: 206 },
    { x: 390, open: 156, close: 174, high: 148, low: 186 },
    { x: 445, open: 174, close: 132, high: 120, low: 182 },
    { x: 500, open: 132, close: 150, high: 118, low: 162 },
    { x: 555, open: 150, close: 108, high: 96, low: 158 },
    { x: 610, open: 108, close: 88, high: 74, low: 118 },
    { x: 665, open: 88, close: 114, high: 80, low: 126 },
    { x: 720, open: 114, close: 76, high: 62, low: 122 },
    { x: 775, open: 76, close: 52, high: 40, low: 86 },
    { x: 830, open: 52, close: 70, high: 42, low: 82 },
    { x: 885, open: 70, close: 38, high: 26, low: 78 },
    { x: 940, open: 38, close: 20, high: 10, low: 48 },
];

const CandlestickSvgBackdrop: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
    const maPath = OHLC_SERIES.map((c, idx) => {
        const midY = (c.open + c.close) / 2 - 6;
        return `${idx === 0 ? 'M' : 'L'} ${c.x} ${midY}`;
    }).join(' ');

    return (
        <svg
            viewBox="0 0 1000 320"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
            className="h-full w-full opacity-45"
        >
            <defs>
                <linearGradient id="pwa-ma-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.2" />
                    <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.7" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.9" />
                </linearGradient>
                <pattern id="pwa-grid-pattern" width="50" height="40" patternUnits="userSpaceOnUse">
                    <path d="M 50 0 L 0 0 0 40" fill="none" stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
                </pattern>
            </defs>
            <rect width="1000" height="320" fill="url(#pwa-grid-pattern)" />
            <path d={maPath} fill="none" stroke="url(#pwa-ma-grad)" strokeWidth="2.5" strokeLinecap="round" />
            <g className={reducedMotion ? '' : 'animate-pulse'} style={{ animationDuration: '5s' }}>
                {OHLC_SERIES.map((c) => {
                    const isBull = c.close < c.open;
                    const top = Math.min(c.open, c.close);
                    const height = Math.max(6, Math.abs(c.close - c.open));
                    const fill = isBull ? '#10b981' : '#f43f5e';
                    const wick = isBull ? '#6ee7b7' : '#fda4af';
                    return (
                        <g key={c.x}>
                            <line x1={c.x} y1={c.high} x2={c.x} y2={c.low} stroke={wick} strokeWidth="2" strokeOpacity="0.75" />
                            <rect
                                x={c.x - 10}
                                y={top}
                                width="20"
                                height={height}
                                rx="3"
                                fill={fill}
                                fillOpacity="0.82"
                            />
                        </g>
                    );
                })}
            </g>
        </svg>
    );
};

interface PwaStandaloneWelcomeProps {
    onContinue?: () => void;
}

export const PwaStandaloneWelcome: React.FC<PwaStandaloneWelcomeProps> = ({ onContinue }) => {
    const { locale } = useLocale();
    const { token } = useAuth();
    const navigate = useNavigate();
    const isEn = locale === 'en';

    const [reducedMotion, setReducedMotion] = useState(false);
    const [pushActive, setPushActive] = useState(false);
    const [pushBusy, setPushBusy] = useState(false);
    const [pushMessage, setPushMessage] = useState<string | null>(null);

    useEffect(() => {
        if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
            setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        }
        void getLocalPushStatus().then((s) => setPushActive(s.subscribed));
    }, []);

    const handleEnablePush = async () => {
        if (!token) {
            markStandaloneWelcomeSeen();
            navigate('/login?next=/dashboard');
            return;
        }
        setPushBusy(true);
        setPushMessage(null);
        const res = await subscribeUserToPush({
            locale: isEn ? 'en' : 'pt',
            sendWelcome: true,
        });
        setPushBusy(false);
        if (res.ok) {
            setPushActive(true);
            setPushMessage(
                isEn
                    ? 'Smart notifications enabled! Check your notification tray for confirmation.'
                    : 'Notificações inteligentes ativadas com sucesso!',
            );
        } else {
            setPushMessage(
                isEn
                    ? 'Please allow browser notifications to receive trade & journal reminders.'
                    : 'Autorize as notificações no pedido do sistema para receber alertas sobre suas trades.',
            );
        }
    };

    const handleEnterApp = () => {
        markStandaloneWelcomeSeen();
        if (onContinue) {
            onContinue();
            return;
        }
        navigate(token ? '/dashboard' : '/login', { replace: true });
    };

    return (
        <div className="fixed inset-0 z-[100] flex min-h-screen flex-col justify-between overflow-y-auto bg-[#060b16] text-slate-100">
            {/* Zero-WebGL SVG Candlestick Backdrop */}
            <div className="pointer-events-none fixed inset-0 overflow-hidden">
                <div
                    className="absolute inset-0 opacity-65"
                    style={{
                        background:
                            'radial-gradient(circle at 22% 20%, rgba(16, 185, 129, 0.22), transparent 45%), radial-gradient(circle at 80% 75%, rgba(56, 189, 248, 0.16), transparent 50%), linear-gradient(180deg, #060b16 0%, #091122 100%)',
                    }}
                />
                <div className="absolute inset-0 flex items-center justify-center">
                    <CandlestickSvgBackdrop reducedMotion={reducedMotion} />
                </div>
            </div>

            {/* Content Layer */}
            <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 py-10 sm:px-8">
                <div className="rounded-3xl border border-white/10 bg-[#0b1324]/75 p-6 sm:p-8 shadow-2xl backdrop-blur-xl">
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        <Sparkles size={13} />
                        <span>{isEn ? 'Torex Journal App · Ready' : 'Torex Journal App · Terminal 3D'}</span>
                    </div>

                    <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight">
                        {isEn
                            ? 'Precision journaling & live execution clarity in your pocket.'
                            : 'Seu terminal de execução, diário e edge quantitativo — agora no app.'}
                    </h1>

                    <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                        {isEn
                            ? 'Operate online or log setups completely offline. Enable smart push alerts below so Torex reminds you to reflect in 2 minutes whenever trades sync.'
                            : 'Registe o diário mesmo offline, analise operações em cache e baixe relatórios completos. Ative as notificações para receber incentivos inteligentes logo após importar novas operações.'}
                    </p>

                    <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                            <BookOpenCheck size={17} className="text-emerald-400" />
                            <h2 className="mt-2 text-xs font-bold text-white">
                                {isEn ? 'Offline Journal' : 'Diário Offline'}
                            </h2>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                                {isEn ? 'Log psychology & setups without Wi-Fi.' : 'Registe emoções em 2 min mesmo offline.'}
                            </p>
                        </div>
                        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                            <TrendingUp size={17} className="text-sky-400" />
                            <h2 className="mt-2 text-xs font-bold text-white">
                                {isEn ? '20+ Broker Sync' : '+20 Corretoras'}
                            </h2>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                                {isEn ? 'MT5, Deriv & transparent audit trail.' : 'Operações auditadas com transparência.'}
                            </p>
                        </div>
                        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                            <FileSpreadsheet size={17} className="text-emerald-400" />
                            <h2 className="mt-2 text-xs font-bold text-white">
                                {isEn ? 'Advanced Reports' : 'Relatórios Avançados'}
                            </h2>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                                {isEn ? 'Export PDF/CSV analytics anywhere.' : 'Exporte detalhes profundos em PDF/CSV.'}
                            </p>
                        </div>
                    </div>

                    {/* Incentivo principal de Push Notifications */}
                    <div className="mt-6 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-start gap-3">
                                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
                                    {pushActive ? <CheckCircle2 size={18} /> : <BellRing size={18} />}
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-white">
                                        {pushActive
                                            ? isEn
                                                ? 'Push notifications are active!'
                                                : 'Notificações Push já estão ativas!'
                                            : isEn
                                              ? 'Activate Smart Push Alerts (Recommended)'
                                              : 'Ative as Notificações Push (Recomendado)'}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-slate-300">
                                        {isEn
                                            ? 'Zero spam: objective reminders after trade imports, edge curiosities, and community room activity.'
                                            : 'Zero excesso: apenas avisos claros pós-importação, curiosidades dos seus dados e salas da comunidade.'}
                                    </p>
                                </div>
                            </div>

                            {!pushActive && (
                                <button
                                    type="button"
                                    onClick={handleEnablePush}
                                    disabled={pushBusy}
                                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg transition-all hover:bg-emerald-400 active:scale-95 disabled:opacity-60 cursor-pointer"
                                >
                                    <BellRing size={14} />
                                    {pushBusy
                                        ? isEn
                                            ? 'Enabling...'
                                            : 'Ativando...'
                                        : isEn
                                          ? 'Enable Alerts'
                                          : 'Ativar Notificações'}
                                </button>
                            )}
                        </div>
                        {pushMessage && (
                            <p className="mt-2.5 text-xs font-semibold text-emerald-300">{pushMessage}</p>
                        )}
                    </div>

                    <div className="mt-6 flex items-center justify-end">
                        <button
                            type="button"
                            onClick={handleEnterApp}
                            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-xs font-extrabold text-slate-950 shadow transition-all hover:bg-slate-200 active:scale-[0.98] cursor-pointer"
                        >
                            <span>{isEn ? 'Enter Torex Terminal' : 'Entrar no Torex Terminal'}</span>
                            <ArrowRight size={15} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PwaStandaloneWelcome;
