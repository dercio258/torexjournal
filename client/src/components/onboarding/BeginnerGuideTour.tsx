import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    ArrowLeft,
    ArrowRight,
    Check,
    CheckCircle2,
    Compass,
    SkipForward,
    X,
} from 'lucide-react';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { cn } from '../../lib/cn';

export interface BeginnerGuideTourProps {
    isOpen: boolean;
    onClose: () => void;
    onRequestOpen?: () => void;
    isBlocked?: boolean;
    onEnsureSidebarExpanded?: () => void;
}

type TourSectionId = 'dashboard' | 'navigation' | 'pages';

interface TourStep {
    id: string;
    section: TourSectionId;
    route: string;
    selector?: string;
    placementHint?: 'right' | 'bottom' | 'top' | 'left' | 'center';
    requireSidebarExpanded?: boolean;
    isFixedTarget?: boolean;
    titlePt: string;
    titleEn: string;
    descPt: string;
    descEn: string;
}

interface StoredTourState {
    stepIndex: number;
    completedStepIds: string[];
    snoozed: boolean;
    dismissedPermanently: boolean;
    finished: boolean;
}

const STORAGE_PREFIX = 'torex_guided_tour_v1';

const DEFAULT_STATE: StoredTourState = {
    stepIndex: 0,
    completedStepIds: [],
    snoozed: false,
    dismissedPermanently: false,
    finished: false,
};

function readTourState(userId?: string): StoredTourState {
    try {
        const raw = localStorage.getItem(`${STORAGE_PREFIX}:${userId || 'anon'}`);
        if (!raw) return DEFAULT_STATE;
        const parsed = JSON.parse(raw);
        return {
            stepIndex: Number.isFinite(parsed.stepIndex) ? Math.max(0, parsed.stepIndex) : 0,
            completedStepIds: Array.isArray(parsed.completedStepIds)
                ? parsed.completedStepIds
                : [],
            snoozed: Boolean(parsed.snoozed),
            dismissedPermanently: Boolean(parsed.dismissedPermanently),
            finished: Boolean(parsed.finished),
        };
    } catch {
        return DEFAULT_STATE;
    }
}

function writeTourState(userId: string | undefined, state: StoredTourState): void {
    try {
        localStorage.setItem(`${STORAGE_PREFIX}:${userId || 'anon'}`, JSON.stringify(state));
    } catch {
        // ignore storage quota errors
    }
}

function buildTourSteps(isMobile: boolean): TourStep[] {
    const dashboardSteps: TourStep[] = [
        {
            id: 'dash-account',
            section: 'dashboard',
            route: '/dashboard',
            selector: '[data-tour="header-account"]',
            placementHint: 'bottom',
            isFixedTarget: true,
            titlePt: 'Seletor de Contas',
            titleEn: 'Account Switcher',
            descPt: 'Alterne entre contas MT5/Deriv ou visualize o saldo consolidado.',
            descEn: 'Switch between MT5/Deriv accounts or inspect your consolidated view.',
        },
        {
            id: 'dash-add-trade',
            section: 'dashboard',
            route: '/dashboard',
            selector: '[data-tour="dash-add-trade"]',
            placementHint: 'bottom',
            titlePt: 'Importar ou Sincronizar Trades',
            titleEn: 'Add & Sync Trades',
            descPt: 'Conecte MT5 Cloud, EA, Deriv API ou importe arquivos CSV/XLSX.',
            descEn: 'Connect MT5 Cloud, EA, Deriv API, or upload CSV/XLSX statements.',
        },
        {
            id: 'dash-kpis',
            section: 'dashboard',
            route: '/dashboard',
            selector: '[data-tour="dash-kpis"]',
            placementHint: 'bottom',
            titlePt: 'Indicadores Principais (KPIs)',
            titleEn: 'Live Performance KPIs',
            descPt: 'Acompanhe P&L líquido, Taxa de Acerto, Payoff e Fator de Lucro.',
            descEn: 'Track Net P&L, Win Rate, Avg Win/Loss Payoff, and Profit Factor.',
        },
        {
            id: 'dash-charts',
            section: 'dashboard',
            route: '/dashboard',
            selector: '[data-tour="dash-charts"]',
            placementHint: 'top',
            titlePt: 'Torex Score & Curva de Capital',
            titleEn: 'Edge Score & Equity Curves',
            descPt: 'Radar de consistência combinado com lucro acumulado e diário.',
            descEn: 'Consistency radar paired with cumulative and daily P&L curves.',
        },
        {
            id: 'dash-calendar',
            section: 'dashboard',
            route: '/dashboard',
            selector: '[data-tour="dash-calendar"]',
            placementHint: 'top',
            titlePt: 'Calendário & Trades Recentes',
            titleEn: 'Calendar & Recent Executions',
            descPt: 'Veja dias positivos/negativos e clique em qualquer operação recente.',
            descEn: 'Inspect green/red days and open details for any recent fill.',
        },
        {
            id: 'dash-breakdown',
            section: 'dashboard',
            route: '/dashboard',
            selector: '[data-tour="dash-breakdown"]',
            placementHint: 'top',
            titlePt: 'Detalhamento Operacional',
            titleEn: 'Operational Breakdown',
            descPt: 'Identifique os ativos, sessões e dias mais lucrativos.',
            descEn: 'Spot your most profitable instruments, sessions, and weekdays.',
        },
    ];

    const navigationSteps: TourStep[] = isMobile
        ? [
              {
                  id: 'mob-dock-slot1',
                  section: 'navigation',
                  route: '/dashboard',
                  selector: '[data-tour="mobile-dock-slot1"]',
                  placementHint: 'top',
                  isFixedTarget: true,
                  titlePt: 'Atalho Backteste / Dashboard',
                  titleEn: 'Backtest / Dashboard Dock',
                  descPt: 'Toque aqui para abrir sessões de Backteste ou voltar ao painel.',
                  descEn: 'Tap to jump into Backtesting sessions or return to Dashboard.',
              },
              {
                  id: 'mob-dock-ai',
                  section: 'navigation',
                  route: '/dashboard',
                  selector: '[data-tour="mobile-dock-ai"]',
                  placementHint: 'top',
                  isFixedTarget: true,
                  titlePt: 'Aba IA Coach (Torex AI)',
                  titleEn: 'AI Coach Tab',
                  descPt: 'Audite erros emocionais, Tilt e padrões do seu histórico com IA.',
                  descEn: 'Audit behavioral tilt and hidden leaks with Torex AI.',
              },
              {
                  id: 'mob-dock-more',
                  section: 'navigation',
                  route: '/dashboard',
                  selector: '[data-tour="mobile-dock-more"]',
                  placementHint: 'top',
                  isFixedTarget: true,
                  titlePt: 'Botão + Mais Ferramentas',
                  titleEn: '+ More Tools Button',
                  descPt: 'Abre Relatórios, Calendário Econômico, Importar Trades e Guia.',
                  descEn: 'Opens Reports, Economic Calendar, Import Trades, and this Guide.',
              },
              {
                  id: 'mob-dock-journal',
                  section: 'navigation',
                  route: '/dashboard',
                  selector: '[data-tour="mobile-dock-journal"]',
                  placementHint: 'top',
                  isFixedTarget: true,
                  titlePt: 'Aba Diário Técnico',
                  titleEn: 'Journal Tab',
                  descPt: 'Registe notas, prints e estado emocional após cada sessão.',
                  descEn: 'Record session notes, screenshots, and discipline tags.',
              },
              {
                  id: 'mob-dock-slot5',
                  section: 'navigation',
                  route: '/dashboard',
                  selector: '[data-tour="mobile-dock-slot5"]',
                  placementHint: 'top',
                  isFixedTarget: true,
                  titlePt: 'Aba Histórico de Trades',
                  titleEn: 'Trades History Tab',
                  descPt: 'Consulte todas as ordens sincronizadas, entradas e saídas.',
                  descEn: 'Inspect every synced execution with MFE/MAE telemetry.',
              },
              {
                  id: 'mob-header-menu',
                  section: 'navigation',
                  route: '/dashboard',
                  selector: '[data-tour="header-menu"]',
                  placementHint: 'bottom',
                  isFixedTarget: true,
                  titlePt: 'Menu Lateral Completo',
                  titleEn: 'Full Sidebar Drawer',
                  descPt: 'Acesso rápido a todas as áreas e configurações no topo.',
                  descEn: 'Quick top-left access to all platform pages and tools.',
              },
          ]
        : [
              {
                  id: 'side-torex-ai',
                  section: 'navigation',
                  route: '/dashboard',
                  selector: '[data-tour="sidebar-torex-ai"]',
                  placementHint: 'right',
                  requireSidebarExpanded: true,
                  isFixedTarget: true,
                  titlePt: 'Sidebar · Torex AI',
                  titleEn: 'Sidebar · Torex AI',
                  descPt: 'Assistente inteligente que detecta Tilt, overtrading e padrões ocultos.',
                  descEn: 'AI partner that detects tilt, overtrading, and hidden leaks.',
              },
              {
                  id: 'side-trades',
                  section: 'navigation',
                  route: '/dashboard',
                  selector: '[data-tour="sidebar-trades"]',
                  placementHint: 'right',
                  requireSidebarExpanded: true,
                  isFixedTarget: true,
                  titlePt: 'Sidebar · Trades',
                  titleEn: 'Sidebar · Trades',
                  descPt: 'Histórico completo com lotes, MFE/MAE, risco e detalhes técnicos.',
                  descEn: 'Full execution ledger with sizing, MFE/MAE, and trade details.',
              },
              {
                  id: 'side-journal',
                  section: 'navigation',
                  route: '/dashboard',
                  selector: '[data-tour="sidebar-journal"]',
                  placementHint: 'right',
                  requireSidebarExpanded: true,
                  isFixedTarget: true,
                  titlePt: 'Sidebar · Diário',
                  titleEn: 'Sidebar · Journal',
                  descPt: 'Anote psicologia, setups e lições para construir disciplina.',
                  descEn: 'Log emotions, setups, and screenshots after every session.',
              },
              {
                  id: 'side-reports',
                  section: 'navigation',
                  route: '/dashboard',
                  selector: '[data-tour="sidebar-reports"]',
                  placementHint: 'right',
                  requireSidebarExpanded: true,
                  isFixedTarget: true,
                  titlePt: 'Sidebar · Relatórios',
                  titleEn: 'Sidebar · Reports',
                  descPt: 'Estatísticas por ativo, horário, drawdown e risco-retorno.',
                  descEn: 'Deep breakdown by instrument, session window, and drawdown.',
              },
              {
                  id: 'side-backtesting',
                  section: 'navigation',
                  route: '/dashboard',
                  selector: '[data-tour="sidebar-backtesting"]',
                  placementHint: 'right',
                  requireSidebarExpanded: true,
                  isFixedTarget: true,
                  titlePt: 'Sidebar · Backtesting',
                  titleEn: 'Sidebar · Backtesting',
                  descPt: 'Simule estratégias no gráfico histórico vela por vela.',
                  descEn: 'Replay historical price action candle by candle before going live.',
              },
              {
                  id: 'side-calendar',
                  section: 'navigation',
                  route: '/dashboard',
                  selector: '[data-tour="sidebar-calendar"]',
                  placementHint: 'right',
                  requireSidebarExpanded: true,
                  isFixedTarget: true,
                  titlePt: 'Sidebar · Calendário Econ.',
                  titleEn: 'Sidebar · Economic Calendar',
                  descPt: 'Monitore notícias macro de alto impacto antes de operar.',
                  descEn: 'Monitor high-impact macro releases before placing orders.',
              },
              {
                  id: 'side-leaderboard',
                  section: 'navigation',
                  route: '/dashboard',
                  selector: '[data-tour="sidebar-leaderboard"]',
                  placementHint: 'right',
                  requireSidebarExpanded: true,
                  isFixedTarget: true,
                  titlePt: 'Sidebar · Leaderboard & Comunidade',
                  titleEn: 'Sidebar · Leaderboard & Network',
                  descPt: 'Compare consistência no ranking e acesse aulas no Network.',
                  descEn: 'Track consistency rankings and learn inside Trader Network.',
              },
          ];

    const multiPageSteps: TourStep[] = [
        {
            id: 'page-add-trades',
            section: 'pages',
            route: '/add-trades',
            placementHint: 'center',
            titlePt: 'Página · Sincronização & Importação',
            titleEn: 'Page · Broker Sync & Import',
            descPt: 'Conecte MT5 Cloud, Expert Advisor, Deriv API ou carregue CSV/Excel.',
            descEn: 'Connect MT5 Cloud, Expert Advisor, Deriv API, or import CSV/Excel.',
        },
        {
            id: 'page-torex-ai',
            section: 'pages',
            route: '/torex-ai',
            placementHint: 'center',
            titlePt: 'Página · Chat Torex AI',
            titleEn: 'Page · Torex AI Workspace',
            descPt: 'Peça auditorias semanais ou pergunte onde melhorar sua execução.',
            descEn: 'Ask for weekly reviews or ask where your strategy loses money.',
        },
        {
            id: 'page-trades',
            section: 'pages',
            route: '/trades',
            placementHint: 'center',
            titlePt: 'Página · Lista de Operações',
            titleEn: 'Page · Trade Ledger',
            descPt: 'Filtre execuções, abra gráficos e inspecione cada ticket.',
            descEn: 'Filter trades, open chart replays, and audit each execution.',
        },
        {
            id: 'page-journal',
            section: 'pages',
            route: '/journal',
            placementHint: 'center',
            titlePt: 'Página · Diário de Trading',
            titleEn: 'Page · Trading Journal',
            descPt: 'Avalie disciplina pós-mercado e mantenha seu playbook organizado.',
            descEn: 'Grade post-market discipline and organize setup playbooks.',
        },
        {
            id: 'page-reports',
            section: 'pages',
            route: '/reports',
            placementHint: 'center',
            titlePt: 'Página · Relatórios Avançados',
            titleEn: 'Page · Performance Reports',
            descPt: 'Pronto! Explore seus relatórios ou volte ao Dashboard para operar.',
            descEn: 'All set! Inspect full analytics or head back to your Dashboard.',
        },
    ];

    return [...dashboardSteps, ...navigationSteps, ...multiPageSteps];
}

export const BeginnerGuideTour: React.FC<BeginnerGuideTourProps> = ({
    isOpen,
    onClose,
    onRequestOpen,
    isBlocked = false,
    onEnsureSidebarExpanded,
}) => {
    const { user } = useAuth();
    const { locale } = useLocale();
    const navigate = useNavigate();
    const location = useLocation();
    const isEn = locale === 'en';

    const [isMobile, setIsMobile] = useState<boolean>(() =>
        typeof window !== 'undefined' ? window.innerWidth < 768 : false
    );
    const [tourState, setTourState] = useState<StoredTourState>(() => readTourState(user?.id));
    const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
    const [viewportSize, setViewportSize] = useState({ w: 1280, h: 800 });

    const autoPromptedRef = useRef(false);
    const cardRef = useRef<HTMLDivElement>(null);

    // Sync state on user change
    useEffect(() => {
        setTourState(readTourState(user?.id));
        autoPromptedRef.current = false;
    }, [user?.id]);

    // Track responsive breakpoint
    useEffect(() => {
        const updateViewport = () => {
            setIsMobile(window.innerWidth < 768);
            setViewportSize({ w: window.innerWidth, h: window.innerHeight });
        };
        updateViewport();
        window.addEventListener('resize', updateViewport);
        return () => window.removeEventListener('resize', updateViewport);
    }, []);

    // Hydrate permanent dismissal from backend onboarding progress once
    useEffect(() => {
        if (!user?.id) return;
        let active = true;
        api.get('/auth/onboarding/progress')
            .then((res) => {
                if (!active || !res.data) return;
                const ans = res.data.surveyAnswers || {};
                if (ans.guideCompleted || ans.tourDismissedPermanently) {
                    setTourState((prev) => {
                        if (prev.dismissedPermanently && prev.finished) return prev;
                        const merged: StoredTourState = {
                            ...prev,
                            dismissedPermanently: Boolean(ans.tourDismissedPermanently),
                            finished: Boolean(ans.guideCompleted),
                            completedStepIds: Array.isArray(ans.completedChecklistIds)
                                ? Array.from(
                                      new Set([
                                          ...prev.completedStepIds,
                                          ...ans.completedChecklistIds,
                                      ])
                                  )
                                : prev.completedStepIds,
                        };
                        writeTourState(user.id, merged);
                        return merged;
                    });
                }
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [user?.id]);

    // Auto-launch once smoothly when onboarding is done & tour wasn't snoozed/dismissed
    useEffect(() => {
        if (isOpen || isBlocked || autoPromptedRef.current || !onRequestOpen) return;
        if (!user?.id || user.onboardingCompleted === false) return;
        if (!location.pathname.startsWith('/dashboard')) return;
        if (tourState.dismissedPermanently || tourState.finished || tourState.snoozed) return;

        autoPromptedRef.current = true;
        const timer = window.setTimeout(() => {
            onRequestOpen();
        }, 900);
        return () => window.clearTimeout(timer);
    }, [
        isOpen,
        isBlocked,
        user?.id,
        user?.onboardingCompleted,
        location.pathname,
        tourState.dismissedPermanently,
        tourState.finished,
        tourState.snoozed,
        onRequestOpen,
    ]);

    const steps = useMemo(() => buildTourSteps(isMobile), [isMobile]);
    const clampedIndex = Math.min(Math.max(0, tourState.stepIndex), steps.length - 1);
    const currentStep = steps[clampedIndex];

    // Restart cleanly if manually reopened after finishing
    useEffect(() => {
        if (isOpen && tourState.finished) {
            const nextState: StoredTourState = {
                ...tourState,
                stepIndex: 0,
                finished: false,
                snoozed: false,
            };
            setTourState(nextState);
            writeTourState(user?.id, nextState);
        }
    }, [isOpen, tourState, user?.id]);

    // Ensure sidebar expanded & route matches active step while tour is open
    useEffect(() => {
        if (!isOpen || !currentStep) return;
        if (currentStep.requireSidebarExpanded && !isMobile) {
            onEnsureSidebarExpanded?.();
        }
        if (currentStep.route && location.pathname !== currentStep.route) {
            navigate(currentStep.route);
        }
    }, [isOpen, currentStep, isMobile, location.pathname, navigate, onEnsureSidebarExpanded]);

    // Locate & track active target bounding rect
    useLayoutEffect(() => {
        if (!isOpen || !currentStep) {
            setTargetRect(null);
            return;
        }
        if (!currentStep.selector) {
            setTargetRect(null);
            return;
        }

        let cancelled = false;
        let retryTimer: number | null = null;
        let attempts = 0;

        const measure = () => {
            if (cancelled) return;
            const el = document.querySelector(currentStep.selector!) as HTMLElement | null;
            if (!el) {
                attempts += 1;
                if (attempts <= 12) {
                    retryTimer = window.setTimeout(measure, 90);
                } else {
                    setTargetRect(null);
                }
                return;
            }
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 && rect.height === 0 && attempts <= 10) {
                attempts += 1;
                retryTimer = window.setTimeout(measure, 90);
                return;
            }
            if (!currentStep.isFixedTarget) {
                const isOutOfView =
                    rect.top < 56 || rect.bottom > window.innerHeight - (isMobile ? 160 : 80);
                if (isOutOfView) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
                    retryTimer = window.setTimeout(() => {
                        if (!cancelled) {
                            setTargetRect(el.getBoundingClientRect());
                        }
                    }, 320);
                    return;
                }
            }
            setTargetRect(rect);
        };

        measure();

        const remeasure = () => {
            if (cancelled) return;
            const el = document.querySelector(currentStep.selector!) as HTMLElement | null;
            setTargetRect(el ? el.getBoundingClientRect() : null);
        };

        window.addEventListener('resize', remeasure);
        window.addEventListener('scroll', remeasure, true);
        return () => {
            cancelled = true;
            if (retryTimer !== null) window.clearTimeout(retryTimer);
            window.removeEventListener('resize', remeasure);
            window.removeEventListener('scroll', remeasure, true);
        };
    }, [isOpen, currentStep, location.pathname, isMobile]);

    const persistState = useCallback(
        (next: StoredTourState, syncBackend = false) => {
            setTourState(next);
            writeTourState(user?.id, next);
            if (syncBackend && user?.id) {
                api.patch('/auth/onboarding/progress', {
                    completedChecklistIds: next.completedStepIds,
                    guideCompleted: next.finished || next.dismissedPermanently,
                    tourDismissedPermanently: next.dismissedPermanently,
                }).catch(() => {});
            }
        },
        [user?.id]
    );

    const handleLater = useCallback(() => {
        persistState({ ...tourState, snoozed: true });
        onClose();
    }, [tourState, persistState, onClose]);

    const handleNeverShow = useCallback(() => {
        const next: StoredTourState = {
            ...tourState,
            dismissedPermanently: true,
            snoozed: false,
            finished: true,
        };
        persistState(next, true);
        onClose();
    }, [tourState, persistState, onClose]);

    const handleNext = useCallback(
        (markCompleted: boolean) => {
            if (!currentStep) return;
            const completedSet = new Set(tourState.completedStepIds);
            if (markCompleted) {
                completedSet.add(currentStep.id);
            }
            const nextCompleted = Array.from(completedSet);
            const isLast = clampedIndex >= steps.length - 1;

            if (isLast) {
                persistState(
                    {
                        stepIndex: 0,
                        completedStepIds: nextCompleted,
                        snoozed: false,
                        dismissedPermanently: false,
                        finished: true,
                    },
                    true
                );
                onClose();
                return;
            }

            persistState({
                ...tourState,
                stepIndex: clampedIndex + 1,
                completedStepIds: nextCompleted,
                snoozed: false,
            });
        },
        [currentStep, tourState, clampedIndex, steps.length, persistState, onClose]
    );

    const handlePrev = useCallback(() => {
        if (clampedIndex <= 0) return;
        persistState({
            ...tourState,
            stepIndex: clampedIndex - 1,
        });
    }, [clampedIndex, tourState, persistState]);

    const jumpToSection = useCallback(
        (sectionId: TourSectionId) => {
            const idx = steps.findIndex((s) => s.section === sectionId);
            if (idx >= 0) {
                persistState({ ...tourState, stepIndex: idx });
            }
        },
        [steps, tourState, persistState]
    );

    // Close on Escape ("Ver mais tarde")
    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') handleLater();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, handleLater]);

    if (!isOpen || !currentStep) return null;

    const sectionsMeta: Array<{ id: TourSectionId; labelPt: string; labelEn: string }> = [
        { id: 'dashboard', labelPt: '1. Dashboard', labelEn: '1. Dashboard' },
        {
            id: 'navigation',
            labelPt: isMobile ? '2. Atalhos' : '2. Sidebar',
            labelEn: isMobile ? '2. Dock' : '2. Sidebar',
        },
        { id: 'pages', labelPt: '3. Páginas', labelEn: '3. Pages' },
    ];

    const isSectionDone = (sectionId: TourSectionId) => {
        const sectionSteps = steps.filter((s) => s.section === sectionId);
        return (
            sectionSteps.length > 0 &&
            sectionSteps.every((s) => tourState.completedStepIds.includes(s.id))
        );
    };

    const progressPct = Math.round(((clampedIndex + 1) / steps.length) * 100);
    const isLastStep = clampedIndex >= steps.length - 1;

    // Spotlight padding around target rect
    const pad = 6;
    const spotlightStyle: React.CSSProperties | null = targetRect
        ? {
              position: 'fixed',
              top: Math.max(4, targetRect.top - pad),
              left: Math.max(4, targetRect.left - pad),
              width: Math.min(viewportSize.w - 8, targetRect.width + pad * 2),
              height: Math.min(viewportSize.h - 8, targetRect.height + pad * 2),
              borderRadius: '14px',
              boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.74)',
              pointerEvents: 'none',
              zIndex: 110,
              transition: 'all 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          }
        : null;

    // Responsive Popover Card Positioning
    const getCardPositionStyle = (): {
        style: React.CSSProperties;
        dockArrowLeft?: number;
        dockArrowDirection?: 'down' | 'up' | 'left';
    } => {
        if (isMobile || !targetRect) {
            // Mobile & Multi-Page steps: dock cleanly without clipping
            if (isMobile && targetRect) {
                const isBottomTarget = targetRect.top > viewportSize.h * 0.65;
                if (isBottomTarget) {
                    const targetCenterX = targetRect.left + targetRect.width / 2;
                    return {
                        style: {
                            position: 'fixed',
                            left: 12,
                            right: 12,
                            bottom: Math.max(88, viewportSize.h - targetRect.top + 14),
                            zIndex: 115,
                        },
                        dockArrowLeft: Math.min(
                            Math.max(24, targetCenterX - 12),
                            viewportSize.w - 48
                        ),
                        dockArrowDirection: 'down',
                    };
                }
                const isTopTarget = targetRect.bottom < viewportSize.h * 0.32;
                if (isTopTarget) {
                    const targetCenterX = targetRect.left + targetRect.width / 2;
                    return {
                        style: {
                            position: 'fixed',
                            left: 12,
                            right: 12,
                            top: Math.min(viewportSize.h - 240, targetRect.bottom + 14),
                            zIndex: 115,
                        },
                        dockArrowLeft: Math.min(
                            Math.max(24, targetCenterX - 12),
                            viewportSize.w - 48
                        ),
                        dockArrowDirection: 'up',
                    };
                }
            }

            // Centered floating compact card (used for full-page walkthrough or mobile middle blocks)
            return {
                style: {
                    position: 'fixed',
                    left: '50%',
                    bottom: isMobile ? 84 : 28,
                    transform: 'translateX(-50%)',
                    width: isMobile ? 'calc(100vw - 24px)' : 400,
                    maxWidth: 440,
                    zIndex: 115,
                },
            };
        }

        // Desktop: anchor beside Sidebar / Header / Dashboard section cleanly clamped inside viewport
        const cardW = 352;
        const approxH = 260;
        const margin = 16;
        const hint = currentStep.placementHint || 'bottom';

        if (hint === 'right') {
            const left = Math.min(viewportSize.w - cardW - margin, targetRect.right + 14);
            const top = Math.min(
                Math.max(margin, targetRect.top - 18),
                viewportSize.h - approxH - margin
            );
            return {
                style: { position: 'fixed', top, left, width: cardW, zIndex: 115 },
                dockArrowDirection: 'left',
            };
        }

        if (hint === 'top' || targetRect.bottom + approxH + margin > viewportSize.h) {
            const topAbove = targetRect.top - approxH - 14;
            const top = topAbove >= margin ? topAbove : Math.min(viewportSize.h - approxH - margin, targetRect.bottom + 14);
            const left = Math.min(
                Math.max(margin, targetRect.left + targetRect.width / 2 - cardW / 2),
                viewportSize.w - cardW - margin
            );
            return { style: { position: 'fixed', top, left, width: cardW, zIndex: 115 } };
        }

        const top = Math.min(viewportSize.h - approxH - margin, targetRect.bottom + 14);
        const left = Math.min(
            Math.max(margin, targetRect.left + targetRect.width / 2 - cardW / 2),
            viewportSize.w - cardW - margin
        );
        return { style: { position: 'fixed', top, left, width: cardW, zIndex: 115 } };
    };

    const { style: cardPositionStyle, dockArrowLeft, dockArrowDirection } = getCardPositionStyle();

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            aria-label={isEn ? 'Interactive Workspace Guide' : 'Guia Interativo do Terminal'}
            className="fixed inset-0 z-[105]"
        >
            {/* Dark Backdrop (only needed when no spotlight rect creates its own 9999px shadow mask) */}
            {!spotlightStyle && (
                <div
                    className="fixed inset-0 bg-slate-950/65 backdrop-blur-[2px]"
                    onClick={handleLater}
                />
            )}

            {/* Clicking outside spotlight opens/keeps guard without breaking scroll */}
            {spotlightStyle && (
                <div className="fixed inset-0 z-[108]" onClick={handleLater} />
            )}

            {/* Live Spotlight Highlight Cutout */}
            {spotlightStyle && (
                <div
                    style={spotlightStyle}
                    className="border-2 border-emerald-400 ring-4 ring-emerald-500/20"
                />
            )}

            {/* Compact Responsive Coachmark Card */}
            <div
                ref={cardRef}
                style={cardPositionStyle}
                onClick={(e) => e.stopPropagation()}
                className="mx-auto max-w-md rounded-2xl border border-emerald-500/35 bg-surface/98 p-4 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.8)] backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150"
            >
                {/* Directional Pointer Arrows */}
                {dockArrowDirection === 'down' && dockArrowLeft !== undefined && (
                    <span
                        aria-hidden
                        style={{ left: dockArrowLeft }}
                        className="absolute -bottom-2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-b border-r border-emerald-500/35 bg-surface"
                    />
                )}
                {dockArrowDirection === 'up' && dockArrowLeft !== undefined && (
                    <span
                        aria-hidden
                        style={{ left: dockArrowLeft }}
                        className="absolute -top-2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-l border-t border-emerald-500/35 bg-surface"
                    />
                )}
                {dockArrowDirection === 'left' && (
                    <span
                        aria-hidden
                        className="hidden md:block absolute top-6 -left-2 h-3.5 w-3.5 rotate-45 border-b border-l border-emerald-500/35 bg-surface"
                    />
                )}

                {/* Top Row: Section Badges + Close */}
                <div className="flex items-center justify-between gap-2 pb-2.5">
                    <div className="flex flex-wrap items-center gap-1">
                        {sectionsMeta.map((sec) => {
                            const active = currentStep.section === sec.id;
                            const done = isSectionDone(sec.id);
                            return (
                                <button
                                    key={sec.id}
                                    type="button"
                                    onClick={() => jumpToSection(sec.id)}
                                    className={cn(
                                        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors cursor-pointer',
                                        active
                                            ? 'bg-emerald-500 text-slate-950'
                                            : done
                                              ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                                              : 'border border-line bg-canvas text-fg-subtle hover:text-fg'
                                    )}
                                >
                                    {done && <Check size={10} strokeWidth={3} />}
                                    <span>{isEn ? sec.labelEn : sec.labelPt}</span>
                                </button>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        onClick={handleLater}
                        aria-label={isEn ? 'Remind me later' : 'Ver mais tarde'}
                        className="rounded-lg p-1 text-fg-subtle hover:bg-surface-2 hover:text-fg cursor-pointer shrink-0"
                    >
                        <X size={15} />
                    </button>
                </div>

                {/* Progress Bar */}
                <div className="mb-3 flex items-center gap-2">
                    <div className="h-1 flex-1 rounded-full bg-surface-2 overflow-hidden">
                        <div
                            className="h-full bg-emerald-500 transition-all duration-300"
                            style={{ width: `${progressPct}%` }}
                        />
                    </div>
                    <span className="font-mono text-[10px] font-bold text-fg-subtle tabular-nums">
                        {clampedIndex + 1}/{steps.length}
                    </span>
                </div>

                {/* Concise Content */}
                <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                        <Compass size={12} aria-hidden />
                        <span>
                            {currentStep.section === 'pages'
                                ? isEn
                                    ? 'Live Page Tour'
                                    : 'Tour nas Páginas'
                                : isMobile
                                  ? isEn
                                      ? 'Mobile Touchpoint'
                                      : 'Guia Rápido Mobile'
                                  : isEn
                                    ? 'Interactive Pointer'
                                    : 'Guia Interativo'}
                        </span>
                    </div>
                    <h3 className="text-sm sm:text-base font-extrabold text-fg leading-snug">
                        {isEn ? currentStep.titleEn : currentStep.titlePt}
                    </h3>
                    <p className="text-xs leading-relaxed text-fg-muted">
                        {isEn ? currentStep.descEn : currentStep.descPt}
                    </p>
                </div>

                {/* Primary Controls */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                        {clampedIndex > 0 && (
                            <button
                                type="button"
                                onClick={handlePrev}
                                aria-label={isEn ? 'Previous step' : 'Etapa anterior'}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-canvas text-fg-muted hover:text-fg cursor-pointer"
                            >
                                <ArrowLeft size={14} />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => handleNext(false)}
                            className="inline-flex h-8 items-center gap-1 rounded-xl border border-line bg-canvas px-2.5 text-[11px] font-semibold text-fg-muted hover:text-fg cursor-pointer"
                        >
                            <SkipForward size={12} aria-hidden />
                            <span>{isEn ? 'Skip step' : 'Pular etapa'}</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={() => handleNext(true)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
                    >
                        {isLastStep ? (
                            <>
                                <CheckCircle2 size={13} aria-hidden />
                                <span>{isEn ? 'Finish Tour' : 'Concluir Guia'}</span>
                            </>
                        ) : (
                            <>
                                <span>{isEn ? 'Continue' : 'Prosseguir'}</span>
                                <ArrowRight size={13} aria-hidden />
                            </>
                        )}
                    </button>
                </div>

                {/* Secondary Dismissal Controls */}
                <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[11px]">
                    <button
                        type="button"
                        onClick={handleLater}
                        className="font-semibold text-fg-subtle hover:text-fg transition-colors cursor-pointer"
                    >
                        {isEn ? 'Remind me later' : 'Seguir mais tarde'}
                    </button>
                    <button
                        type="button"
                        onClick={handleNeverShow}
                        className="font-semibold text-fg-subtle hover:text-rose-400 transition-colors cursor-pointer"
                    >
                        {isEn ? "Don't show again" : 'Não quero ver isto'}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};
