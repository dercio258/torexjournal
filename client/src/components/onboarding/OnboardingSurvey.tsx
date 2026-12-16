import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ArrowRight,
    BellRing,
    Check,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    DollarSign,
    Globe,
    Layers,
    Rocket,
    ShieldCheck,
    Sparkles,
    Target,
    TrendingUp,
    Users,
    X,
} from 'lucide-react';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { getLocalPushStatus, subscribeUserToPush } from '../../lib/pwaManager';
import { PLATFORM_OVERVIEW_MODULES, WORKSPACE_GUIDE_CHECKLIST } from './guideCatalog';

interface OnboardingSurveyProps {
    onComplete: () => void;
    replayMode?: boolean;
    onClose?: () => void;
}

type AnswersState = {
    experience: string;
    entity: string;
    market: string;
    goal: string;
    preferredBroker: string;
    tradingSession: string;
    riskPerTrade: string;
    dailyLossLimit: string;
    volume: string;
    discipline: string;
    referral: string;
};

const DRAFT_STORAGE_KEY = 'torex_onboarding_draft_v2';

const DEFAULT_ANSWERS: AnswersState = {
    experience: '',
    entity: '',
    market: '',
    goal: '',
    preferredBroker: '',
    tradingSession: '',
    riskPerTrade: '',
    dailyLossLimit: '',
    volume: '',
    discipline: '',
    referral: '',
};

const TOTAL_PHASES = 5;

export const OnboardingSurvey: React.FC<OnboardingSurveyProps> = ({
    onComplete,
    replayMode = false,
    onClose,
}) => {
    const { user, updateUser } = useAuth();
    const { locale } = useLocale();
    const isEn = locale === 'en';

    const [phase, setPhase] = useState(0);
    const [activeOverviewIdx, setActiveOverviewIdx] = useState(0);
    const [answers, setAnswers] = useState<AnswersState>(() => {
        try {
            const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
            if (raw) return { ...DEFAULT_ANSWERS, ...JSON.parse(raw) };
        } catch {
            // ignore
        }
        return DEFAULT_ANSWERS;
    });
    const [isSaving, setIsSaving] = useState(false);
    const [saveHint, setSaveHint] = useState<string | null>(null);
    const [pushReady, setPushReady] = useState(false);
    const [busyPush, setBusyPush] = useState(false);

    // Hydrate saved progress from backend when opening (especially helpful across devices or replay mode)
    useEffect(() => {
        let mounted = true;
        api.get('/auth/onboarding/progress')
            .then((res) => {
                if (!mounted || !res.data) return;
                const saved = res.data.surveyAnswers || {};
                setAnswers((prev) => ({
                    ...prev,
                    ...saved,
                    dailyLossLimit:
                        res.data.dailyLossLimit !== null && res.data.dailyLossLimit !== undefined
                            ? String(res.data.dailyLossLimit)
                            : saved.dailyLossLimit
                              ? String(saved.dailyLossLimit)
                              : prev.dailyLossLimit,
                }));
            })
            .catch(() => {});

        void getLocalPushStatus().then((st) => {
            if (mounted) setPushReady(st.subscribed);
        });

        return () => {
            mounted = false;
        };
    }, []);

    // Persist draft locally immediately
    useEffect(() => {
        try {
            window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(answers));
        } catch {
            // ignore
        }
    }, [answers]);

    const setField = <K extends keyof AnswersState>(field: K, value: AnswersState[K]) => {
        setAnswers((prev) => ({ ...prev, [field]: value }));
    };

    const buildPayload = (markCompleted: boolean) => {
        const parsedLimit = Number(String(answers.dailyLossLimit || '').replace(',', '.'));
        const payload: Record<string, any> = {
            preferredLocale: isEn ? 'en' : 'pt',
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || undefined,
            lastPhase: phase,
            ...(answers.experience ? { experience: answers.experience } : {}),
            ...(answers.entity ? { entity: answers.entity } : {}),
            ...(answers.market ? { market: answers.market } : {}),
            ...(answers.goal ? { goal: answers.goal } : {}),
            ...(answers.preferredBroker ? { preferredBroker: answers.preferredBroker } : {}),
            ...(answers.tradingSession ? { tradingSession: answers.tradingSession } : {}),
            ...(answers.riskPerTrade ? { riskPerTrade: answers.riskPerTrade } : {}),
            ...(answers.volume ? { volume: answers.volume } : {}),
            ...(answers.discipline ? { discipline: answers.discipline } : {}),
            ...(answers.referral ? { referral: answers.referral } : {}),
            ...(Number.isFinite(parsedLimit) && parsedLimit > 0
                ? { dailyLossLimit: parsedLimit }
                : {}),
        };
        if (markCompleted) {
            payload.guideCompleted = true;
            payload.completedChecklistIds = ['profile_setup'];
        }
        return payload;
    };

    const syncDraftStepToServer = async () => {
        try {
            await api.patch('/auth/onboarding/progress', buildPayload(false));
            setSaveHint(isEn ? 'Progress saved automatically' : 'Progresso guardado automaticamente');
            window.setTimeout(() => setSaveHint(null), 2200);
        } catch {
            // keep local draft safely
        }
    };

    const handleNext = async () => {
        if (phase === 1 || phase === 2) {
            void syncDraftStepToServer();
        }
        setPhase((p) => Math.min(TOTAL_PHASES - 1, p + 1));
    };

    const handleEnablePushInGuide = async () => {
        setBusyPush(true);
        const res = await subscribeUserToPush({
            locale: isEn ? 'en' : 'pt',
            sendWelcome: true,
        });
        setBusyPush(false);
        if (res.ok) setPushReady(true);
    };

    const handleFinish = async () => {
        setIsSaving(true);
        try {
            const payload = buildPayload(true);
            await api.post('/auth/onboarding', payload);
            try {
                window.localStorage.removeItem(DRAFT_STORAGE_KEY);
            } catch {
                // ignore
            }
            updateUser({ onboardingCompleted: true });
            onComplete();
            if (onClose) onClose();
        } catch {
            alert(
                isEn
                    ? 'Could not save your setup right now. Please try again.'
                    : 'Não foi possível guardar a configuração agora. Tente novamente.',
            );
        } finally {
            setIsSaving(false);
        }
    };

    const canAdvancePhase1 = Boolean(answers.experience && answers.market && answers.goal);
    const canAdvancePhase2 = Boolean(answers.preferredBroker && answers.discipline);
    const progressPct = ((phase + 1) / TOTAL_PHASES) * 100;
    const activeOverview = PLATFORM_OVERVIEW_MODULES[activeOverviewIdx];
    const OverviewIcon = activeOverview.icon;

    const phaseTitles = isEn
        ? [
              'Platform Welcome & Overview',
              'Your Trader Profile',
              'Broker, Risk & Guardrails',
              'Step-by-Step Beginner Guide',
              'Your Tailored Action Plan',
          ]
        : [
              'Apresentação Inicial da Plataforma',
              'Perfil do Trader & Mercado',
              'Corretora, Sessão & Proteção de Risco',
              'Guia Prático por Etapas',
              'Resumo Guardado & Plano de Início',
          ];

    const firstName = String(user?.name || user?.username || 'Trader').split(' ')[0];

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-canvas/90 backdrop-blur-xl p-3 sm:p-6 overflow-y-auto">
            <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className="w-full max-w-4xl bg-surface border border-line-strong rounded-3xl shadow-2xl overflow-hidden relative my-auto"
            >
                {/* Top animated progress bar */}
                <div className="h-1.5 w-full bg-surface-2">
                    <motion.div
                        className="h-full bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-500"
                        animate={{ width: `${progressPct}%` }}
                        transition={{ duration: 0.35 }}
                    />
                </div>

                <div className="p-5 sm:p-8 lg:p-10 space-y-6">
                    {/* Header bar */}
                    <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-accent-fg">
                                    <Sparkles size={11} />
                                    {isEn
                                        ? `Stage ${phase + 1} of ${TOTAL_PHASES}`
                                        : `Etapa ${phase + 1} de ${TOTAL_PHASES}`}
                                </span>
                                {saveHint && (
                                    <span className="text-[11px] font-medium text-emerald-400">
                                        ✓ {saveHint}
                                    </span>
                                )}
                            </div>
                            <h1 className="text-xl sm:text-2xl font-extrabold text-fg">
                                {phaseTitles[phase]}
                            </h1>
                        </div>

                        <div className="flex items-center gap-2">
                            {phase > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setPhase((p) => Math.max(0, p - 1))}
                                    className="inline-flex items-center gap-1 rounded-xl border border-line bg-canvas-subtle px-3 py-1.5 text-xs font-semibold text-fg-muted hover:text-fg cursor-pointer"
                                >
                                    <ChevronLeft size={15} />
                                    {isEn ? 'Back' : 'Voltar'}
                                </button>
                            )}
                            {replayMode && onClose && (
                                <button
                                    type="button"
                                    onClick={onClose}
                                    aria-label={isEn ? 'Close guide' : 'Fechar guia'}
                                    className="rounded-xl p-2 text-fg-subtle hover:bg-surface-2 hover:text-fg cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Phase Content */}
                    <AnimatePresence mode="wait">
                        {phase === 0 && (
                            <motion.div
                                key="phase-0"
                                initial={{ opacity: 0, x: 16 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -16 }}
                                className="space-y-5"
                            >
                                <div className="rounded-2xl border border-line bg-canvas-subtle p-4 sm:p-5 space-y-1.5">
                                    <h2 className="text-sm sm:text-base font-bold text-fg">
                                        {isEn
                                            ? `Welcome to Torex Journal, ${firstName}!`
                                            : `Bem-vindo(a) ao Torex Journal, ${firstName}!`}
                                    </h2>
                                    <p className="text-xs sm:text-sm text-fg-muted leading-relaxed">
                                        {isEn
                                            ? 'In the next 60 seconds, explore what each module does and configure your trading workspace so everything fits your strategy from day one.'
                                            : 'Nos próximos 60 segundos, veja como cada área da plataforma funciona e personalize o seu perfil de risco, corretora e guia de início para começar sem dúvidas.'}
                                    </p>
                                </div>

                                {/* Interactive Module Explorer Tabs */}
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                                    <div className="lg:col-span-5 space-y-2">
                                        {PLATFORM_OVERVIEW_MODULES.map((mod, idx) => {
                                            const ModIcon = mod.icon;
                                            const copy = isEn ? mod.en : mod.pt;
                                            const selected = idx === activeOverviewIdx;
                                            return (
                                                <button
                                                    key={mod.id}
                                                    type="button"
                                                    onClick={() => setActiveOverviewIdx(idx)}
                                                    className={`w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-all cursor-pointer ${
                                                        selected
                                                            ? 'border-accent bg-accent/10 text-fg shadow-sm'
                                                            : 'border-line bg-canvas-subtle text-fg-muted hover:border-line-strong hover:text-fg'
                                                    }`}
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <ModIcon
                                                            size={18}
                                                            className={`${mod.accent} shrink-0`}
                                                        />
                                                        <div className="min-w-0">
                                                            <div className="text-xs font-bold truncate">
                                                                {copy.title}
                                                            </div>
                                                            <div className="text-[10.5px] text-fg-subtle">
                                                                {copy.badge}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <ChevronRight size={15} className="shrink-0 opacity-60" />
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <div className="lg:col-span-7 rounded-2xl border border-line-strong bg-gradient-to-br from-canvas-subtle via-surface to-accent/5 p-5 sm:p-6 flex flex-col justify-between space-y-4">
                                        <div className="space-y-3">
                                            <div className="flex items-center gap-2.5">
                                                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface">
                                                    <OverviewIcon
                                                        size={20}
                                                        className={activeOverview.accent}
                                                    />
                                                </div>
                                                <div>
                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-accent-fg">
                                                        {(isEn ? activeOverview.en : activeOverview.pt).badge}
                                                    </span>
                                                    <h3 className="text-base font-bold text-fg">
                                                        {(isEn ? activeOverview.en : activeOverview.pt).title}
                                                    </h3>
                                                </div>
                                            </div>

                                            <p className="text-xs sm:text-sm text-fg-muted leading-relaxed">
                                                {(isEn ? activeOverview.en : activeOverview.pt).summary}
                                            </p>

                                            <div className="rounded-xl border border-line bg-surface p-3.5 space-y-1">
                                                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                                                    {isEn ? 'Why beginners love this' : 'Por que faz diferença'}
                                                </div>
                                                <p className="text-xs text-fg-muted leading-relaxed">
                                                    {(isEn ? activeOverview.en : activeOverview.pt).whyItMatters}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="rounded-xl border border-accent/25 bg-accent/10 px-3.5 py-2.5 text-xs text-accent-fg font-medium">
                                            💡 {(isEn ? activeOverview.en : activeOverview.pt).quickTip}
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        )}

                        {phase === 1 && (
                            <motion.div
                                key="phase-1"
                                initial={{ opacity: 0, x: 16 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -16 }}
                                className="space-y-5"
                            >
                                {/* Experience */}
                                <div className="space-y-2">
                                    <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-fg-muted">
                                        <TrendingUp size={14} className="text-accent-fg" />
                                        {isEn ? '1. Trading Experience *' : '1. Experiência de Mercado *'}
                                    </label>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                        {[
                                            { value: 'beginner', label: isEn ? 'Beginner (< 1 yr)' : 'Iniciante (< 1 ano)' },
                                            { value: 'intermediate', label: isEn ? 'Intermediate (1–3 yrs)' : 'Intermediário (1–3 anos)' },
                                            { value: 'advanced', label: isEn ? 'Advanced (3–5 yrs)' : 'Avançado (3–5 anos)' },
                                            { value: 'pro', label: isEn ? 'Pro / Desk (5+ yrs)' : 'Profissional (5+ anos)' },
                                        ].map((opt) => (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                onClick={() => setField('experience', opt.value)}
                                                className={`rounded-xl border px-3.5 py-3 text-xs font-semibold text-left transition-all cursor-pointer ${
                                                    answers.experience === opt.value
                                                        ? 'border-accent bg-accent/15 text-fg'
                                                        : 'border-line bg-canvas-subtle text-fg-muted hover:border-line-strong'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Primary Market */}
                                <div className="space-y-2">
                                    <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-fg-muted">
                                        <Globe size={14} className="text-sky-400" />
                                        {isEn ? '2. Primary Market *' : '2. Mercado Principal *'}
                                    </label>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                        {[
                                            { value: 'forex', label: isEn ? 'Forex & Gold' : 'Forex & Ouro' },
                                            { value: 'synthetic', label: isEn ? 'Synthetics / Deriv' : 'Sintéticos / Deriv' },
                                            { value: 'indices', label: isEn ? 'Indices / Equities' : 'Índices & Ações' },
                                            { value: 'crypto', label: isEn ? 'Crypto Markets' : 'Criptoativos' },
                                        ].map((opt) => (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                onClick={() => setField('market', opt.value)}
                                                className={`rounded-xl border px-3.5 py-3 text-xs font-semibold text-left transition-all cursor-pointer ${
                                                    answers.market === opt.value
                                                        ? 'border-accent bg-accent/15 text-fg'
                                                        : 'border-line bg-canvas-subtle text-fg-muted hover:border-line-strong'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Account Entity + Main Goal */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-fg-muted">
                                            <Users size={14} className="text-emerald-400" />
                                            {isEn ? '3. Account Profile' : '3. Perfil de Capital'}
                                        </label>
                                        <div className="grid grid-cols-2 gap-2.5">
                                            {[
                                                { value: 'individual', label: isEn ? 'Personal Capital' : 'Capital Próprio' },
                                                { value: 'company', label: isEn ? 'Prop Firm / Desk' : 'Prop Firm / Mesa' },
                                            ].map((opt) => (
                                                <button
                                                    key={opt.value}
                                                    type="button"
                                                    onClick={() => setField('entity', opt.value)}
                                                    className={`rounded-xl border px-3.5 py-3 text-xs font-semibold text-left transition-all cursor-pointer ${
                                                        answers.entity === opt.value
                                                            ? 'border-accent bg-accent/15 text-fg'
                                                            : 'border-line bg-canvas-subtle text-fg-muted hover:border-line-strong'
                                                    }`}
                                                >
                                                    {opt.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-fg-muted">
                                            <Target size={14} className="text-amber-400" />
                                            {isEn ? '4. Main Objective *' : '4. Objetivo Principal *'}
                                        </label>
                                        <div className="grid grid-cols-2 gap-2.5">
                                            {[
                                                { value: 'learning', label: isEn ? 'Build Consistency' : 'Consistência & Guia' },
                                                { value: 'management', label: isEn ? 'Pass Prop Challenge' : 'Passar Prop Firm' },
                                                { value: 'side_income', label: isEn ? 'Extra Income' : 'Renda Extra' },
                                                { value: 'full_time', label: isEn ? 'Full-Time Trading' : 'Viver de Trading' },
                                            ].map((opt) => (
                                                <button
                                                    key={opt.value}
                                                    type="button"
                                                    onClick={() => setField('goal', opt.value)}
                                                    className={`rounded-xl border px-3.5 py-3 text-xs font-semibold text-left transition-all cursor-pointer ${
                                                        answers.goal === opt.value
                                                            ? 'border-accent bg-accent/15 text-fg'
                                                            : 'border-line bg-canvas-subtle text-fg-muted hover:border-line-strong'
                                                    }`}
                                                >
                                                    {opt.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        )}

                        {phase === 2 && (
                            <motion.div
                                key="phase-2"
                                initial={{ opacity: 0, x: 16 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -16 }}
                                className="space-y-5"
                            >
                                {/* Broker + Session */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-fg-muted">
                                            <Layers size={14} className="text-sky-400" />
                                            {isEn ? '1. How will you sync trades? *' : '1. Plataforma / Corretora Principal *'}
                                        </label>
                                        <div className="grid grid-cols-2 gap-2">
                                            {[
                                                { value: 'mt5', label: 'MetaTrader 5 (MT5)' },
                                                { value: 'deriv', label: 'Deriv / Sintéticos' },
                                                { value: 'prop_firm', label: 'Prop Firm (FTMO/Funding)' },
                                                { value: 'manual_csv', label: isEn ? 'CSV / Manual' : 'CSV / Manual' },
                                            ].map((opt) => (
                                                <button
                                                    key={opt.value}
                                                    type="button"
                                                    onClick={() => setField('preferredBroker', opt.value)}
                                                    className={`rounded-xl border px-3 py-2.5 text-xs font-semibold text-left transition-all cursor-pointer ${
                                                        answers.preferredBroker === opt.value
                                                            ? 'border-accent bg-accent/15 text-fg'
                                                            : 'border-line bg-canvas-subtle text-fg-muted hover:border-line-strong'
                                                    }`}
                                                >
                                                    {opt.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-fg-muted">
                                            <DollarSign size={14} className="text-emerald-400" />
                                            {isEn ? '2. Risk per Trade & Daily Loss Limit (USD)' : '2. Risco por Trade & Limite Diário (USD)'}
                                        </label>
                                        <div className="grid grid-cols-4 gap-2">
                                            {['0.5%', '1%', '2%', '3%+'].map((rp) => (
                                                <button
                                                    key={rp}
                                                    type="button"
                                                    onClick={() => setField('riskPerTrade', rp)}
                                                    className={`rounded-xl border py-2 text-xs font-bold text-center transition-all cursor-pointer ${
                                                        answers.riskPerTrade === rp
                                                            ? 'border-accent bg-accent/15 text-fg'
                                                            : 'border-line bg-canvas-subtle text-fg-muted hover:border-line-strong'
                                                    }`}
                                                >
                                                    {rp}
                                                </button>
                                            ))}
                                        </div>
                                        <input
                                            type="number"
                                            min={0}
                                            step="1"
                                            placeholder={
                                                isEn
                                                    ? 'Optional daily max loss in USD (e.g. 50)'
                                                    : 'Limite máximo de perda diária em USD (ex: 50)'
                                            }
                                            value={answers.dailyLossLimit}
                                            onChange={(e) => setField('dailyLossLimit', e.target.value)}
                                            className="w-full rounded-xl border border-line bg-canvas-subtle px-3.5 py-2 text-xs text-fg focus:outline-none focus:border-accent"
                                        />
                                    </div>
                                </div>

                                {/* Discipline & Discovery */}
                                <div className="space-y-2">
                                    <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-fg-muted">
                                        <ShieldCheck size={14} className="text-amber-400" />
                                        {isEn ? '3. Current Risk Discipline Level *' : '3. Nível Atual de Disciplina *'}
                                    </label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        {[
                                            { value: 'no_plan', label: isEn ? 'Still building my trading plan' : 'Estou a construir o meu plano agora' },
                                            { value: 'struggling', label: isEn ? 'Sometimes suffer from Tilt / overtrading' : 'Às vezes perco o controlo após perdas (Tilt)' },
                                            { value: 'improving', label: isEn ? 'Good days, occasional rule slips' : 'Sigo quase tudo, mas saio do plano às vezes' },
                                            { value: 'disciplined', label: isEn ? 'Strictly follow stops & limits' : 'Sigo o plano e os stops à risca' },
                                        ].map((opt) => (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                onClick={() => setField('discipline', opt.value)}
                                                className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold text-left transition-all cursor-pointer ${
                                                    answers.discipline === opt.value
                                                        ? 'border-accent bg-accent/15 text-fg'
                                                        : 'border-line bg-canvas-subtle text-fg-muted hover:border-line-strong'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <label className="block space-y-1.5 text-xs">
                                        <span className="font-bold uppercase tracking-wider text-fg-muted">
                                            {isEn ? 'Preferred Session' : 'Sessão Preferida'}
                                        </span>
                                        <select
                                            value={answers.tradingSession}
                                            onChange={(e) => setField('tradingSession', e.target.value)}
                                            className="w-full rounded-xl border border-line bg-canvas-subtle px-3 py-2 text-xs text-fg"
                                        >
                                            <option value="">{isEn ? 'Select session (optional)' : 'Selecione a sessão (opcional)'}</option>
                                            <option value="london">{isEn ? 'London' : 'Londres'}</option>
                                            <option value="new_york">{isEn ? 'New York' : 'Nova Iorque'}</option>
                                            <option value="overlap">{isEn ? 'London + NY Overlap' : 'Abertura Londres + NY'}</option>
                                            <option value="asia">{isEn ? 'Asian Session / 24h' : 'Ásia / Sintéticos 24h'}</option>
                                        </select>
                                    </label>
                                    <label className="block space-y-1.5 text-xs">
                                        <span className="font-bold uppercase tracking-wider text-fg-muted">
                                            {isEn ? 'How did you find Torex?' : 'Como conheceu o Torex?'}
                                        </span>
                                        <select
                                            value={answers.referral}
                                            onChange={(e) => setField('referral', e.target.value)}
                                            className="w-full rounded-xl border border-line bg-canvas-subtle px-3 py-2 text-xs text-fg"
                                        >
                                            <option value="">{isEn ? 'Select channel (optional)' : 'Selecione (opcional)'}</option>
                                            <option value="social">Instagram / Social Media</option>
                                            <option value="youtube">YouTube</option>
                                            <option value="friend">{isEn ? 'Friend / Mentor' : 'Indicação / Mentor'}</option>
                                            <option value="search">Google Search</option>
                                            <option value="other">{isEn ? 'Other' : 'Outro'}</option>
                                        </select>
                                    </label>
                                </div>
                            </motion.div>
                        )}

                        {phase === 3 && (
                            <motion.div
                                key="phase-3"
                                initial={{ opacity: 0, x: 16 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -16 }}
                                className="space-y-4"
                            >
                                <p className="text-xs sm:text-sm text-fg-muted leading-relaxed">
                                    {isEn
                                        ? 'Follow this simple 6-step roadmap during your first week. This guide stays available anytime from your left sidebar under "Beginner Guide".'
                                        : 'Este é o roteiro prático por etapas para dominar a plataforma na sua primeira semana. Pode reabri-lo a qualquer momento no menu lateral em "Guia Inicial".'}
                                </p>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {WORKSPACE_GUIDE_CHECKLIST.map((item) => {
                                        const copy = isEn ? item.en : item.pt;
                                        return (
                                            <div
                                                key={item.id}
                                                className="rounded-2xl border border-line bg-canvas-subtle p-4 space-y-1.5"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-accent-fg">
                                                        {copy.step}
                                                    </span>
                                                    {item.action === 'enable_push' && (
                                                        <button
                                                            type="button"
                                                            disabled={busyPush || pushReady}
                                                            onClick={handleEnablePushInGuide}
                                                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-bold cursor-pointer ${
                                                                pushReady
                                                                    ? 'bg-emerald-500/15 text-emerald-400'
                                                                    : 'bg-accent text-accent-on hover:bg-accent-hover'
                                                            }`}
                                                        >
                                                            <BellRing size={11} />
                                                            {pushReady
                                                                ? isEn
                                                                    ? 'Active'
                                                                    : 'Ativas'
                                                                : busyPush
                                                                  ? '...'
                                                                  : isEn
                                                                    ? 'Enable Push'
                                                                    : 'Ativar Push'}
                                                        </button>
                                                    )}
                                                </div>
                                                <h3 className="text-xs sm:text-sm font-bold text-fg">
                                                    {copy.title}
                                                </h3>
                                                <p className="text-[11.5px] text-fg-muted leading-relaxed">
                                                    {copy.description}
                                                </p>
                                            </div>
                                        );
                                    })}
                                </div>
                            </motion.div>
                        )}

                        {phase === 4 && (
                            <motion.div
                                key="phase-4"
                                initial={{ opacity: 0, x: 16 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -16 }}
                                className="space-y-5"
                            >
                                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 flex items-start gap-3">
                                    <CheckCircle2 size={22} className="text-emerald-400 shrink-0 mt-0.5" />
                                    <div className="space-y-1">
                                        <h2 className="text-sm sm:text-base font-bold text-fg">
                                            {isEn
                                                ? 'Your personalized workspace & beginner plan are ready'
                                                : 'O seu perfil operacional e guia inicial estão prontos'}
                                        </h2>
                                        <p className="text-xs text-fg-muted">
                                            {isEn
                                                ? 'Saving will store your preferences, risk limit, and checklist in your account.'
                                                : 'Ao concluir, guardamos as suas preferências, limite diário e checklist inicial diretamente na sua conta.'}
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                    {[
                                        {
                                            label: isEn ? 'Experience' : 'Experiência',
                                            value: answers.experience || '—',
                                        },
                                        {
                                            label: isEn ? 'Market' : 'Mercado',
                                            value: answers.market || '—',
                                        },
                                        {
                                            label: isEn ? 'Broker' : 'Corretora',
                                            value: answers.preferredBroker || '—',
                                        },
                                        {
                                            label: isEn ? 'Daily Loss Cap' : 'Limite Diário',
                                            value: answers.dailyLossLimit
                                                ? `$${answers.dailyLossLimit} USD`
                                                : isEn
                                                  ? 'Custom'
                                                  : 'Opcional',
                                        },
                                    ].map((card) => (
                                        <div
                                            key={card.label}
                                            className="rounded-2xl border border-line bg-canvas-subtle p-3.5"
                                        >
                                            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-fg-subtle">
                                                {card.label}
                                            </div>
                                            <div className="mt-1 text-sm font-bold text-fg uppercase truncate">
                                                {card.value}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="rounded-2xl border border-line bg-canvas-subtle p-4 space-y-2">
                                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent-fg">
                                        <Rocket size={14} />
                                        {isEn ? 'Recommended Next Actions' : 'Primeiros Passos Recomendados Hoje'}
                                    </div>
                                    <ul className="space-y-1.5 text-xs text-fg-muted">
                                        <li className="flex items-center gap-2">
                                            <Check size={14} className="text-emerald-400 shrink-0" />
                                            <span>
                                                {answers.preferredBroker === 'deriv'
                                                    ? isEn
                                                        ? 'Connect your Deriv account in Add Trades -> Deriv Sync.'
                                                        : 'Conecte a sua conta Deriv em Adicionar Operações -> Sincronização Deriv.'
                                                    : isEn
                                                      ? 'Link MT5 or import a CSV statement inside Add Trades.'
                                                      : 'Conecte o seu MT5 ou importe o 1.º extrato CSV em Adicionar Operações.'}
                                            </span>
                                        </li>
                                        <li className="flex items-center gap-2">
                                            <Check size={14} className="text-emerald-400 shrink-0" />
                                            <span>
                                                {isEn
                                                    ? 'Keep the "Beginner Guide" in the sidebar open whenever you want a quick walkthrough.'
                                                    : 'Consulte o botão "Guia Inicial" no menu lateral sempre que precisar de rever cada etapa.'}
                                            </span>
                                        </li>
                                    </ul>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Footer Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-line">
                        <div className="flex items-center gap-1.5">
                            {Array.from({ length: TOTAL_PHASES }).map((_, idx) => (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => {
                                        if (idx <= phase) setPhase(idx);
                                    }}
                                    aria-label={`Phase ${idx + 1}`}
                                    className={`h-1.5 rounded-full transition-all ${
                                        idx === phase
                                            ? 'w-8 bg-accent'
                                            : idx < phase
                                              ? 'w-4 bg-emerald-500/60 cursor-pointer'
                                              : 'w-3 bg-surface-2'
                                    }`}
                                />
                            ))}
                        </div>

                        {phase < TOTAL_PHASES - 1 ? (
                            <button
                                type="button"
                                disabled={
                                    (phase === 1 && !canAdvancePhase1) ||
                                    (phase === 2 && !canAdvancePhase2)
                                }
                                onClick={handleNext}
                                className="inline-flex items-center gap-2 rounded-2xl bg-accent px-6 py-2.5 text-xs sm:text-sm font-bold text-accent-on hover:bg-accent-hover disabled:opacity-45 cursor-pointer transition-all"
                            >
                                {isEn ? 'Continue' : 'Continuar'}
                                <ArrowRight size={16} />
                            </button>
                        ) : (
                            <button
                                type="button"
                                disabled={isSaving}
                                onClick={handleFinish}
                                className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-7 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer shadow-lg shadow-emerald-600/20 transition-all"
                            >
                                {isSaving
                                    ? isEn
                                        ? 'Saving...'
                                        : 'A guardar...'
                                    : isEn
                                      ? 'Finish & Enter Platform'
                                      : 'Concluir & Entrar na Plataforma'}
                                <Sparkles size={16} />
                            </button>
                        )}
                    </div>
                </div>
            </motion.div>
        </div>
    );
};
