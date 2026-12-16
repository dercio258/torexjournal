import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Activity,
    Award,
    BarChart3,
    Briefcase,
    Check,
    ChevronLeft,
    ChevronRight,
    Coins,
    Compass,
    Cpu,
    FileSpreadsheet,
    Globe,
    Layers,
    Loader2,
    PlayCircle,
    Search,
    Share2,
    ShieldCheck,
    Sparkles,
    Target,
    TrendingUp,
    Users,
    Wallet,
    X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';

interface OnboardingSurveyProps {
    onComplete: () => void;
    replayMode?: boolean;
    onClose?: () => void;
}

type QuestionField =
    | 'experience'
    | 'market'
    | 'entity'
    | 'goal'
    | 'preferredBroker'
    | 'discipline'
    | 'referral';

type AnswersState = Record<QuestionField, string>;

interface QuestionOption {
    value: string;
    labelPt: string;
    labelEn: string;
    hintPt: string;
    hintEn: string;
    icon: LucideIcon;
}

interface QuestionStep {
    field: QuestionField;
    titlePt: string;
    titleEn: string;
    subtitlePt: string;
    subtitleEn: string;
    options: QuestionOption[];
}

const DRAFT_STORAGE_KEY = 'torex_onboarding_draft_v3';

const DEFAULT_ANSWERS: AnswersState = {
    experience: '',
    market: '',
    entity: '',
    goal: '',
    preferredBroker: '',
    discipline: '',
    referral: '',
};

const QUESTION_STEPS: QuestionStep[] = [
    {
        field: 'experience',
        titlePt: 'Qual é o seu nível de experiência no trading?',
        titleEn: 'What is your trading experience?',
        subtitlePt: 'Escolha a opção que melhor representa a sua trajetória.',
        subtitleEn: 'Choose the option that best matches your journey.',
        options: [
            {
                value: 'beginner',
                labelPt: 'Iniciante (< 1 ano)',
                labelEn: 'Beginner (< 1 yr)',
                hintPt: 'A dar os primeiros passos no mercado',
                hintEn: 'Just getting started in the markets',
                icon: Compass,
            },
            {
                value: 'intermediate',
                labelPt: 'Intermediário (1–3 anos)',
                labelEn: 'Intermediate (1–3 yrs)',
                hintPt: 'Já opero com frequência e quero consistência',
                hintEn: 'Trading regularly and building consistency',
                icon: TrendingUp,
            },
            {
                value: 'advanced',
                labelPt: 'Avançado (3–5 anos)',
                labelEn: 'Advanced (3–5 yrs)',
                hintPt: 'Estratégia definida e foco em estatística',
                hintEn: 'Defined edge with focus on execution metrics',
                icon: BarChart3,
            },
            {
                value: 'pro',
                labelPt: 'Profissional (5+ anos)',
                labelEn: 'Pro / Desk (5+ yrs)',
                hintPt: 'Gestão rigorosa de risco e múltiplas contas',
                hintEn: 'Strict risk management across accounts',
                icon: Award,
            },
        ],
    },
    {
        field: 'market',
        titlePt: 'Qual mercado você mais opera?',
        titleEn: 'Which market do you trade most?',
        subtitlePt: 'Ajustamos relatórios e métricas ao seu ativo principal.',
        subtitleEn: 'We tailor reports and analytics to your core market.',
        options: [
            {
                value: 'forex',
                labelPt: 'Forex & Ouro',
                labelEn: 'Forex & Gold',
                hintPt: 'Pares de moedas, XAUUSD e metais',
                hintEn: 'Currency pairs, XAUUSD & metals',
                icon: Globe,
            },
            {
                value: 'synthetic',
                labelPt: 'Sintéticos / Deriv',
                labelEn: 'Synthetics / Deriv',
                hintPt: 'Volatility, Boom & Crash, Step Index',
                hintEn: 'Volatility, Boom & Crash, Step Index',
                icon: Activity,
            },
            {
                value: 'indices',
                labelPt: 'Índices & Ações',
                labelEn: 'Indices & Equities',
                hintPt: 'US30, NAS100, S&P 500 e ações',
                hintEn: 'US30, NAS100, S&P 500 & stocks',
                icon: BarChart3,
            },
            {
                value: 'crypto',
                labelPt: 'Criptoativos',
                labelEn: 'Crypto Markets',
                hintPt: 'Bitcoin, altcoins e futuros perpétuos',
                hintEn: 'Bitcoin, altcoins & perpetual futures',
                icon: Coins,
            },
        ],
    },
    {
        field: 'entity',
        titlePt: 'Com que tipo de capital você opera?',
        titleEn: 'What type of capital do you trade?',
        subtitlePt: 'Permite destacar regras de avaliação ou conta pessoal.',
        subtitleEn: 'Helps highlight challenge rules or personal metrics.',
        options: [
            {
                value: 'individual',
                labelPt: 'Capital Próprio',
                labelEn: 'Personal Capital',
                hintPt: 'Contas pessoais em corretoras tradicionais',
                hintEn: 'Self-funded live brokerage accounts',
                icon: Wallet,
            },
            {
                value: 'company',
                labelPt: 'Prop Firm / Mesa',
                labelEn: 'Prop Firm / Desk',
                hintPt: 'Desafios, contas financiadas ou mesa proprietária',
                hintEn: 'Evaluations, funded accounts or trading desk',
                icon: Briefcase,
            },
        ],
    },
    {
        field: 'goal',
        titlePt: 'Qual é o seu objetivo principal agora?',
        titleEn: 'What is your main goal right now?',
        subtitlePt: 'Vamos priorizar as ferramentas certas no seu painel.',
        subtitleEn: 'We will prioritize the right tools in your workspace.',
        options: [
            {
                value: 'learning',
                labelPt: 'Consistência & Aprendizagem',
                labelEn: 'Build Consistency',
                hintPt: 'Identificar erros e estabilizar resultados',
                hintEn: 'Spot leaks and stabilize performance',
                icon: Target,
            },
            {
                value: 'management',
                labelPt: 'Passar Desafio Prop Firm',
                labelEn: 'Pass Prop Challenge',
                hintPt: 'Controlar drawdown e bater metas com segurança',
                hintEn: 'Protect drawdown and pass evaluations safely',
                icon: ShieldCheck,
            },
            {
                value: 'side_income',
                labelPt: 'Renda Extra',
                labelEn: 'Extra Income',
                hintPt: 'Operar com disciplina em horários específicos',
                hintEn: 'Trade with discipline around your schedule',
                icon: TrendingUp,
            },
            {
                value: 'full_time',
                labelPt: 'Viver de Trading',
                labelEn: 'Full-Time Trading',
                hintPt: 'Escalar capital com rigor profissional',
                hintEn: 'Scale capital with institutional discipline',
                icon: Award,
            },
        ],
    },
    {
        field: 'preferredBroker',
        titlePt: 'Como pretende registar as suas operações?',
        titleEn: 'How will you log your trades?',
        subtitlePt: 'Pode ligar múltiplas contas mais tarde a qualquer momento.',
        subtitleEn: 'You can connect multiple accounts anytime later.',
        options: [
            {
                value: 'mt5',
                labelPt: 'MetaTrader 5 (MT5)',
                labelEn: 'MetaTrader 5 (MT5)',
                hintPt: 'Sincronização automática em tempo real',
                hintEn: 'Automatic real-time trade sync',
                icon: Cpu,
            },
            {
                value: 'deriv',
                labelPt: 'Deriv / Sintéticos',
                labelEn: 'Deriv / Synthetics',
                hintPt: 'Ligação direta via conta ou API Deriv',
                hintEn: 'Direct Deriv account or API sync',
                icon: Layers,
            },
            {
                value: 'prop_firm',
                labelPt: 'Prop Firm (FTMO / Funding)',
                labelEn: 'Prop Firm (FTMO / Funding)',
                hintPt: 'Acompanhamento de regras e contas financiadas',
                hintEn: 'Rule tracking for prop & funded accounts',
                icon: Briefcase,
            },
            {
                value: 'manual_csv',
                labelPt: 'Importação CSV / Manual',
                labelEn: 'CSV / Manual Upload',
                hintPt: 'Carregue extratos ou adicione trades manualmente',
                hintEn: 'Upload statements or log executions manually',
                icon: FileSpreadsheet,
            },
        ],
    },
    {
        field: 'discipline',
        titlePt: 'Como avalia a sua disciplina atual?',
        titleEn: 'How would you rate your current discipline?',
        subtitlePt: 'Ajuda a Torex AI a adaptar os alertas comportamentais.',
        subtitleEn: 'Helps Torex AI calibrate behavioral feedback.',
        options: [
            {
                value: 'no_plan',
                labelPt: 'A construir o meu plano agora',
                labelEn: 'Still building my plan',
                hintPt: 'Preciso estruturar regras claras de entrada e saída',
                hintEn: 'Need clear entry, exit and risk rules',
                icon: Compass,
            },
            {
                value: 'struggling',
                labelPt: 'Às vezes sofro com Tilt / overtrading',
                labelEn: 'Sometimes deal with Tilt / overtrading',
                hintPt: 'Quero travar sequências emocionais após perdas',
                hintEn: 'Want to stop emotional spirals after losses',
                icon: Activity,
            },
            {
                value: 'improving',
                labelPt: 'Sigo quase tudo, com alguns desvios',
                labelEn: 'Mostly disciplined, occasional slips',
                hintPt: 'Falta consistência nos dias menos favoráveis',
                hintEn: 'Looking to eliminate rare rule breaks',
                icon: Target,
            },
            {
                value: 'disciplined',
                labelPt: 'Sigo o plano e os stops à risca',
                labelEn: 'Strictly follow plan & stops',
                hintPt: 'Foco total em otimizar expectancy e win rate',
                hintEn: 'Focused on optimizing expectancy & win rate',
                icon: ShieldCheck,
            },
        ],
    },
    {
        field: 'referral',
        titlePt: 'Como conheceu o Torex Journal?',
        titleEn: 'How did you find Torex Journal?',
        subtitlePt: 'Último passo — clique numa opção para entrar na plataforma.',
        subtitleEn: 'Final step — click an option to enter the platform.',
        options: [
            {
                value: 'social',
                labelPt: 'Redes Sociais',
                labelEn: 'Social Media',
                hintPt: 'Instagram, TikTok ou X',
                hintEn: 'Instagram, TikTok or X',
                icon: Share2,
            },
            {
                value: 'youtube',
                labelPt: 'YouTube',
                labelEn: 'YouTube',
                hintPt: 'Vídeos, análises ou tutoriais',
                hintEn: 'Videos, reviews or tutorials',
                icon: PlayCircle,
            },
            {
                value: 'friend',
                labelPt: 'Indicação / Mentor',
                labelEn: 'Friend / Mentor',
                hintPt: 'Recomendado por outro trader ou comunidade',
                hintEn: 'Recommended by another trader or mentor',
                icon: Users,
            },
            {
                value: 'search',
                labelPt: 'Pesquisa Google',
                labelEn: 'Google Search',
                hintPt: 'Encontrei ao pesquisar diário de trading',
                hintEn: 'Found while searching for a trading journal',
                icon: Search,
            },
            {
                value: 'other',
                labelPt: 'Outro',
                labelEn: 'Other',
                hintPt: 'Outro canal ou evento',
                hintEn: 'Another channel or referral',
                icon: Globe,
            },
        ],
    },
];

const TOTAL_STEPS = QUESTION_STEPS.length;

function getFirstUnansweredIndex(ans: AnswersState): number {
    const idx = QUESTION_STEPS.findIndex((step) => !ans[step.field]);
    return idx === -1 ? TOTAL_STEPS - 1 : idx;
}

export const OnboardingSurvey: React.FC<OnboardingSurveyProps> = ({
    onComplete,
    replayMode = false,
    onClose,
}) => {
    const { updateUser } = useAuth();
    const { locale } = useLocale();
    const isEn = locale === 'en';

    const [answers, setAnswers] = useState<AnswersState>(() => {
        try {
            const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
            if (raw) return { ...DEFAULT_ANSWERS, ...JSON.parse(raw) };
        } catch {
            // ignore storage errors
        }
        return DEFAULT_ANSWERS;
    });

    const [stepIndex, setStepIndex] = useState<number>(() =>
        replayMode ? 0 : getFirstUnansweredIndex(answers),
    );
    const [isSaving, setIsSaving] = useState(false);
    const [pendingSelection, setPendingSelection] = useState<string | null>(null);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const isAdvancingRef = useRef(false);
    const advanceTimerRef = useRef<number | null>(null);

    useEffect(() => {
        return () => {
            if (advanceTimerRef.current !== null) {
                window.clearTimeout(advanceTimerRef.current);
            }
        };
    }, []);

    // Hydrate saved progress from backend on mount
    useEffect(() => {
        let mounted = true;
        api.get('/auth/onboarding/progress')
            .then((res) => {
                if (!mounted || !res.data) return;
                const saved = res.data.surveyAnswers || {};
                setAnswers((prev) => {
                    const merged: AnswersState = {
                        experience: String(prev.experience || saved.experience || ''),
                        market: String(prev.market || saved.market || ''),
                        entity: String(prev.entity || saved.entity || ''),
                        goal: String(prev.goal || saved.goal || ''),
                        preferredBroker: String(
                            prev.preferredBroker || saved.preferredBroker || '',
                        ),
                        discipline: String(prev.discipline || saved.discipline || ''),
                        referral: String(prev.referral || saved.referral || ''),
                    };
                    if (!replayMode) {
                        setStepIndex(getFirstUnansweredIndex(merged));
                    }
                    return merged;
                });
            })
            .catch(() => {});

        return () => {
            mounted = false;
        };
    }, [replayMode]);

    // Persist draft locally immediately
    useEffect(() => {
        try {
            window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(answers));
        } catch {
            // ignore storage errors
        }
    }, [answers]);

    const buildSurveyFields = (ans: AnswersState): Record<string, any> => ({
        preferredLocale: isEn ? 'en' : 'pt',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || undefined,
        ...(ans.experience ? { experience: ans.experience } : {}),
        ...(ans.entity ? { entity: ans.entity } : {}),
        ...(ans.market ? { market: ans.market } : {}),
        ...(ans.goal ? { goal: ans.goal } : {}),
        ...(ans.preferredBroker ? { preferredBroker: ans.preferredBroker } : {}),
        ...(ans.discipline ? { discipline: ans.discipline } : {}),
        ...(ans.referral ? { referral: ans.referral } : {}),
    });

    const buildProgressPayload = (ans: AnswersState, nextStep: number) => ({
        ...buildSurveyFields(ans),
        lastPhase: Math.min(TOTAL_STEPS - 1, Math.max(0, nextStep)),
    });

    const buildFinishPayload = (ans: AnswersState) => ({
        ...buildSurveyFields(ans),
        guideCompleted: true,
        completedChecklistIds: ['profile_setup'],
    });

    const submitFinalOnboarding = async (finalAnswers: AnswersState) => {
        setIsSaving(true);
        setSubmitError(null);
        try {
            await api.post('/auth/onboarding', buildFinishPayload(finalAnswers));
            try {
                window.localStorage.removeItem(DRAFT_STORAGE_KEY);
            } catch {
                // ignore
            }
            updateUser({ onboardingCompleted: true });
            onComplete();
            if (onClose) onClose();
        } catch {
            setPendingSelection(null);
            setSubmitError(
                isEn
                    ? 'Could not save your setup right now. Click an option or retry below.'
                    : 'Não foi possível concluir agora. Clique novamente numa opção ou tente abaixo.',
            );
        } finally {
            setIsSaving(false);
        }
    };

    const handleSelectOption = (field: QuestionField, value: string) => {
        if (isSaving || isAdvancingRef.current) return;

        setSubmitError(null);
        setPendingSelection(value);

        const nextAnswers: AnswersState = { ...answers, [field]: value };
        setAnswers(nextAnswers);

        const isLastStep = stepIndex === TOTAL_STEPS - 1;
        if (isLastStep) {
            void submitFinalOnboarding(nextAnswers);
            return;
        }

        const nextStep = stepIndex + 1;
        void api
            .patch('/auth/onboarding/progress', buildProgressPayload(nextAnswers, nextStep))
            .catch(() => {});

        isAdvancingRef.current = true;
        advanceTimerRef.current = window.setTimeout(() => {
            setStepIndex(nextStep);
            setPendingSelection(null);
            isAdvancingRef.current = false;
        }, 160);
    };

    const handleBack = () => {
        if (isSaving || isAdvancingRef.current || stepIndex === 0) return;
        setSubmitError(null);
        setPendingSelection(null);
        setStepIndex((s) => Math.max(0, s - 1));
    };

    const currentStep = QUESTION_STEPS[stepIndex];
    const currentValue = answers[currentStep.field];
    const progressPct = ((stepIndex + 1) / TOTAL_STEPS) * 100;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-canvas/90 backdrop-blur-xl p-3 sm:p-6 overflow-y-auto">
            <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className="w-full max-w-xl bg-surface border border-line-strong rounded-3xl shadow-2xl overflow-hidden relative my-auto"
            >
                {/* Top progress bar */}
                <div className="h-1.5 w-full bg-surface-2">
                    <motion.div
                        className="h-full bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-500"
                        animate={{ width: `${progressPct}%` }}
                        transition={{ duration: 0.25 }}
                    />
                </div>

                <div className="p-5 sm:p-8 space-y-6">
                    {/* Compact Header */}
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            {stepIndex > 0 && (
                                <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={handleBack}
                                    className="inline-flex items-center gap-1 rounded-xl border border-line bg-canvas-subtle px-2.5 py-1.5 text-xs font-semibold text-fg-muted hover:text-fg hover:border-line-strong disabled:opacity-40 cursor-pointer transition-colors"
                                >
                                    <ChevronLeft size={14} />
                                    {isEn ? 'Back' : 'Voltar'}
                                </button>
                            )}
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-accent-fg">
                                <Sparkles size={11} />
                                {isEn
                                    ? `Step ${stepIndex + 1} of ${TOTAL_STEPS}`
                                    : `Etapa ${stepIndex + 1} de ${TOTAL_STEPS}`}
                            </span>
                        </div>

                        {replayMode && onClose && (
                            <button
                                type="button"
                                onClick={onClose}
                                aria-label={isEn ? 'Close guide' : 'Fechar guia'}
                                className="rounded-xl p-2 text-fg-subtle hover:bg-surface-2 hover:text-fg cursor-pointer transition-colors"
                            >
                                <X size={18} />
                            </button>
                        )}
                    </div>

                    {/* Single Question Area */}
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={currentStep.field}
                            initial={{ opacity: 0, x: 16 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -16 }}
                            transition={{ duration: 0.18 }}
                            className="space-y-4"
                        >
                            <div className="space-y-1">
                                <h1 className="text-lg sm:text-2xl font-extrabold text-fg leading-snug">
                                    {isEn ? currentStep.titleEn : currentStep.titlePt}
                                </h1>
                                <p className="text-xs sm:text-sm text-fg-muted">
                                    {isEn ? currentStep.subtitleEn : currentStep.subtitlePt}
                                </p>
                            </div>

                            {/* Single-Click Option Cards */}
                            <div className="space-y-2.5">
                                {currentStep.options.map((opt) => {
                                    const OptionIcon = opt.icon;
                                    const isSelected =
                                        pendingSelection === opt.value ||
                                        (!pendingSelection && currentValue === opt.value);
                                    const isSubmittingThis =
                                        isSaving && pendingSelection === opt.value;

                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            disabled={isSaving}
                                            onClick={() =>
                                                handleSelectOption(currentStep.field, opt.value)
                                            }
                                            className={`group w-full flex items-center justify-between gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-all cursor-pointer disabled:cursor-wait ${
                                                isSelected
                                                    ? 'border-accent bg-accent/15 text-fg shadow-sm ring-1 ring-accent/30'
                                                    : 'border-line bg-canvas-subtle text-fg hover:border-accent/60 hover:bg-surface-2'
                                            }`}
                                        >
                                            <div className="flex items-center gap-3.5 min-w-0">
                                                <div
                                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                                                        isSelected
                                                            ? 'border-accent/40 bg-accent/20 text-accent-fg'
                                                            : 'border-line bg-surface text-fg-muted group-hover:text-accent-fg'
                                                    }`}
                                                >
                                                    <OptionIcon size={18} />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-sm font-bold text-fg truncate">
                                                        {isEn ? opt.labelEn : opt.labelPt}
                                                    </div>
                                                    <div className="text-xs text-fg-muted truncate">
                                                        {isEn ? opt.hintEn : opt.hintPt}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="shrink-0">
                                                {isSubmittingThis ? (
                                                    <Loader2
                                                        size={18}
                                                        className="animate-spin text-accent-fg"
                                                    />
                                                ) : isSelected ? (
                                                    <div className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-accent-on">
                                                        <Check size={14} />
                                                    </div>
                                                ) : (
                                                    <ChevronRight
                                                        size={18}
                                                        className="text-fg-subtle group-hover:text-accent-fg group-hover:translate-x-0.5 transition-all"
                                                    />
                                                )}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </motion.div>
                    </AnimatePresence>

                    {submitError && (
                        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-danger-fg">
                            <span>{submitError}</span>
                            <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => void submitFinalOnboarding(answers)}
                                className="shrink-0 rounded-lg bg-danger/20 px-3 py-1 font-bold hover:bg-danger/30 cursor-pointer"
                            >
                                {isEn ? 'Retry' : 'Tentar novamente'}
                            </button>
                        </div>
                    )}

                    {/* Clean Navigation Dots + Auto-Advance Hint */}
                    <div className="flex items-center justify-between gap-3 pt-3 border-t border-line">
                        <div className="flex items-center gap-1.5">
                            {QUESTION_STEPS.map((step, idx) => {
                                const answered = Boolean(answers[step.field]);
                                const canJump = idx <= stepIndex || answered;
                                return (
                                    <button
                                        key={step.field}
                                        type="button"
                                        disabled={!canJump || isSaving}
                                        onClick={() => {
                                            if (canJump) {
                                                setSubmitError(null);
                                                setPendingSelection(null);
                                                setStepIndex(idx);
                                            }
                                        }}
                                        aria-label={`${isEn ? 'Step' : 'Etapa'} ${idx + 1}`}
                                        className={`h-1.5 rounded-full transition-all ${
                                            idx === stepIndex
                                                ? 'w-7 bg-accent'
                                                : answered || idx < stepIndex
                                                  ? 'w-3.5 bg-emerald-500/70 hover:bg-emerald-400 cursor-pointer'
                                                  : 'w-2.5 bg-surface-2'
                                        }`}
                                    />
                                );
                            })}
                        </div>

                        <span className="text-[11px] font-medium text-fg-subtle">
                            {stepIndex === TOTAL_STEPS - 1
                                ? isEn
                                    ? 'Tap to finish'
                                    : 'Clique para concluir'
                                : isEn
                                  ? 'Tap an option to continue'
                                  : 'Clique numa opção para avançar'}
                        </span>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};
