import React, { useMemo, useCallback, useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { KLineChartProTerminal, SessionStateSyncPayload } from '../components/KLineChartProTerminal';
import {
    generateUuid,
    getBacktestSessionById,
    loadBacktestSessions,
    saveBacktestSessions,
    loadBacktestStrategies,
    updateBacktestSession,
    BacktestReplaySession,
} from '../services/backtestWorkspaceStore';
import { getCurrentUserScope } from '../services/offlineDb';
import {
    BACKTEST_SNAPSHOT_SCHEMA_VERSION,
    normalizeSnapshotToV2,
    pickNewestSnapshot,
    readLocalReplaySnapshot,
    writeLocalReplaySnapshot,
} from '../services/backtestSessionSnapshot';
import {
    fetchSessionFromBackendRedisPostgres,
    flushSessionBeforeUnload,
    loadEncryptedSessionFromIDB,
    saveEncryptedSessionToIDB,
    SessionVaultData,
    syncSessionToBackendRedisPostgres,
} from '../services/historicalBatchCache';
import { useAccount } from '../context/AccountContext';
import { useAuth } from '../context/AuthContext';
import { getCurrentLocale } from '../context/LocaleContext';
import { ReplayTerminalSkeleton } from '../components/ui/Skeleton';
import { MobileBottomDock } from '../components/MobileBottomDock';
import { FeatureUpgradeGateCard } from '../components/subscription/FeatureUpgradeGateCard';
import {
    canAccessLimitedBacktest,
    canOpenBacktestSession,
    canUseReplayOfflineMode,
    normalizePlanTier,
} from '../lib/planGate';
import { BarChart3, FolderKanban, Layers, LayoutDashboard, Monitor } from 'lucide-react';
import { useReplaySessionStore } from '../store/useReplaySessionStore';
import { useOfflineSyncStore } from '../store/useOfflineSyncStore';
import api from '../api';

export const BacktestReplaySessionPage: React.FC = () => {
    const { sessionId } = useParams<{ sessionId: string }>();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { selectedAccountId } = useAccount();
    const { user } = useAuth();
    const normalizedTier = normalizePlanTier(user?.tier);
    const isOnline = useOfflineSyncStore((s) => s.isOnline);
    const canReplayOffline = canUseReplayOfflineMode(user?.tier);
    const [, setIsFullscreen] = useState(false);
    const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
        typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false,
    );

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mql = window.matchMedia('(max-width: 767px)');
        const onChange = (ev: MediaQueryListEvent) => setIsMobileViewport(ev.matches);
        setIsMobileViewport(mql.matches);
        mql.addEventListener('change', onChange);
        return () => mql.removeEventListener('change', onChange);
    }, []);

    const deepLinkSymbol = searchParams.get('symbol')?.trim().toUpperCase() || undefined;
    const deepLinkTf = searchParams.get('tf')?.trim() || undefined;
    const deepLinkTradeId = searchParams.get('tradeId')?.trim() || undefined;
    const rawDeepLinkTs = Number(searchParams.get('ts'));
    const deepLinkTimestamp =
        Number.isFinite(rawDeepLinkTs) && rawDeepLinkTs > 0 ? rawDeepLinkTs : undefined;

    const { session, needsInitialPersist } = useMemo<{
        session: BacktestReplaySession;
        needsInitialPersist: boolean;
    }>(() => {
        const targetId = sessionId || generateUuid();
        const existing = getBacktestSessionById(targetId);
        if (existing) return { session: existing, needsInitialPersist: false };

        const isEn = getCurrentLocale() === 'en';
        const strategies = loadBacktestStrategies();
        const strat = strategies[0];
        const now = new Date();
        const twoWeeksAgo = new Date(Date.now() - 86400000 * 14);
        const created: BacktestReplaySession = {
            id: targetId,
            name: isEn
                ? `Replay Session #${targetId.slice(0, 6).toUpperCase()}`
                : `Sessão Replay #${targetId.slice(0, 6).toUpperCase()}`,
            strategyId: strat?.id || 'default-strategy',
            strategyName: strat?.name || 'Playbook',
            status: 'ACTIVE',
            primarySymbol: strat?.primarySymbol || 'XAUUSD',
            pairs: strat?.symbols?.length ? strat.symbols : ['XAUUSD', 'GBPUSD', 'EURUSD'],
            timeframe: strat?.defaultTimeframe || '15m',
            secondaryTimeframe: '1h',
            fromDate: twoWeeksAgo.toISOString().slice(0, 10),
            toDate: now.toISOString().slice(0, 10),
            keepEndFollowingToday: true,
            randomStartDate: false,
            startingCapital: strat?.startingCapital || 100000,
            riskPerTrade: strat?.riskPerTrade || 1.0,
            rrTarget: strat?.rrTarget || 2.0,
            fundedMode: {
                enabled: false,
                profitTargetPct: 10,
                maxDailyLossPct: 5,
                maxTotalLossPct: 10,
            },
            currentBalance: strat?.startingCapital || 100000,
            netPnl: 0,
            closedTradesCount: 0,
            winsCount: 0,
            lossesCount: 0,
            winRate: 0,
            profitFactor: 0,
            expectancy: 0,
            avgR: 0,
            maxDrawdown: 0,
            maxDrawdownPct: 0,
            timeInvestedSeconds: 0,
            orders: [],
            journalNotes: '',
            replayTimestamp: null,
            spread: 0,
            commission: 0,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
        };
        return { session: created, needsInitialPersist: true };
    }, [sessionId]);

    const existingSessionIds = useMemo(
        () => loadBacktestSessions().map((s) => s.id),
        [sessionId],
    );
    const isBlockedByPlan =
        !canAccessLimitedBacktest(user?.tier) ||
        !canOpenBacktestSession(user?.tier, session.id, existingSessionIds);

    useEffect(() => {
        if (!needsInitialPersist || isBlockedByPlan) return;
        const alreadyStored = getBacktestSessionById(session.id);
        if (!alreadyStored) {
            const all = loadBacktestSessions();
            saveBacktestSessions([session, ...all]);
        }
    }, [needsInitialPersist, session, isBlockedByPlan]);

    const isHydratingRef = useRef<boolean>(true);
    const [resolvedSession, setResolvedSession] = useState<BacktestReplaySession | null>(null);

    const latestVaultRef = useRef<SessionVaultData>({
        schemaVersion: BACKTEST_SNAPSHOT_SCHEMA_VERSION,
        revision: session.revision ?? 0,
        sessionId: session.id,
        name: session.name,
        strategyName: session.strategyName,
        primarySymbol: session.primarySymbol,
        timeframe: session.timeframe,
        secondaryTimeframe: session.secondaryTimeframe,
        auxPeriodTexts: session.auxPeriodTexts,
        timezone: session.timezone,
        dataSource: session.dataSource,
        layoutMode: session.layoutMode,
        selectedCandleStyle: session.selectedCandleStyle,
        replayActive: session.replayActive,
        syncEnabled: session.syncEnabled,
        yAxis: session.yAxis,
        drawingTools: session.drawingTools,
        ticketDefaults: session.ticketDefaults,
        pairs: session.pairs,
        fromDate: session.fromDate,
        toDate: session.toDate,
        orders: session.orders,
        drawings: session.drawings,
        drawnItems: session.drawnItems,
        drawingStylesById: session.drawingStylesById,
        overlayGeometries: session.overlayGeometries,
        activeIndicators: session.activeIndicators,
        indicatorParamsByCode: session.indicatorParamsByCode,
        sessionScreenshots: session.sessionScreenshots,
        journalNotes: session.journalNotes,
        journalTitle: session.journalTitle,
        journalMarketBias: session.journalMarketBias,
        journalPsychCheck: session.journalPsychCheck,
        journalImages: session.journalImages,
        replayTimestamp: session.replayTimestamp,
        currentBalance: session.currentBalance,
        netPnl: session.netPnl,
        closedTradesCount: session.closedTradesCount,
        winsCount: session.winsCount,
        lossesCount: session.lossesCount,
        winRate: session.winRate,
        profitFactor: session.profitFactor,
        expectancy: session.expectancy,
        avgR: session.avgR,
        maxDrawdown: session.maxDrawdown,
        maxDrawdownPct: session.maxDrawdownPct,
        timeInvestedSeconds: session.timeInvestedSeconds,
        spread: session.spread,
        commission: session.commission,
    });

    // Deterministic Pre-Mount Hydration Gate:
    // Resolves max(revision, updatedAtMs) across Local Vault, Workspace Store, Encrypted IndexedDB, and Redis/PostgreSQL
    // BEFORE mounting KLineChartProTerminal so auto-save never overwrites newer state.
    useEffect(() => {
        if (isBlockedByPlan) return;
        let active = true;
        isHydratingRef.current = true;
        setResolvedSession(null);

        (async () => {
            const localTerminalSnap = readLocalReplaySnapshot(session.id);
            const workspaceHubSnap = normalizeSnapshotToV2(session, session.id);

            const timeoutFallback: [
                { data: SessionVaultData | null; digestHex: string; updatedAt: number | null },
                any | null,
            ] = [{ data: null, digestHex: '', updatedAt: null }, null];

            const knownFullRevision = session._isSlimSummary
                ? localTerminalSnap?.revision
                : Math.max(localTerminalSnap?.revision ?? 0, workspaceHubSnap?.revision ?? 0);

            const [idbVault, remoteSession] = await Promise.race([
                Promise.all([
                    loadEncryptedSessionFromIDB(session.id),
                    fetchSessionFromBackendRedisPostgres(session.id, knownFullRevision),
                ]),
                new Promise<typeof timeoutFallback>((resolve) =>
                    setTimeout(() => resolve(timeoutFallback), 6000)
                ),
            ]);
            if (!active) return;

            const vaultData = idbVault.data;
            const validRemoteSession =
                remoteSession && !remoteSession.unchanged ? remoteSession : null;
            const remoteCfg = validRemoteSession?.config || {};

            const idbSnap = vaultData
                ? normalizeSnapshotToV2(
                      {
                          ...vaultData,
                          updatedAtMs: idbVault.updatedAt ?? undefined,
                      },
                      session.id
                  )
                : null;

            const remoteSnap = validRemoteSession
                ? normalizeSnapshotToV2(
                      {
                          ...remoteCfg,
                          primarySymbol: validRemoteSession.symbol || remoteCfg.primarySymbol || session.primarySymbol,
                          journalNotes: validRemoteSession.notes ?? remoteCfg.journalNotes ?? session.journalNotes,
                          updatedAt: validRemoteSession.updatedAt,
                      },
                      session.id
                  )
                : null;

            const isSlimHubSnap =
                (session._isSlimSummary || (workspaceHubSnap?.orders?.length ?? 0) === 0) &&
                Boolean(localTerminalSnap || idbSnap || remoteSnap);

            const winner = pickNewestSnapshot(
                localTerminalSnap,
                idbSnap,
                remoteSnap,
                isSlimHubSnap ? null : workspaceHubSnap
            );

            if (winner) {
                // Preserve full IndexedDB screenshot set when localStorage capped inline screenshots to 3
                const bestScreenshots =
                    Array.isArray(vaultData?.sessionScreenshots) &&
                    vaultData.sessionScreenshots.length > winner.sessionScreenshots.length
                        ? vaultData.sessionScreenshots
                        : winner.sessionScreenshots;

                const canonicalWinner = {
                    ...winner,
                    sessionScreenshots: bestScreenshots,
                };

                const resolvedBalance =
                    vaultData?.currentBalance ??
                    validRemoteSession?.results?.currentBalance ??
                    session.currentBalance;
                const resolvedNetPnl =
                    vaultData?.netPnl ?? validRemoteSession?.results?.netPnl ?? session.netPnl;
                const resolvedTimeInvested = Math.max(
                    session.timeInvestedSeconds || 0,
                    vaultData?.timeInvestedSeconds || 0,
                    Number(remoteCfg.timeInvestedSeconds) || 0
                );

                const sessionPatch: Partial<BacktestReplaySession> = {
                    schemaVersion: BACKTEST_SNAPSHOT_SCHEMA_VERSION,
                    revision: canonicalWinner.revision,
                    primarySymbol: canonicalWinner.ticker || session.primarySymbol,
                    timeframe: canonicalWinner.periodText || session.timeframe,
                    secondaryTimeframe: canonicalWinner.secondaryPeriodText || session.secondaryTimeframe,
                    auxPeriodTexts: canonicalWinner.auxPeriodTexts ?? session.auxPeriodTexts,
                    timezone: canonicalWinner.timezone ?? session.timezone,
                    dataSource: canonicalWinner.dataSource,
                    layoutMode: canonicalWinner.layoutMode,
                    selectedCandleStyle: canonicalWinner.selectedCandleStyle,
                    replayActive: canonicalWinner.replayActive,
                    syncEnabled: canonicalWinner.syncEnabled,
                    yAxis: canonicalWinner.yAxis,
                    drawingTools: canonicalWinner.drawingTools,
                    ticketDefaults: canonicalWinner.ticketDefaults,
                    orders: canonicalWinner.orders,
                    drawings: canonicalWinner.drawings,
                    drawnItems: canonicalWinner.drawnItems,
                    drawingStylesById: canonicalWinner.drawingStylesById,
                    overlayGeometries: canonicalWinner.overlayGeometries,
                    activeIndicators: canonicalWinner.activeIndicators,
                    indicatorParamsByCode: canonicalWinner.indicatorParamsByCode,
                    sessionScreenshots: canonicalWinner.sessionScreenshots,
                    journalNotes: canonicalWinner.journalNotes,
                    journalTitle: canonicalWinner.journalTitle ?? session.journalTitle,
                    journalMarketBias: canonicalWinner.journalMarketBias ?? session.journalMarketBias,
                    journalPsychCheck: canonicalWinner.journalPsychCheck ?? session.journalPsychCheck,
                    journalImages: canonicalWinner.journalImages ?? session.journalImages,
                    replayTimestamp: canonicalWinner.replayTimestamp,
                    spread: canonicalWinner.spread,
                    commission: canonicalWinner.commission,
                    currentBalance: resolvedBalance,
                    netPnl: resolvedNetPnl,
                    timeInvestedSeconds: resolvedTimeInvested,
                    _isSlimSummary: false,
                };

                writeLocalReplaySnapshot(session.id, canonicalWinner);
                const persisted = updateBacktestSession(session.id, sessionPatch);
                const merged: BacktestReplaySession = persisted || { ...session, ...sessionPatch };

                latestVaultRef.current = {
                    ...latestVaultRef.current,
                    schemaVersion: BACKTEST_SNAPSHOT_SCHEMA_VERSION,
                    revision: merged.revision ?? 0,
                    primarySymbol: merged.primarySymbol,
                    timeframe: merged.timeframe,
                    secondaryTimeframe: merged.secondaryTimeframe,
                    dataSource: merged.dataSource,
                    layoutMode: merged.layoutMode,
                    selectedCandleStyle: merged.selectedCandleStyle,
                    replayActive: merged.replayActive,
                    syncEnabled: merged.syncEnabled,
                    yAxis: merged.yAxis,
                    drawingTools: merged.drawingTools,
                    ticketDefaults: merged.ticketDefaults,
                    orders: merged.orders,
                    drawings: merged.drawings,
                    drawnItems: merged.drawnItems,
                    drawingStylesById: merged.drawingStylesById,
                    overlayGeometries: merged.overlayGeometries,
                    activeIndicators: merged.activeIndicators,
                    indicatorParamsByCode: merged.indicatorParamsByCode,
                    sessionScreenshots: merged.sessionScreenshots,
                    journalNotes: merged.journalNotes,
                    replayTimestamp: merged.replayTimestamp,
                    currentBalance: merged.currentBalance,
                    netPnl: merged.netPnl,
                    timeInvestedSeconds: merged.timeInvestedSeconds,
                    spread: merged.spread,
                    commission: merged.commission,
                };

                isHydratingRef.current = false;
                setResolvedSession(merged);
            } else {
                isHydratingRef.current = false;
                setResolvedSession(session);
            }
        })();

        return () => {
            active = false;
        };
    }, [session.id, isBlockedByPlan]);

    const handleSessionStateSync = useCallback(
        async (payload: SessionStateSyncPayload): Promise<boolean> => {
            if (isHydratingRef.current) return false;
            const current = getBacktestSessionById(session.id);
            const prevTime = current?.timeInvestedSeconds || session.timeInvestedSeconds || 0;
            const nextTime = prevTime + (payload.deltaSeconds || 0);

            updateBacktestSession(session.id, {
                schemaVersion: BACKTEST_SNAPSHOT_SCHEMA_VERSION,
                revision: payload.revision,
                currentBalance: payload.currentBalance,
                netPnl: payload.netPnl,
                closedTradesCount: payload.closedTradesCount,
                winsCount: payload.winsCount,
                lossesCount: payload.lossesCount,
                winRate: payload.winRate,
                profitFactor: payload.profitFactor,
                expectancy: payload.expectancy,
                avgR: payload.avgR,
                maxDrawdown: payload.maxDrawdown,
                maxDrawdownPct: payload.maxDrawdownPct,
                orders: payload.orders,
                drawings: payload.drawings,
                drawnItems: payload.drawnItems,
                drawingStylesById: payload.drawingStylesById,
                overlayGeometries: payload.overlayGeometries,
                activeIndicators: payload.activeIndicators,
                indicatorParamsByCode: payload.indicatorParamsByCode,
                selectedCandleStyle: payload.selectedCandleStyle,
                layoutMode: payload.layoutMode,
                dataSource: payload.dataSource,
                replayActive: payload.replayActive,
                syncEnabled: payload.syncEnabled,
                yAxis: payload.yAxis,
                drawingTools: payload.drawingTools,
                ticketDefaults: payload.ticketDefaults,
                sessionScreenshots: payload.sessionScreenshots,
                journalNotes: payload.journalNotes,
                replayTimestamp: payload.replayTimestamp,
                primarySymbol: payload.primarySymbol,
                timeframe: payload.timeframe,
                secondaryTimeframe: payload.secondaryTimeframe || session.secondaryTimeframe,
                auxPeriodTexts: payload.auxPeriodTexts ?? session.auxPeriodTexts,
                timezone: payload.timezone ?? session.timezone,
                spread: payload.spread,
                commission: payload.commission,
                timeInvestedSeconds: nextTime,
            });

            const vaultPayload: SessionVaultData = {
                schemaVersion: BACKTEST_SNAPSHOT_SCHEMA_VERSION,
                revision: payload.revision,
                sessionId: session.id,
                name: session.name,
                strategyName: session.strategyName,
                primarySymbol: payload.primarySymbol,
                timeframe: payload.timeframe,
                secondaryTimeframe: payload.secondaryTimeframe || session.secondaryTimeframe,
                auxPeriodTexts: payload.auxPeriodTexts ?? session.auxPeriodTexts,
                timezone: payload.timezone ?? session.timezone,
                dataSource: payload.dataSource,
                layoutMode: payload.layoutMode,
                selectedCandleStyle: payload.selectedCandleStyle,
                replayActive: payload.replayActive,
                syncEnabled: payload.syncEnabled,
                yAxis: payload.yAxis,
                drawingTools: payload.drawingTools,
                ticketDefaults: payload.ticketDefaults,
                pairs: session.pairs,
                fromDate: session.fromDate,
                toDate: session.toDate,
                orders: payload.orders,
                drawings: payload.drawings,
                drawnItems: payload.drawnItems,
                drawingStylesById: payload.drawingStylesById,
                overlayGeometries: payload.overlayGeometries,
                activeIndicators: payload.activeIndicators,
                indicatorParamsByCode: payload.indicatorParamsByCode,
                sessionScreenshots: payload.sessionScreenshots,
                quantMetrics: payload.quantMetrics,
                journalNotes: payload.journalNotes,
                journalTitle: current?.journalTitle ?? session.journalTitle,
                journalMarketBias: current?.journalMarketBias ?? session.journalMarketBias,
                journalPsychCheck: current?.journalPsychCheck ?? session.journalPsychCheck,
                journalImages: current?.journalImages ?? session.journalImages,
                replayTimestamp: payload.replayTimestamp,
                currentBalance: payload.currentBalance,
                netPnl: payload.netPnl,
                closedTradesCount: payload.closedTradesCount,
                winsCount: payload.winsCount,
                lossesCount: payload.lossesCount,
                winRate: payload.winRate,
                profitFactor: payload.profitFactor,
                expectancy: payload.expectancy,
                avgR: payload.avgR,
                maxDrawdown: payload.maxDrawdown,
                maxDrawdownPct: payload.maxDrawdownPct,
                timeInvestedSeconds: nextTime,
                spread: payload.spread,
                commission: payload.commission,
                updatedAt: new Date().toISOString(),
            };
            latestVaultRef.current = vaultPayload;

            // Encrypt per-session in IndexedDB (AES-256-GCM) and sync to Redis + PostgreSQL
            try {
                const { digestHex } = await saveEncryptedSessionToIDB(session.id, vaultPayload);
                return await syncSessionToBackendRedisPostgres(
                    { ...vaultPayload, encryptedDigest: digestHex },
                    selectedAccountId !== 'all' ? selectedAccountId : undefined
                );
            } catch (_) {
                return false;
            }
        },
        [session, selectedAccountId]
    );

    // Guaranteed flush on beforeunload, pagehide, visibilitychange (tab hidden), and unmount
    useEffect(() => {
        if (isBlockedByPlan) return;
        const accountParam = selectedAccountId !== 'all' ? selectedAccountId : undefined;

        const canFlushAuthenticatedSession = () =>
            typeof localStorage !== 'undefined' &&
            Boolean(localStorage.getItem('token')) &&
            getCurrentUserScope() !== 'anon';

        const handleUnload = () => {
            if (isHydratingRef.current || !canFlushAuthenticatedSession()) return;
            flushSessionBeforeUnload(latestVaultRef.current, accountParam);
        };

        const handleVisibilityChange = () => {
            if (isHydratingRef.current || !canFlushAuthenticatedSession()) return;
            if (document.visibilityState === 'hidden') {
                flushSessionBeforeUnload(latestVaultRef.current, accountParam);
            }
        };

        window.addEventListener('beforeunload', handleUnload);
        window.addEventListener('pagehide', handleUnload);
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            window.removeEventListener('beforeunload', handleUnload);
            window.removeEventListener('pagehide', handleUnload);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            if (!isHydratingRef.current && canFlushAuthenticatedSession()) {
                flushSessionBeforeUnload(latestVaultRef.current, accountParam);
            }
            useReplaySessionStore.getState().clearSessionMemory();
        };
    }, [selectedAccountId, isBlockedByPlan]);

    const handleSaveReplaySessionToBackend = useCallback(
        async (sessionPayload: any) => {
            const { digestHex } = await saveEncryptedSessionToIDB(session.id, latestVaultRef.current);
            await api.post(
                '/dashboard/backtest/session-sync',
                {
                    ...latestVaultRef.current,
                    ...sessionPayload,
                    sessionId: session.id,
                    name: session.name,
                    strategy: session.strategyName,
                    encryptedDigest: digestHex,
                },
                {
                    params: { accountId: selectedAccountId !== 'all' ? selectedAccountId : undefined },
                }
            );
        },
        [session.id, session.name, session.strategyName, selectedAccountId]
    );

    if (isBlockedByPlan) {
        const isBasicLimitReached = normalizedTier === 'BASIC';
        return (
            <div className="min-h-screen bg-canvas flex items-center justify-center px-4 py-8">
                <FeatureUpgradeGateCard
                    featureKey={isBasicLimitReached ? 'backtest_session_limit' : 'trade_replay_terminal'}
                    title={
                        isBasicLimitReached
                            ? 'Limite de 1 sessão de teste atingido no Plano Básico'
                            : 'Trade Replay disponível a partir do Plano Básico'
                    }
                    titleEn={
                        isBasicLimitReached
                            ? 'Basic Plan 1-Session Test Limit Reached'
                            : 'Trade Replay Requires an Active Plan'
                    }
                    description={
                        isBasicLimitReached
                            ? 'O plano Básico inclui 1 sessão real de Backtest/Replay para testes. Atualize para Pro ou Premium para criar sessões ilimitadas, ou gerencie a sua sessão atual em Sessões.'
                            : 'Ative o plano Básico (1 sessão real de teste), Pro ou Premium para abrir o terminal de Trade Replay.'
                    }
                    descriptionEn={
                        isBasicLimitReached
                            ? 'Basic plan includes 1 real Backtest/Replay test session. Upgrade to Pro or Premium for unlimited sessions, or manage your current test session under Sessions.'
                            : 'Activate Basic (1 real test session), Pro, or Premium to open the Trade Replay terminal.'
                    }
                    bullets={[
                        'Plano Básico: 1 sessão real de teste com qualquer ativo ou dados importados',
                        'Plano Pro: 10 sessões automáticas de backteste / mês',
                        'Plano Premium: 100 sessões automáticas de backteste / mês + Modo Offline',
                        'Diário visual candle a candle com captura de screenshots',
                    ]}
                    bulletsEn={[
                        'Basic Plan: 1 real test session with any asset or imported data',
                        'Pro Plan: 10 automated backtesting runs / month',
                        'Premium Plan: 100 automated backtesting runs / month + Offline Mode',
                        'Candle-by-candle Replay Journal with screenshots',
                    ]}
                    onBack={() => navigate(isBasicLimitReached ? '/backtesting/sessions' : '/dashboard')}
                    backLabel={isBasicLimitReached ? 'Ver minha sessão de teste' : 'Voltar à Dashboard'}
                    backLabelEn={isBasicLimitReached ? 'Open my test session' : 'Back to Dashboard'}
                />
            </div>
        );
    }

    if (!isOnline && !canReplayOffline) {
        return (
            <div className="min-h-screen bg-canvas flex items-center justify-center px-4 py-8">
                <FeatureUpgradeGateCard
                    requiredPlan="PREMIUM"
                    featureKey="replay_offline_mode"
                    title="Modo Offline no Trade Replay exclusivo do Plano Premium"
                    titleEn="Offline Trade Replay Requires Premium Plan"
                    description="No plano Pro o Modo Offline está ativo nas demais secções, mas o terminal de Trade Replay Offline é exclusivo do plano Premium."
                    descriptionEn="On the Pro plan Offline Mode is active in all other sections, while Offline Trade Replay is exclusive to the Premium plan."
                    bullets={[
                        'Plano Pro: Modo Offline completo exceto Trade Replay',
                        'Plano Premium: Modo Offline integral até no Trade Replay',
                        'Cache histórico local e cofre encriptado de sessões offline',
                        '100 sessões automáticas de Backteste / mês',
                    ]}
                    bulletsEn={[
                        'Pro Plan: Offline Mode in all sections except Trade Replay',
                        'Premium Plan: Full Offline Mode including Trade Replay',
                        'Local historical candle cache & encrypted offline sessions',
                        '100 automated Backtesting runs / month',
                    ]}
                    onBack={() => navigate('/dashboard')}
                    backLabel="Voltar à Dashboard"
                    backLabelEn="Back to Dashboard"
                />
            </div>
        );
    }

    if (isMobileViewport) {
        const isEn = getCurrentLocale() === 'en';
        return (
            <div className="min-h-screen bg-canvas text-fg flex flex-col justify-center px-4 py-10 pb-28">
                <div className="mx-auto w-full max-w-md rounded-2xl border border-line bg-surface/90 p-6 shadow-xl space-y-5 backdrop-blur-xl">
                    <div className="flex items-start gap-3.5">
                        <div className="w-11 h-11 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent-fg shrink-0">
                            <Monitor size={22} />
                        </div>
                        <div className="space-y-1">
                            <span className="inline-block rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-400">
                                {isEn ? 'Desktop Only Replay' : 'Replay Exclusivo Desktop'}
                            </span>
                            <h2 className="text-base font-bold text-fg leading-snug">
                                {isEn
                                    ? 'Interactive Bar-by-Bar Charting Requires Desktop'
                                    : 'O Replay e os Gráficos de Backteste estão disponíveis apenas no Desktop'}
                            </h2>
                        </div>
                    </div>

                    <p className="text-xs leading-relaxed text-fg-muted">
                        {isEn
                            ? 'Tick-by-tick candlestick replay and multi-pane drawing tools are reserved for wider screens. On mobile, you can still create and manage sessions, inspect strategy playbooks, and review session analytics.'
                            : 'Para garantir precisão institucional, o terminal gráfico de replay e ferramentas de desenho operam apenas em ecrãs Desktop. No telemóvel pode gerir sessões, editar estratégias e consultar métricas completas.'}
                    </p>

                    <div className="rounded-xl bg-canvas-subtle border border-line-subtle p-3 space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                            {isEn ? 'Selected Session' : 'Sessão Selecionada'}
                        </div>
                        <div className="text-xs font-semibold text-fg truncate">
                            {session.name} · {session.primarySymbol} ({session.timeframe})
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                        <button
                            type="button"
                            onClick={() => navigate(`/backtesting/sessions/${session.id}`)}
                            className="w-full h-10 px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-on text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                            <BarChart3 size={15} />
                            <span>{isEn ? 'Open Session Analytics' : 'Ver Métricas da Sessão'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate('/backtesting/sessions')}
                            className="w-full h-10 px-4 rounded-xl bg-surface-2 hover:bg-surface-3 border border-line text-fg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                            <FolderKanban size={15} />
                            <span>{isEn ? 'Manage Backtest Sessions' : 'Gerir Sessões de Backteste'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate('/backtesting/strategies')}
                            className="w-full h-10 px-4 rounded-xl bg-surface-2 hover:bg-surface-3 border border-line text-fg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                            <Layers size={15} />
                            <span>{isEn ? 'Manage Strategies & Playbooks' : 'Gerir Estratégias & Hipóteses'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate('/dashboard')}
                            className="w-full h-9 px-4 rounded-xl text-fg-muted hover:text-fg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                            <LayoutDashboard size={14} />
                            <span>{isEn ? 'Back to Dashboard' : 'Voltar à Dashboard'}</span>
                        </button>
                    </div>
                </div>
                <MobileBottomDock />
            </div>
        );
    }

    if (!resolvedSession) {
        return <ReplayTerminalSkeleton />;
    }

    return (
        <div className="w-full h-screen overflow-hidden flex flex-col bg-surface">
            <KLineChartProTerminal
                key={resolvedSession.id}
                sessionId={resolvedSession.id}
                initialRevision={resolvedSession.revision}
                sessionName={resolvedSession.name}
                strategyName={resolvedSession.strategyName}
                sessionPairs={resolvedSession.pairs}
                sessionFromDate={resolvedSession.fromDate}
                sessionToDate={resolvedSession.toDate}
                initialSymbolTicker={resolvedSession.primarySymbol}
                initialPeriodText={resolvedSession.timeframe}
                initialSecondaryPeriodText={resolvedSession.secondaryTimeframe}
                initialAuxPeriodTexts={resolvedSession.auxPeriodTexts}
                initialTimezone={resolvedSession.timezone}
                initialDataSource={resolvedSession.dataSource}
                initialLayoutMode={resolvedSession.layoutMode}
                initialReplayActive={resolvedSession.replayActive}
                initialSyncEnabled={resolvedSession.syncEnabled}
                initialYAxis={resolvedSession.yAxis}
                initialDrawingTools={resolvedSession.drawingTools}
                initialTicketDefaults={resolvedSession.ticketDefaults}
                initialRiskPercent={resolvedSession.riskPerTrade}
                initialRrTarget={resolvedSession.rrTarget}
                initialSpread={resolvedSession.spread}
                initialCommission={resolvedSession.commission}
                initialOrders={resolvedSession.orders}
                initialDrawings={resolvedSession.drawings}
                initialDrawnItems={resolvedSession.drawnItems}
                initialDrawingStylesById={resolvedSession.drawingStylesById}
                initialOverlayGeometries={resolvedSession.overlayGeometries}
                initialActiveIndicators={resolvedSession.activeIndicators}
                initialIndicatorParamsByCode={resolvedSession.indicatorParamsByCode}
                initialCandleStyle={resolvedSession.selectedCandleStyle}
                initialScreenshots={resolvedSession.sessionScreenshots}
                initialJournalNotes={resolvedSession.journalNotes}
                initialReplayTimestamp={deepLinkTimestamp ?? resolvedSession.replayTimestamp}
                deepLinkSymbol={deepLinkSymbol}
                deepLinkPeriodText={deepLinkTf}
                deepLinkTimestamp={deepLinkTimestamp}
                deepLinkTradeId={deepLinkTradeId}
                initialBalance={resolvedSession.startingCapital}
                accountName={`${resolvedSession.name} (${resolvedSession.strategyName})`}
                onBackToHub={() => {
                    flushSessionBeforeUnload(
                        latestVaultRef.current,
                        selectedAccountId !== 'all' ? selectedAccountId : undefined
                    );
                    navigate(`/backtesting/sessions/${resolvedSession.id}`);
                }}
                onSessionStateSync={handleSessionStateSync}
                onSaveReplaySession={handleSaveReplaySessionToBackend}
                onFullscreenChange={setIsFullscreen}
            />
        </div>
    );
};
