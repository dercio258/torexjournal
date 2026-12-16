import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api';
import { queryClient } from '../lib/queryClient';
import { SocketProvider } from '../context/SocketContext';
import { AccountProvider } from '../context/AccountContext';
import { useAuth } from '../context/AuthContext';
import { MainLayout } from './MainLayout';
import { RouteSkeletonResolver } from '../components/ui/Skeleton';
import { MockDashboardBackdrop } from '../components/subscription/MockDashboardBackdrop';
import { WorkspacePricingModal } from '../components/subscription/WorkspacePricingModal';
import { OnboardingSurvey } from '../components/onboarding/OnboardingSurvey';
import { AppInstallAndPushModal } from '../components/pwa/AppInstallAndPushModal';
import {
    canUseGeneralOfflineMode,
    resolveAuthenticatedShellView,
} from '../lib/planGate';
import { isStandaloneMode } from '../lib/pwaManager';

const SUB_STATUS_CACHE_KEY = 'torex_sub_status_cache_v1';

interface LiveSubCheck {
    checked: boolean;
    hasActive: boolean;
    isExpired: boolean;
    trialEligible: boolean;
}

function readCachedSubStatus(userId?: string | null): Partial<LiveSubCheck> | null {
    if (!userId || typeof localStorage === 'undefined') return null;
    try {
        const raw = localStorage.getItem(SUB_STATUS_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed?.userId === userId) {
            return {
                hasActive: Boolean(parsed.hasActive),
                isExpired: Boolean(parsed.isExpired),
                trialEligible: Boolean(parsed.trialEligible),
            };
        }
    } catch {
        // ignore storage errors
    }
    return null;
}

function writeCachedSubStatus(userId: string, snap: LiveSubCheck): void {
    if (!userId || typeof localStorage === 'undefined') return;
    try {
        localStorage.setItem(
            SUB_STATUS_CACHE_KEY,
            JSON.stringify({
                userId,
                hasActive: snap.hasActive,
                isExpired: snap.isExpired,
                trialEligible: snap.trialEligible,
                savedAt: Date.now(),
            }),
        );
    } catch {
        // ignore storage errors
    }
}

/**
 * Isolated shell for authenticated trader workspace routes.
 * Enforces an explicit subscription barrier BEFORE mounting SocketProvider,
 * AccountProvider, or any workspace route so expired/FREE accounts receive
 * zero real user data or websocket events.
 */
export const AuthenticatedAppShell: React.FC = () => {
    const { user, isLoading, refreshProfile } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();

    const [subCheck, setSubCheck] = useState<LiveSubCheck>(() => {
        const cached = readCachedSubStatus(user?.id);
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        const fallbackActive = cached?.hasActive ?? Boolean(user?.tier && user.tier !== 'FREE');
        return {
            checked: isOffline && Boolean(user?.id),
            hasActive: fallbackActive,
            isExpired: Boolean(cached?.isExpired),
            trialEligible: cached?.trialEligible ?? Boolean(user?.trialEligible),
        };
    });

    const verifyLiveSubscription = async () => {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            const cached = readCachedSubStatus(user?.id);
            setSubCheck((prev) => ({
                checked: true,
                hasActive: cached?.hasActive ?? Boolean(user?.tier && user.tier !== 'FREE'),
                isExpired: cached?.isExpired ?? prev.isExpired,
                trialEligible: cached?.trialEligible ?? Boolean(user?.trialEligible),
            }));
            return;
        }
        try {
            const res = await api.get('/subscription/status');
            const d = res.data || {};
            const nextState: LiveSubCheck = {
                checked: true,
                hasActive: Boolean(d.hasActive),
                isExpired: Boolean(d.isExpired),
                trialEligible: Boolean(d.trialEligible),
            };
            setSubCheck(nextState);
            if (user?.id) {
                writeCachedSubStatus(user.id, nextState);
            }
        } catch {
            const cached = readCachedSubStatus(user?.id);
            setSubCheck((prev) => ({
                ...prev,
                checked: true,
                hasActive: cached?.hasActive ?? Boolean(user?.tier && user.tier !== 'FREE'),
            }));
        }
    };

    useEffect(() => {
        void import('../services/syncEngine').then((m) => m.initOfflineSyncEngine(queryClient));
    }, []);

    useEffect(() => {
        if (!user?.id) return;
        let cancelled = false;
        const cached = readCachedSubStatus(user.id);

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            setSubCheck((prev) => ({
                checked: true,
                hasActive: cached?.hasActive ?? Boolean(user?.tier && user.tier !== 'FREE'),
                isExpired: cached?.isExpired ?? prev.isExpired,
                trialEligible: cached?.trialEligible ?? Boolean(user?.trialEligible),
            }));
        } else {
            api.get('/subscription/status')
                .then((res) => {
                    if (cancelled) return;
                    const d = res.data || {};
                    const nextState: LiveSubCheck = {
                        checked: true,
                        hasActive: Boolean(d.hasActive),
                        isExpired: Boolean(d.isExpired),
                        trialEligible: Boolean(d.trialEligible),
                    };
                    setSubCheck(nextState);
                    writeCachedSubStatus(user.id, nextState);
                })
                .catch(() => {
                    if (cancelled) return;
                    setSubCheck((prev) => ({
                        ...prev,
                        checked: true,
                        hasActive: cached?.hasActive ?? Boolean(user?.tier && user.tier !== 'FREE'),
                    }));
                });
        }

        const handleOnlineSubCheck = () => {
            if (!cancelled) {
                void verifyLiveSubscription();
            }
        };
        window.addEventListener('online', handleOnlineSubCheck);
        return () => {
            cancelled = true;
            window.removeEventListener('online', handleOnlineSubCheck);
        };
    }, [user?.id, user?.tier]);

    const userHasPlan = Boolean(user?.tier && user.tier !== 'FREE');
    const isUnlocked = subCheck.checked ? (subCheck.hasActive && userHasPlan) : userHasPlan;

    // Warm up core workspace route chunks in background ONLY after login when installed or Pro/Premium
    useEffect(() => {
        if (!isUnlocked || !user?.id) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (!isStandaloneMode() && !canUseGeneralOfflineMode(user?.tier)) return;

        const timer = window.setTimeout(() => {
            void Promise.allSettled([
                import('../pages/Dashboard'),
                import('../pages/DashboardEn'),
                import('../pages/Trades'),
                import('../pages/Journal'),
                import('../pages/Reports'),
                import('../pages/Configuration'),
            ]);
        }, 2500);

        return () => window.clearTimeout(timer);
    }, [isUnlocked, user?.id, user?.tier]);

    // When locked, sanitize URL back to clean /dashboard without query params
    useEffect(() => {
        if (!isLoading && user && subCheck.checked && !isUnlocked) {
            if (location.pathname !== '/dashboard' || location.search) {
                navigate('/dashboard', { replace: true });
            }
        }
    }, [isLoading, user, subCheck.checked, isUnlocked, location.pathname, location.search, navigate]);

    const shellView = resolveAuthenticatedShellView({
        isLoading,
        hasUser: Boolean(user),
        subChecked: subCheck.checked,
        isUnlocked,
        onboardingCompleted: user?.onboardingCompleted,
    });

    if (shellView === 'loading') {
        return (
            <div className="h-screen w-screen bg-canvas p-6">
                <RouteSkeletonResolver />
            </div>
        );
    }

    if (shellView === 'onboarding') {
        return (
            <div className="relative h-screen w-screen overflow-hidden bg-canvas">
                <MockDashboardBackdrop />
                <OnboardingSurvey
                    onComplete={() => {
                        void refreshProfile();
                    }}
                />
            </div>
        );
    }

    if (shellView === 'pricing') {
        return (
            <div className="relative h-screen w-screen overflow-hidden bg-canvas">
                <MockDashboardBackdrop />
                <WorkspacePricingModal
                    isOpen={true}
                    dismissible={false}
                    hasActivePlan={false}
                    isExpired={subCheck.isExpired}
                    trialEligible={subCheck.trialEligible}
                    onActivated={() => {
                        void refreshProfile();
                        void verifyLiveSubscription();
                    }}
                />
            </div>
        );
    }

    return (
        <SocketProvider>
            <AccountProvider>
                <MainLayout />
                <AppInstallAndPushModal />
            </AccountProvider>
        </SocketProvider>
    );
};

export default AuthenticatedAppShell;
