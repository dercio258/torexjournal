import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Crown, LogIn, WifiOff, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import {
    openWorkspacePlansModal,
    resolveOfflineBannerState,
} from '../../lib/planGate';
import { useOfflineSyncStore } from '../../store/useOfflineSyncStore';

export const OfflinePlanBanner: React.FC = () => {
    const { user } = useAuth();
    const { locale } = useLocale();
    const location = useLocation();
    const navigate = useNavigate();
    const isEn = locale === 'en';

    const { isOnline, syncStatus, pendingMutationsCount, pendingMediaCount } =
        useOfflineSyncStore();
    const totalPending = pendingMutationsCount + pendingMediaCount;

    const [dismissed, setDismissed] = useState(false);

    // Reset dismiss whenever connection drops or user navigates across protected contexts
    useEffect(() => {
        if (!isOnline) {
            setDismissed(false);
        }
    }, [isOnline, location.pathname]);

    const decision = resolveOfflineBannerState({
        tier: user?.tier,
        isOnline,
        pathname: location.pathname,
        syncStatus,
        pendingCount: totalPending,
    });

    if (decision.variant === 'NONE') {
        return null;
    }

    const isDismissible =
        decision.variant === 'PRO_OFFLINE_ACTIVE' ||
        decision.variant === 'PREMIUM_OFFLINE_ACTIVE';

    if (dismissed && isDismissible) {
        return null;
    }

    if (decision.variant === 'SESSION_REAUTH_REQUIRED') {
        return (
            <div className="shrink-0 border-b border-warning/30 bg-warning/10 px-3 sm:px-5 py-2 text-xs">
                <div className="max-w-[1680px] mx-auto flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-warning font-medium">
                        <AlertTriangle size={14} className="shrink-0" />
                        <span>
                            {isEn
                                ? `Your session expired while offline. Sign in to sync ${totalPending} pending local change(s).`
                                : `Sua sessão expirou durante o modo offline. Entre novamente para enviar ${totalPending} alteração(ões) pendente(s).`}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => navigate('/login')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-warning px-3 py-1 text-[11px] font-bold text-slate-950 hover:opacity-90 transition-opacity cursor-pointer"
                    >
                        <LogIn size={12} />
                        <span>{isEn ? 'Sign in now' : 'Reautenticar'}</span>
                    </button>
                </div>
            </div>
        );
    }

    if (decision.variant === 'BASIC_OFFLINE_RESTRICTED') {
        return (
            <div className="shrink-0 border-b border-amber-500/35 bg-amber-500/12 px-3 sm:px-5 py-2.5 text-xs">
                <div className="max-w-[1680px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 text-amber-300 font-medium">
                        <WifiOff size={14} className="shrink-0 text-amber-400" />
                        <span>
                            {isEn
                                ? 'You are offline. Your Basic plan works online-only — cached offline data & local edits unlock on Pro or Premium.'
                                : 'Sem ligação à internet. O plano Básico funciona apenas online — leitura e edição offline são exclusivas dos planos Pro e Premium.'}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => openWorkspacePlansModal('offline_banner_basic')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer shrink-0"
                    >
                        <Crown size={12} />
                        <span>{isEn ? 'Upgrade Pro+' : 'Desbloquear no Pro'}</span>
                    </button>
                </div>
            </div>
        );
    }

    if (decision.variant === 'PRO_REPLAY_REQUIRES_PREMIUM') {
        return (
            <div className="shrink-0 border-b border-amber-500/35 bg-amber-500/12 px-3 sm:px-5 py-2.5 text-xs">
                <div className="max-w-[1680px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 text-amber-300 font-medium">
                        <WifiOff size={14} className="shrink-0 text-amber-400" />
                        <span>
                            {isEn
                                ? 'Offline Trade Replay & Backtesting require the Premium plan. Your Dashboard and Journal remain active offline on Pro.'
                                : 'Trade Replay & Backtesting offline exigem o plano Premium. No plano Pro, seu Dashboard e Diário continuam ativos sem internet.'}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => openWorkspacePlansModal('offline_banner_replay_premium')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer shrink-0"
                    >
                        <Crown size={12} />
                        <span>{isEn ? 'Upgrade to Premium' : 'Atualizar para Premium'}</span>
                    </button>
                </div>
            </div>
        );
    }

    if (decision.variant === 'PRO_OFFLINE_ACTIVE') {
        return (
            <div className="shrink-0 border-b border-sky-500/25 bg-sky-500/10 px-3 sm:px-5 py-2 text-xs">
                <div className="max-w-[1680px] mx-auto flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sky-200 font-medium">
                        <WifiOff size={14} className="shrink-0 text-sky-400" />
                        <span>
                            {isEn
                                ? `Offline mode active (Pro): Dashboard, Trades, and Journal changes save locally and auto-sync when online${
                                      totalPending > 0 ? ` (${totalPending} queued)` : ''
                                  }. Offline Replay unlocks on Premium.`
                                : `Modo offline ativo (Pro): Dashboard, Trades e Diário ficam disponíveis localmente e sincronizam ao voltar à internet${
                                      totalPending > 0 ? ` (${totalPending} na fila)` : ''
                                  }. Replay offline disponível no Premium.`}
                        </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={() => openWorkspacePlansModal('offline_banner_pro_replay')}
                            className="inline-flex items-center gap-1 rounded-md border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 transition-colors cursor-pointer"
                        >
                            <Crown size={11} />
                            <span>Premium</span>
                        </button>
                        <button
                            type="button"
                            aria-label={isEn ? 'Dismiss banner' : 'Fechar aviso'}
                            onClick={() => setDismissed(true)}
                            className="p-1 rounded hover:bg-white/10 text-sky-300 cursor-pointer"
                        >
                            <X size={13} />
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // PREMIUM_OFFLINE_ACTIVE
    return (
        <div className="shrink-0 border-b border-emerald-500/25 bg-emerald-500/10 px-3 sm:px-5 py-2 text-xs">
            <div className="max-w-[1680px] mx-auto flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-200 font-medium">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />
                    <span>
                        {isEn
                            ? `Full Offline Mode active (Premium): Dashboard, Journal, Trades, and cached Backtesting Replay remain operational${
                                  totalPending > 0 ? ` · ${totalPending} local change(s) queued for sync` : ''
                              }.`
                            : `Modo Offline Completo ativo (Premium): Dashboard, Diário, Trades e Replay em cache continuam operacionais${
                                  totalPending > 0 ? ` · ${totalPending} alteração(ões) na fila de sincronização` : ''
                              }.`}
                    </span>
                </div>
                <button
                    type="button"
                    aria-label={isEn ? 'Dismiss banner' : 'Fechar aviso'}
                    onClick={() => setDismissed(true)}
                    className="p-1 rounded hover:bg-white/10 text-emerald-300 cursor-pointer"
                >
                    <X size={13} />
                </button>
            </div>
        </div>
    );
};
