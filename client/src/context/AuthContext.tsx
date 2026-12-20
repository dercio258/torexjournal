import { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from 'react';
import axios from 'axios';
import api, {
    clearExplicitLogout,
    isExplicitLogoutActive,
    markExplicitLogout,
    trySilentSessionRefresh,
} from '../api';
import { identifyUserOnTracker } from '../lib/tracking';
import { resetPostHogUser } from '../lib/posthog';
import { setClientSentryUser } from '../lib/sentry';
import {
    isKnownSessionFlagSet,
    isStandalonePwaClient,
    setKnownSessionFlag,
} from '../lib/deviceIdentity';
import {
    getCurrentUserScope,
    getUserProfileFromIDB,
    rememberUserScope,
    saveUserProfileInIDB,
    wipeAllOfflineData,
} from '../services/offlineDb';
import { useOfflineSyncStore } from '../store/useOfflineSyncStore';
import { queryClient } from '../lib/queryClient';
import { clearBacktestTransientClientState } from '../services/backtestWorkspaceStore';
import { wipeHistoricalBatchCacheAndVault } from '../services/historicalBatchCache';
import { cancelPendingQueryPersistTimers } from '../services/syncEngine';
import { useBacktestWorkspaceStore } from '../store/useBacktestWorkspaceStore';
import { useReplaySessionStore } from '../store/useReplaySessionStore';
import { maskEmailClient } from '../lib/payloadCrypto';
import { clearPendingVerification } from '../lib/pendingVerification';

function decodeJwtSubject(jwtToken: string): string | null {
    try {
        const parts = jwtToken.split('.');
        if (parts.length !== 3 || !parts[1]) return null;
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
        const payload = JSON.parse(atob(padded));
        const sub = payload?.sub || payload?.id || payload?.userId;
        return sub ? String(sub) : null;
    } catch {
        return null;
    }
}

function isJwtExpiringSoon(jwtToken: string, bufferMs = 15 * 60 * 1000): boolean {
    try {
        const parts = jwtToken.split('.');
        if (parts.length !== 3 || !parts[1]) return true;
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
        const payload = JSON.parse(atob(padded));
        if (typeof payload?.exp !== 'number') return false;
        return payload.exp * 1000 - Date.now() <= bufferMs;
    } catch {
        return true;
    }
}

export interface AuthUser {
    id: string;
    email: string;
    emailVerified?: boolean;
    username: string;
    name?: string;
    avatarUrl?: string | null;
    is_connected?: boolean;
    tier?: 'FREE' | 'BASIC' | 'PRO' | 'PREMIUM';
    onboardingCompleted?: boolean;
    trialJustGranted?: boolean;
    trialDays?: number;
    trialEligible?: boolean;
    whatsapp?: string | null;
    preferredMpesa?: string | null;
    preferredEmola?: string | null;
    preferredLocale?: 'pt' | 'en';
    timezone?: string | null;
    twoFactorEnabled?: boolean;
    twoFactorMethod?: 'NONE' | 'EMAIL' | 'TOTP';
    hasPassword?: boolean;
    notificationPreferences?: Record<string, boolean>;
    subscription?: {
        expiresAt: string;
        status?: string;
        cycle?: string;
        tier?: string;
    } | null;
}

interface AuthContextType {
    token: string | null;
    isAuthenticated: boolean;
    isOfflineCachedSession: boolean;
    isLoading: boolean;
    isRestoringSession: boolean;
    login: (token: string, email?: string) => void;
    logout: () => void;
    refreshProfile: () => Promise<AuthUser | null>;
    userEmail: string | null;
    user: AuthUser | null;
    updateUser: (data: Partial<AuthUser>) => void;
}

const USER_CACHE_KEY = 'torex_user_cache';

function isDeviceOffline(): boolean {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function readCachedUser(): AuthUser | null {
    try {
        const raw = localStorage.getItem(USER_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.id) {
            return parsed as AuthUser;
        }
    } catch {
        // ignore storage/parse errors
    }
    return null;
}

function writeCachedUser(user: AuthUser | null) {
    try {
        if (!user) {
            localStorage.removeItem(USER_CACHE_KEY);
            return;
        }
        const persistable: AuthUser = { ...user };
        delete persistable.trialJustGranted;
        delete persistable.trialDays;
        localStorage.setItem(USER_CACHE_KEY, JSON.stringify(persistable));
        if (persistable.id) {
            rememberUserScope(persistable.id);
            void saveUserProfileInIDB(persistable.id, persistable);
        }
    } catch {
        // ignore storage quota errors
    }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const [token, setTokenObj] = useState<string | null>(() => localStorage.getItem('token'));
    const [userEmail, setUserEmail] = useState<string | null>(() => localStorage.getItem('userEmail'));
    const [isOfflineCachedSession, setIsOfflineCachedSession] = useState<boolean>(() => {
        if (typeof localStorage === 'undefined') return false;
        const hasToken = Boolean(localStorage.getItem('token'));
        if (hasToken) return false;
        return isDeviceOffline() && isKnownSessionFlagSet() && readCachedUser() !== null;
    });
    const [user, setUser] = useState<AuthUser | null>(() => {
        const hasToken = Boolean(localStorage.getItem('token'));
        if (hasToken) return readCachedUser();
        if (isDeviceOffline() && isKnownSessionFlagSet()) {
            return readCachedUser();
        }
        return null;
    });
    const [isLoading, setIsLoading] = useState<boolean>(() => {
        const hasToken = Boolean(localStorage.getItem('token'));
        if (!hasToken) return false;
        if (isDeviceOffline()) return false;
        return readCachedUser() === null;
    });
    const [isRestoringSession, setIsRestoringSession] = useState<boolean>(() => {
        const hasToken = Boolean(localStorage.getItem('token'));
        if (hasToken) return false;
        if (isDeviceOffline() && isKnownSessionFlagSet() && readCachedUser() !== null) {
            return false;
        }
        return isStandalonePwaClient() || isKnownSessionFlagSet();
    });

    const inFlightProfileRef = useRef<Promise<AuthUser | null> | null>(null);
    const identifiedSessionRef = useRef<string | null>(null);

    const fetchProfile = useCallback(async (): Promise<AuthUser | null> => {
        const currentToken = localStorage.getItem('token');
        if (!currentToken) {
            setIsLoading(false);
            return readCachedUser();
        }

        if (isDeviceOffline()) {
            const cached = readCachedUser();
            if (cached) {
                setUser((prev) => prev || cached);
            }
            setIsLoading(false);
            return cached;
        }

        if (inFlightProfileRef.current) {
            return inFlightProfileRef.current;
        }

        const requestPromise = (async () => {
            try {
                const res = await api.get('/auth/profile');
                if (localStorage.getItem('token') !== currentToken) {
                    return null;
                }
                if (res.data) {
                    const data: AuthUser = res.data;
                    setUser(data);
                    setIsOfflineCachedSession(false);
                    writeCachedUser(data);
                    if (data.email) {
                        localStorage.setItem('userEmail', data.email);
                        setUserEmail(data.email);
                    }
                    if (
                        (data.preferredLocale === 'en' || data.preferredLocale === 'pt') &&
                        !localStorage.getItem('torex_locale_manual')
                    ) {
                        localStorage.setItem('torex_locale', data.preferredLocale);
                    }
                    const sessionKey = `${data.id}:${currentToken}`;
                    if (data.id && identifiedSessionRef.current !== sessionKey) {
                        identifiedSessionRef.current = sessionKey;
                        void identifyUserOnTracker();
                    }
                    return data;
                }
                return null;
            } catch (e) {
                console.error('Failed to fetch profile', e);
                // api.ts interceptor handles 401 and emits auth:unauthorized
                return null;
            } finally {
                inFlightProfileRef.current = null;
                setIsLoading(false);
            }
        })();

        inFlightProfileRef.current = requestPromise;
        return requestPromise;
    }, []);

    useEffect(() => {
        if (!token) {
            if (isDeviceOffline() && isKnownSessionFlagSet()) {
                const cached = readCachedUser();
                if (cached) {
                    setUser((prev) => prev || cached);
                    setIsOfflineCachedSession(true);
                    setIsLoading(false);
                    setIsRestoringSession(false);
                    return;
                }
            }
            if (
                isExplicitLogoutActive() ||
                isDeviceOffline() ||
                (!isStandalonePwaClient() && !isKnownSessionFlagSet())
            ) {
                setIsLoading(false);
                setIsRestoringSession(false);
                return;
            }
            let active = true;
            setIsRestoringSession(true);
            void trySilentSessionRefresh().then((nextToken) => {
                if (!active) return;
                if (nextToken) {
                    setIsOfflineCachedSession(false);
                    setTokenObj(nextToken);
                } else if (!isDeviceOffline()) {
                    setKnownSessionFlag(false);
                }
                setIsRestoringSession(false);
            });
            return () => {
                active = false;
            };
        }
        setIsOfflineCachedSession(false);
        setIsRestoringSession(false);
        let cancelled = false;
        if (!user) {
            const scope = getCurrentUserScope();
            void getUserProfileFromIDB(scope).then((profile) => {
                if (cancelled || !profile || !profile.id) return;
                setUser((prev) => prev || (profile as AuthUser));
                writeCachedUser(profile as AuthUser);
                if (profile.email) {
                    localStorage.setItem('userEmail', String(profile.email));
                    setUserEmail((prev) => prev || String(profile.email));
                }
                setIsLoading(false);
            });
        }
        if (isDeviceOffline()) {
            setIsLoading(false);
            return () => {
                cancelled = true;
            };
        }
        if (isJwtExpiringSoon(token)) {
            void trySilentSessionRefresh().then((nextToken) => {
                if (cancelled) return;
                if (nextToken && nextToken !== token) {
                    setTokenObj(nextToken);
                } else {
                    void fetchProfile();
                }
            });
        } else {
            void fetchProfile();
        }
        return () => {
            cancelled = true;
        };
    }, [token, fetchProfile]);

    useEffect(() => {
        const handleBackOnline = () => {
            if (isExplicitLogoutActive()) return;
            const currentToken = localStorage.getItem('token');
            if (currentToken) {
                if (isJwtExpiringSoon(currentToken)) {
                    void trySilentSessionRefresh().then((nextToken) => {
                        if (nextToken && nextToken !== currentToken) {
                            setTokenObj(nextToken);
                        } else {
                            void fetchProfile();
                        }
                    });
                } else {
                    void fetchProfile();
                }
                return;
            }
            if (isKnownSessionFlagSet()) {
                void trySilentSessionRefresh().then((nextToken) => {
                    if (nextToken) {
                        setIsOfflineCachedSession(false);
                        setTokenObj(nextToken);
                    }
                });
            }
        };
        window.addEventListener('online', handleBackOnline);
        return () => window.removeEventListener('online', handleBackOnline);
    }, [fetchProfile]);

    const performLocalLogoutCleanup = useCallback(() => {
        cancelPendingQueryPersistTimers();
        setKnownSessionFlag(false);
        setIsOfflineCachedSession(false);
        localStorage.removeItem('token');
        localStorage.removeItem('userEmail');
        localStorage.removeItem('torex_selected_account_id');
        localStorage.removeItem('torex_last_user_scope');
        localStorage.removeItem('torex_accounts_cache');
        localStorage.removeItem('torex_sub_status_cache_v1');
        writeCachedUser(null);
        queryClient.clear();
        useBacktestWorkspaceStore.getState().resetWorkspaceStore();
        useReplaySessionStore.getState().clearSessionMemory();
        clearBacktestTransientClientState();
        void wipeAllOfflineData();
        void wipeHistoricalBatchCacheAndVault();
        useOfflineSyncStore.setState({
            isSyncing: false,
            syncStatus:
                typeof navigator !== 'undefined' && !navigator.onLine
                    ? 'offline'
                    : 'idle',
            pendingMutationsCount: 0,
            pendingMediaCount: 0,
            backtestPendingCount: 0,
            failedMutations: [],
            lastSyncedAt: null,
            justSyncedBannerUntil: null,
        });
        inFlightProfileRef.current = null;
        identifiedSessionRef.current = null;
        resetPostHogUser();
        setClientSentryUser(null);
        setTokenObj(null);
        setUserEmail(null);
        setUser(null);
        setIsLoading(false);
    }, []);

    const logout = useCallback(() => {
        markExplicitLogout();
        const activeToken = localStorage.getItem('token');
        performLocalLogoutCleanup();
        setIsRestoringSession(false);
        try {
            if (typeof BroadcastChannel !== 'undefined') {
                const bc = new BroadcastChannel('torex_auth_channel');
                bc.postMessage({ type: 'TOREX_LOGOUT' });
                bc.close();
            }
        } catch {
            // ignore BroadcastChannel errors
        }

        const isEn =
            (typeof localStorage !== 'undefined' &&
                localStorage.getItem('torex_locale') === 'en') ||
            (typeof window !== 'undefined' &&
                window.location.pathname.startsWith('/en'));
        const loginUrl = isEn ? '/en/login' : '/login';

        void (async () => {
            try {
                await axios.post(
                    '/api/auth/logout',
                    {},
                    {
                        withCredentials: true,
                        timeout: 1500,
                        headers: activeToken
                            ? { Authorization: `Bearer ${activeToken}` }
                            : undefined,
                    },
                );
            } catch {
                // ignore backend logout network errors; local state is already wiped
            } finally {
                if (typeof window !== 'undefined') {
                    window.location.replace(loginUrl);
                }
            }
        })();
    }, [performLocalLogoutCleanup]);

    useEffect(() => {
        const handleUnauthorized = () => {
            // Expiração de sessão 401: remove apenas o JWT e pausa sincronização sem apagar dados locais/IDB
            setKnownSessionFlag(false);
            localStorage.removeItem('token');
            inFlightProfileRef.current = null;
            setTokenObj(null);
            setIsLoading(false);
            useOfflineSyncStore
                .getState()
                .setSyncState({ syncStatus: 'paused_auth' });
        };

        const handleTokenRefreshed = (evt: Event) => {
            if (isExplicitLogoutActive()) return;
            const detailToken = (evt as CustomEvent<{ token?: string }>)?.detail?.token;
            if (typeof detailToken === 'string' && detailToken) {
                setTokenObj(detailToken);
            }
        };

        window.addEventListener('auth:unauthorized', handleUnauthorized);
        window.addEventListener('auth:token-refreshed', handleTokenRefreshed);

        let bc: BroadcastChannel | null = null;
        try {
            if (typeof BroadcastChannel !== 'undefined') {
                bc = new BroadcastChannel('torex_auth_channel');
                bc.onmessage = (evt) => {
                    if (evt?.data?.type === 'TOREX_LOGOUT') {
                        markExplicitLogout();
                        performLocalLogoutCleanup();
                        setIsRestoringSession(false);
                        if (typeof window !== 'undefined') {
                            const isEn =
                                localStorage.getItem('torex_locale') === 'en' ||
                                window.location.pathname.startsWith('/en');
                            window.location.replace(isEn ? '/en/login' : '/login');
                        }
                    }
                };
            }
        } catch {
            // ignore BroadcastChannel unsupported browsers
        }

        return () => {
            window.removeEventListener('auth:unauthorized', handleUnauthorized);
            window.removeEventListener('auth:token-refreshed', handleTokenRefreshed);
            bc?.close();
        };
    }, [performLocalLogoutCleanup]);

    const login = useCallback((newToken: string, email?: string) => {
        clearExplicitLogout();
        const previousToken = localStorage.getItem('token');
        const previousCachedUser = readCachedUser();
        const nextSubject = decodeJwtSubject(newToken);
        const previousSubject =
            (previousToken ? decodeJwtSubject(previousToken) : null) ||
            (previousCachedUser?.id ? String(previousCachedUser.id) : null) ||
            (getCurrentUserScope() !== 'anon' ? getCurrentUserScope() : null);

        if (!previousSubject || (nextSubject && previousSubject !== nextSubject)) {
            cancelPendingQueryPersistTimers();
            queryClient.clear();
            useBacktestWorkspaceStore.getState().resetWorkspaceStore();
            useReplaySessionStore.getState().clearSessionMemory();
            clearBacktestTransientClientState();
            localStorage.removeItem('torex_selected_account_id');
            localStorage.removeItem('torex_accounts_cache');
            writeCachedUser(null);
            setUser(null);
            if (previousSubject && nextSubject && previousSubject !== nextSubject) {
                void wipeAllOfflineData();
                void wipeHistoricalBatchCacheAndVault();
            }
        }

        if (nextSubject) {
            rememberUserScope(nextSubject);
        }

        clearPendingVerification();
        setKnownSessionFlag(true);
        setIsOfflineCachedSession(false);
        localStorage.setItem('token', newToken);
        if (email) {
            const maskedEmail = maskEmailClient(email);
            localStorage.setItem('userEmail', maskedEmail);
            setUserEmail(maskedEmail);
        }
        if (previousToken !== newToken) {
            setIsLoading(readCachedUser() === null);
            setTokenObj(newToken);
            // useEffect([token]) will trigger fetchProfile() once cleanly
        } else {
            fetchProfile();
        }
        window.dispatchEvent(new Event('auth:login-success'));
    }, [fetchProfile]);

    const updateUser = useCallback((data: Partial<AuthUser>) => {
        setUser(prev => {
            if (!prev) return null;
            const updated = { ...prev, ...data };
            writeCachedUser(updated);
            return updated;
        });
    }, []);

    return (
        <AuthContext.Provider
            value={{
                token,
                isAuthenticated: Boolean(token) || Boolean(isOfflineCachedSession && user),
                isOfflineCachedSession: Boolean(isOfflineCachedSession && user),
                login,
                logout,
                refreshProfile: fetchProfile,
                userEmail,
                user,
                isLoading,
                isRestoringSession,
                updateUser,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
