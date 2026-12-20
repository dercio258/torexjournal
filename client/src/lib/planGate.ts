import { trackButtonClick } from './tracking';

export type PlanTierClient = 'FREE' | 'BASIC' | 'PRO' | 'PREMIUM';

export const TRIAL_DAYS_BY_TIER_CLIENT: Record<'BASIC' | 'PRO' | 'PREMIUM', number> = {
    BASIC: 30,
    PRO: 14,
    PREMIUM: 7,
};

export const RESTRICTED_BASIC_BROKER_KEYS = [
    'deriv',
    'ftmo',
    'fundednext',
    'fundingpips',
    'goatfunded',
    'fivepercent',
    '5ers',
    'alphacapital',
    'maven',
    'e8markets',
    'blueguardian',
    'fxify',
    'thefundedtrader',
    'topstep',
] as const;

export function normalizePlanTier(rawTier?: string | null): PlanTierClient {
    const clean = String(rawTier || '').trim().toUpperCase();
    if (clean === 'PREMIUM' || clean === 'ELITE' || clean === 'VIP' || clean === 'ENTERPRISE') {
        return 'PREMIUM';
    }
    if (clean === 'PRO') {
        return 'PRO';
    }
    if (clean === 'BASIC' || clean === 'BASICO') {
        return 'BASIC';
    }
    return 'FREE';
}

export function isBasicPlanTier(rawTier?: string | null): boolean {
    const normalized = normalizePlanTier(rawTier);
    return normalized === 'BASIC' || normalized === 'FREE';
}

export function isProOrHigherPlanTier(rawTier?: string | null): boolean {
    const normalized = normalizePlanTier(rawTier);
    return normalized === 'PRO' || normalized === 'PREMIUM';
}

export const BASIC_BACKTEST_MAX_SESSIONS = 1;

/**
 * Maximum number of saved Backtest/Replay sessions allowed per tier.
 * - FREE: 0
 * - BASIC: 1 (single real test session using any market or imported data)
 * - PRO / PREMIUM: null (governed by monthly quota)
 */
export function getMaxBacktestSessionsForTier(rawTier?: string | null): number | null {
    const normalized = normalizePlanTier(rawTier);
    if (normalized === 'PRO' || normalized === 'PREMIUM') return null;
    if (normalized === 'BASIC') return BASIC_BACKTEST_MAX_SESSIONS;
    return 0;
}

export function canAccessLimitedBacktest(rawTier?: string | null): boolean {
    const normalized = normalizePlanTier(rawTier);
    return normalized === 'BASIC' || normalized === 'PRO' || normalized === 'PREMIUM';
}

export function canCreateNewBacktestSession(
    rawTier: string | null | undefined,
    existingSessionCount: number,
): boolean {
    const maxSessions = getMaxBacktestSessionsForTier(rawTier);
    if (maxSessions === null) return true;
    return Math.max(0, existingSessionCount) < maxSessions;
}

export function canOpenBacktestSession(
    rawTier: string | null | undefined,
    sessionId: string | undefined,
    existingSessionIds: string[],
): boolean {
    const maxSessions = getMaxBacktestSessionsForTier(rawTier);
    if (maxSessions === null) return true;
    if (maxSessions <= 0) return false;
    if (existingSessionIds.length < maxSessions) return true;
    if (!sessionId) return false;
    const allowedIds = existingSessionIds.slice(0, maxSessions);
    return allowedIds.includes(sessionId);
}

export function getStoredUserPlanTier(): PlanTierClient {
    try {
        if (typeof localStorage === 'undefined') return 'FREE';
        const raw = localStorage.getItem('torex_user_cache');
        if (!raw) return 'FREE';
        const parsed = JSON.parse(raw);
        return normalizePlanTier(parsed?.tier);
    } catch {
        return 'FREE';
    }
}

export function canUseGeneralOfflineMode(rawTier?: string | null): boolean {
    const normalized = normalizePlanTier(rawTier);
    return normalized === 'PRO' || normalized === 'PREMIUM';
}

export function canUseReplayOfflineMode(rawTier?: string | null): boolean {
    return normalizePlanTier(rawTier) === 'PREMIUM';
}

export function isRestrictedBasicBrokerName(broker?: string | null): boolean {
    const normalized = String(broker || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!normalized) return false;
    return (
        normalized.includes('propfirm') ||
        RESTRICTED_BASIC_BROKER_KEYS.some((key) => normalized.includes(key))
    );
}

export function openWorkspacePlansModal(
    sourceFeature: string,
    extraDetail?: Record<string, any>,
): void {
    const cleanSource = String(sourceFeature || 'workspace').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    trackButtonClick({
        ctaTag: `upgrade_lock_${cleanSource}`,
        intent: 'upgrade_prompt',
        label: sourceFeature,
        metadata: { sourceFeature: cleanSource, ...(extraDetail || {}) },
    });

    if (typeof window !== 'undefined') {
        window.dispatchEvent(
            new CustomEvent('torex:open-plans-modal', {
                detail: { source: cleanSource, ...(extraDetail || {}) },
            }),
        );
    }
}

export type PricingModalCloseAction = 'LOGOUT' | 'CLOSE_TO_CURRENT_VIEW' | 'NAVIGATE_FALLBACK';

export function resolvePricingModalCloseAction(params: {
    isAuthenticated: boolean;
    hasActivePlan: boolean;
    hasOnClose: boolean;
}): PricingModalCloseAction {
    if (params.isAuthenticated && !params.hasActivePlan) {
        return 'LOGOUT';
    }
    if (params.hasOnClose) {
        return 'CLOSE_TO_CURRENT_VIEW';
    }
    return 'NAVIGATE_FALLBACK';
}

export type AuthenticatedShellView = 'loading' | 'onboarding' | 'pricing' | 'workspace';

export function resolveAuthenticatedShellView(params: {
    isLoading: boolean;
    hasUser: boolean;
    subChecked: boolean;
    isUnlocked: boolean;
    onboardingCompleted?: boolean;
}): AuthenticatedShellView {
    if (params.isLoading || !params.hasUser || !params.subChecked) {
        return 'loading';
    }
    if (!params.isUnlocked) {
        if (params.onboardingCompleted === false) {
            return 'onboarding';
        }
        return 'pricing';
    }
    return 'workspace';
}

export type StandaloneHomeAction =
    | 'SHOW_LANDING'
    | 'WAIT_RESTORE'
    | 'REDIRECT_DASHBOARD'
    | 'SHOW_WELCOME'
    | 'REDIRECT_LOGIN';

export function resolveStandaloneHomeAction(params: {
    isStandalone: boolean;
    isAuthenticated: boolean;
    isRestoringSession: boolean;
    hasCachedOfflineSession: boolean;
    hasSeenWelcome: boolean;
}): StandaloneHomeAction {
    if (params.isAuthenticated || params.hasCachedOfflineSession) {
        return 'REDIRECT_DASHBOARD';
    }
    if (!params.isStandalone) {
        return 'SHOW_LANDING';
    }
    if (params.isRestoringSession) {
        return 'WAIT_RESTORE';
    }
    if (!params.hasSeenWelcome) {
        return 'SHOW_WELCOME';
    }
    return 'REDIRECT_LOGIN';
}

export type OfflineBannerVariant =
    | 'NONE'
    | 'BASIC_OFFLINE_RESTRICTED'
    | 'PRO_OFFLINE_ACTIVE'
    | 'PRO_REPLAY_REQUIRES_PREMIUM'
    | 'PREMIUM_OFFLINE_ACTIVE'
    | 'SESSION_REAUTH_REQUIRED';

export interface OfflineBannerDecision {
    variant: OfflineBannerVariant;
    allowOfflineRead: boolean;
    allowOfflineWrite: boolean;
    requiresUpgradeTier: 'PRO' | 'PREMIUM' | null;
}

export function resolveOfflineBannerState(params: {
    tier?: string | null;
    isOnline: boolean;
    pathname: string;
    syncStatus?: string;
    pendingCount?: number;
}): OfflineBannerDecision {
    const normalizedTier = normalizePlanTier(params.tier);
    const isReplayRoute = /\/backtest(ing)?(\/|$)/i.test(params.pathname || '');

    if (params.isOnline) {
        if (params.syncStatus === 'paused_auth' && (params.pendingCount || 0) > 0) {
            return {
                variant: 'SESSION_REAUTH_REQUIRED',
                allowOfflineRead: true,
                allowOfflineWrite: false,
                requiresUpgradeTier: null,
            };
        }
        return {
            variant: 'NONE',
            allowOfflineRead: true,
            allowOfflineWrite: true,
            requiresUpgradeTier: null,
        };
    }

    if (!canUseGeneralOfflineMode(normalizedTier)) {
        return {
            variant: 'BASIC_OFFLINE_RESTRICTED',
            allowOfflineRead: false,
            allowOfflineWrite: false,
            requiresUpgradeTier: 'PRO',
        };
    }

    if (!canUseReplayOfflineMode(normalizedTier)) {
        if (isReplayRoute) {
            return {
                variant: 'PRO_REPLAY_REQUIRES_PREMIUM',
                allowOfflineRead: true,
                allowOfflineWrite: false,
                requiresUpgradeTier: 'PREMIUM',
            };
        }
        return {
            variant: 'PRO_OFFLINE_ACTIVE',
            allowOfflineRead: true,
            allowOfflineWrite: true,
            requiresUpgradeTier: 'PREMIUM',
        };
    }

    return {
        variant: 'PREMIUM_OFFLINE_ACTIVE',
        allowOfflineRead: true,
        allowOfflineWrite: true,
        requiresUpgradeTier: null,
    };
}
