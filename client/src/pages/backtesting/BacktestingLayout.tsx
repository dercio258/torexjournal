import { Suspense, useState } from 'react';
import { NavLink, Outlet, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, Crown, FlaskConical, FolderKanban, Layers, LayoutGrid, Lightbulb, Plus, RefreshCw } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { BacktestWorkspaceProvider, useBacktestWorkspace } from './BacktestWorkspaceContext';
import { QuickSessionModal } from '../../components/backtesting/QuickSessionModal';
import { FeatureUpgradeGateCard } from '../../components/subscription/FeatureUpgradeGateCard';
import { StandalonePageSkeleton } from '../../components/ui/Skeleton';
import {
    BASIC_BACKTEST_MAX_SESSIONS,
    canAccessLimitedBacktest,
    canCreateNewBacktestSession,
    normalizePlanTier,
    openWorkspacePlansModal,
} from '../../lib/planGate';

const Nav = () => {
    const { locale } = useLocale();
    const isEn = locale === 'en';
    const { sessions, strategies } = useBacktestWorkspace();
    const [params] = useSearchParams();
    const activeStrategy = params.get('strategy') || params.get('estrategia');
    const qs = activeStrategy ? `?strategy=${encodeURIComponent(activeStrategy)}` : '';

    const items = [
        { to: `/backtesting/sessions${qs}`, label: isEn ? 'Sessions' : 'Sessões', icon: <FolderKanban size={13} />, count: sessions.length },
        { to: '/backtesting/strategies', label: isEn ? 'Playbooks' : 'Estratégias', icon: <Layers size={13} />, count: strategies.length },
        { to: `/backtesting/analytics${qs}`, label: 'Analytics', icon: <LayoutGrid size={13} /> },
        { to: `/backtesting/journal${qs}`, label: isEn ? 'Journal' : 'Diário', icon: <BookOpen size={13} /> },
        { to: '/backtesting/hypotheses', label: isEn ? 'Hypotheses' : 'Hipóteses', icon: <Lightbulb size={13} /> },
    ];
    return (
        <nav
            aria-label={isEn ? 'Backtesting sections' : 'Secções do backtesting'}
            className="flex items-center gap-1 overflow-x-auto no-scrollbar bg-canvas-subtle border border-line-subtle p-1 rounded-lg max-w-full"
        >
            {items.map((it) => (
                <NavLink
                    key={it.to}
                    to={it.to}
                    className={({ isActive }) =>
                        cn(
                            'inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 h-7 text-xs font-semibold transition-colors focus-visible:outline-none',
                            isActive
                                ? 'bg-surface-2 text-fg border border-line'
                                : 'text-fg-muted hover:text-fg border border-transparent'
                        )
                    }
                >
                    {({ isActive }) => (
                        <>
                            <span aria-hidden className={isActive ? 'text-accent-fg' : 'text-fg-subtle'}>
                                {it.icon}
                            </span>
                            <span>{it.label}</span>
                            {it.count !== undefined && (
                                <span
                                    className={cn(
                                        'rounded px-1.5 py-0.5 text-[10px] tabular-nums leading-none',
                                        isActive
                                            ? 'bg-accent/15 text-accent-fg'
                                            : 'bg-surface-3 text-fg-subtle'
                                    )}
                                >
                                    {it.count}
                                </span>
                            )}
                        </>
                    )}
                </NavLink>
            ))}
        </nav>
    );
};

const SubHeader = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { locale } = useLocale();
    const isEn = locale === 'en';
    const { sessions, isCloudSyncing, localDbStats } = useBacktestWorkspace();
    const [params] = useSearchParams();
    const [quickModalOpen, setQuickModalOpen] = useState(false);
    const activeStrategy = params.get('strategy') || params.get('estrategia');
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const isBasicTier = normalizePlanTier(user?.tier) === 'BASIC';
    const canCreateSession = canCreateNewBacktestSession(user?.tier, sessions.length);
    const usedBasicSessions = Math.min(sessions.length, BASIC_BACKTEST_MAX_SESSIONS);

    const statusLabel = isCloudSyncing
        ? isEn
            ? 'Syncing…'
            : 'A sincronizar…'
        : isOffline || localDbStats.pendingOutboxCount > 0
          ? isEn
              ? `Offline (${localDbStats.pendingOutboxCount})`
              : `Offline (${localDbStats.pendingOutboxCount})`
          : isEn
            ? 'Cloud synced'
            : 'Guardado na nuvem';

    const handleNewSessionClick = () => {
        if (!canCreateSession) {
            openWorkspacePlansModal('backtest_session_limit', {
                usedSessions: sessions.length,
                maxSessions: BASIC_BACKTEST_MAX_SESSIONS,
            });
            return;
        }
        setQuickModalOpen(true);
    };

    return (
        <>
            {isBasicTier && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                            <FlaskConical size={14} />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-bold text-fg leading-snug">
                                {isEn
                                    ? `Basic Test Mode · ${usedBasicSessions}/${BASIC_BACKTEST_MAX_SESSIONS} Backtest/Replay session`
                                    : `Modo Teste (Plano Básico) · ${usedBasicSessions}/${BASIC_BACKTEST_MAX_SESSIONS} sessão de Backtest/Replay`}
                            </p>
                            <p className="text-[11px] text-fg-muted leading-snug">
                                {canCreateSession
                                    ? isEn
                                        ? 'Run 1 real backtest session with any symbol or imported trades.'
                                        : 'Crie 1 sessão real de backtest ou replay usando qualquer ativo ou dados importados.'
                                    : isEn
                                      ? 'Your 1 test session is active. Upgrade to Pro for unlimited sessions, or delete it to test another setup.'
                                      : 'A sua sessão de teste está ativa. Atualize para Pro para sessões ilimitadas ou exclua-a para testar outro ativo.'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => openWorkspacePlansModal('backtest_basic_banner')}
                        className="inline-flex items-center gap-1.5 h-7 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-[11px] font-bold text-amber-300 transition-colors cursor-pointer shrink-0"
                    >
                        <Crown size={12} />
                        <span>{isEn ? 'Upgrade to Pro' : 'Liberar Pro'}</span>
                    </button>
                </div>
            )}
            <div className="rounded-xl border border-line bg-surface p-2.5 sm:px-3.5 flex flex-wrap items-center justify-between gap-2.5">
                <Nav />
                <div className="flex shrink-0 items-center gap-2 ml-auto">
                    <div
                        className="hidden lg:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-line-subtle bg-canvas-subtle text-[11px] font-medium text-fg-muted"
                        title={
                            localDbStats.pendingOutboxCount > 0
                                ? isEn
                                    ? `${localDbStats.pendingOutboxCount} session(s) queued in local offline outbox`
                                    : `${localDbStats.pendingOutboxCount} sessão(ões) aguardando rede na fila local`
                                : isEn
                                  ? `Local Cache: ${localDbStats.totalCachedCandles.toLocaleString('en-US')} bars in ${localDbStats.candleBatchesCount} batches · Cloud synced`
                                  : `Cache Local: ${localDbStats.totalCachedCandles.toLocaleString('pt-BR')} velas em ${localDbStats.candleBatchesCount} lotes · Sincronizado na nuvem`
                        }
                    >
                        {isCloudSyncing ? (
                            <RefreshCw size={11} className="animate-spin text-accent-fg shrink-0" />
                        ) : (
                            <span
                                className={cn(
                                    'w-1.5 h-1.5 rounded-full shrink-0',
                                    isOffline || localDbStats.pendingOutboxCount > 0
                                        ? 'bg-amber-500'
                                        : 'bg-emerald-500'
                                )}
                            />
                        )}
                        <span>{statusLabel}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => navigate('/backtesting/strategies?new=1')}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-canvas-subtle hover:bg-surface-2 border border-line text-xs font-semibold text-fg transition-colors cursor-pointer"
                    >
                        <Layers size={13} className="text-fg-muted" />
                        <span>{isEn ? 'New Playbook' : 'Nova estratégia'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleNewSessionClick}
                        title={
                            !canCreateSession
                                ? isEn
                                    ? 'Basic plan allows 1 test session. Upgrade to Pro for more.'
                                    : 'O plano Básico permite 1 sessão de teste. Faça upgrade para Pro para criar mais.'
                                : undefined
                        }
                        className={cn(
                            'inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold transition-opacity cursor-pointer',
                            canCreateSession
                                ? 'bg-accent hover:opacity-95 text-accent-on'
                                : 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-300'
                        )}
                    >
                        {canCreateSession ? <Plus size={14} /> : <Crown size={13} />}
                        <span>
                            {canCreateSession
                                ? isEn
                                    ? 'New Session'
                                    : 'Nova sessão'
                                : isEn
                                  ? 'Limit (1/1) · Upgrade'
                                  : 'Limite (1/1) · Pro'}
                        </span>
                    </button>
                </div>
            </div>
            <QuickSessionModal
                open={quickModalOpen}
                initialStrategyId={activeStrategy}
                onClose={() => setQuickModalOpen(false)}
            />
        </>
    );
};

/** Shell for every /backtesting page except the full-screen replay terminal. */
export const BacktestingLayout = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const hasBacktestAccess = canAccessLimitedBacktest(user?.tier);

    if (!hasBacktestAccess) {
        return (
            <FeatureUpgradeGateCard
                featureKey="backtesting_workspace"
                title="Backtesting & Trade Replay disponíveis a partir do Plano Básico"
                titleEn="Backtesting & Trade Replay Require an Active Plan"
                description="Ative o plano Básico (1 sessão real de teste), Pro ou Premium para testar estratégias em replay candle a candle com dados históricos ou importados."
                descriptionEn="Activate Basic (1 real test session), Pro, or Premium to run candle-by-candle replay using market or imported data."
                bullets={[
                    'Plano Básico: 1 sessão real de backteste/replay para testes',
                    'Plano Pro: 10 sessões de backteste/mês + Trade Replay completo',
                    'Plano Premium: 100 sessões automáticas/mês + Modo Offline',
                    'Analytics, diário visual candle a candle e hipóteses',
                ]}
                bulletsEn={[
                    'Basic Plan: 1 real backtest/replay test session',
                    'Pro Plan: 10 backtesting runs / month + full Trade Replay',
                    'Premium Plan: 100 automated runs / month + Offline Mode',
                    'Candle-by-candle Replay Journal & Analytics',
                ]}
                onBack={() => navigate('/dashboard')}
                backLabel="Voltar à Dashboard"
                backLabelEn="Back to Dashboard"
            />
        );
    }

    return (
        <BacktestWorkspaceProvider>
            <div className="w-full space-y-3 pb-8">
                <SubHeader />
                <Suspense fallback={<StandalonePageSkeleton />}>
                    <Outlet />
                </Suspense>
            </div>
        </BacktestWorkspaceProvider>
    );
};
