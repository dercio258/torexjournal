import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Crown, Download, RefreshCw } from 'lucide-react';
import { Button } from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { useAccount } from '../../context/AccountContext';
import { useLocale } from '../../context/LocaleContext';
import { useBacktestWorkspace } from '../../pages/backtesting/BacktestWorkspaceContext';
import {
    BASIC_BACKTEST_MAX_SESSIONS,
    canCreateNewBacktestSession,
    openWorkspacePlansModal,
} from '../../lib/planGate';
import { pullAccountHistoryInBatchesAndBuildUnifiedSession, UnifiedSyncBatchProgress } from '../../services/historicalBatchCache';

/**
 * Pulls the selected account's closed trades in batches, pre-caches the OHLCV
 * around them and assembles one replay session, then opens it.
 */
export const AccountImportButton = ({ onDone }: { onDone?: () => void }) => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { locale } = useLocale();
    const isEn = locale === 'en';
    const { selectedAccountId, selectedAccount } = useAccount();
    const { sessions } = useBacktestWorkspace();
    const [busy, setBusy] = useState(false);
    const [progress, setProgress] = useState<UnifiedSyncBatchProgress | null>(null);
    const [error, setError] = useState<string | null>(null);
    const canCreateSession = canCreateNewBacktestSession(user?.tier, sessions.length);

    const run = async () => {
        if (!canCreateSession) {
            openWorkspacePlansModal('backtest_import_session_limit', {
                usedSessions: sessions.length,
                maxSessions: BASIC_BACKTEST_MAX_SESSIONS,
            });
            return;
        }
        setBusy(true);
        setError(null);
        try {
            const broker = String((selectedAccount as any)?.broker || selectedAccount?.name || '').toLowerCase();
            const isDeriv = broker.includes('deriv');
            const result = await pullAccountHistoryInBatchesAndBuildUnifiedSession({
                accountId: selectedAccountId !== 'all' ? selectedAccountId : undefined,
                accountName: selectedAccount?.name || (isEn ? 'Primary Account' : 'Conta principal'),
                syncSourceLabel: isDeriv ? 'Deriv Sync' : 'MT5 Sync',
                isDeriv,
                triggerLiveBrokerSync: true,
                onProgress: setProgress,
            });
            onDone?.();
            navigate(`/backtesting/replay/${result.session.id}`);
        } catch (e: any) {
            setError(
                e?.message ||
                    (isEn
                        ? 'Unable to import executions from the selected account.'
                        : 'Não foi possível importar os trades da conta.')
            );
        } finally {
            setBusy(false);
            setProgress(null);
        }
    };

    return (
        <div className="space-y-2">
            <Button
                variant="outline"
                size="sm"
                isLoading={busy}
                icon={canCreateSession ? <Download size={14} /> : <Crown size={14} className="text-amber-400" />}
                onClick={run}
                title={
                    !canCreateSession
                        ? isEn
                            ? 'Basic plan allows 1 test session. Upgrade to Pro or delete your current session to import another.'
                            : 'O plano Básico permite 1 sessão de teste. Atualize para Pro ou exclua a sessão atual para importar outra.'
                        : isEn
                          ? 'Create a replay session using closed trades from the selected account (MT5, Deriv, CSV or manual) and pre-cache surrounding bars'
                          : 'Cria uma sessão real com os trades importados da conta selecionada (MT5, Deriv, CSV ou manual) e pré-carrega as velas'
                }
            >
                {canCreateSession
                    ? isEn
                        ? 'Import Account Trades'
                        : 'Importar trades da conta'
                    : isEn
                      ? 'Import Trades (Upgrade)'
                      : 'Importar Trades (Pro)'}
            </Button>
            {progress && (
                <div role="status" className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-[11px] text-fg-muted">
                    <p className="flex items-center gap-1.5 font-semibold text-fg">
                        <RefreshCw size={12} className="animate-spin" aria-hidden /> {progress.message}
                    </p>
                    <p className="mt-0.5 tabular-nums">
                        {isEn
                            ? `Trades: ${progress.loadedTradeBatches}/${progress.totalTradeBatches} batches · Bars: ${progress.loadedCandleBatches}/${progress.totalCandleBatches} batches (${progress.totalCandlesCached.toLocaleString('en-US')})`
                            : `Trades: ${progress.loadedTradeBatches}/${progress.totalTradeBatches} lotes · Velas: ${progress.loadedCandleBatches}/${progress.totalCandleBatches} lotes (${progress.totalCandlesCached.toLocaleString('pt-BR')})`}
                    </p>
                </div>
            )}
            {error && <p role="alert" className="text-[11px] text-danger-fg">{error}</p>}
        </div>
    );
};
