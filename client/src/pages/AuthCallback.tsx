import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLocale } from '../context/LocaleContext';
import { StandalonePageSkeleton } from '../components/ui/Skeleton';
import { sanitizeReturnTo } from '../lib/attribution';
import { identifyUserOnTracker, trackConversion } from '../lib/tracking';
import api from '../api';

export const AuthCallback = () => {
    const { login } = useAuth();
    const { locale } = useLocale();
    const isEn = locale === 'en';
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const exchangedCodeRef = useRef<string | null>(null);

    useEffect(() => {
        const code = searchParams.get('code');
        const legacyToken = searchParams.get('token');
        const requiresContact = searchParams.get('requiresContact') === 'true';
        let storedReturnTo: string | null = null;
        try {
            storedReturnTo = sessionStorage.getItem('torex_oauth_return_to');
            if (storedReturnTo !== null) {
                sessionStorage.removeItem('torex_oauth_return_to');
            }
        } catch {
            storedReturnTo = null;
        }
        const returnTo = sanitizeReturnTo(searchParams.get('returnTo') || storedReturnTo);

        const redirectWithAuthError = () => {
            navigate('/login', {
                replace: true,
                state: {
                    infoMessage: isEn
                        ? 'Unable to complete social sign-in. Please try again.'
                        : 'Não foi possível concluir o login social. Tente novamente.',
                },
            });
        };

        const completeSignIn = async (token: string, needsContact: boolean) => {
            login(token);
            await identifyUserOnTracker();
            trackConversion('login', { metadata: { method: 'oauth' } });
            if (needsContact) {
                navigate('/complete-profile', { replace: true });
            } else {
                // OnboardingSurvey runs automatically inside MainLayout when onboardingCompleted === false
                navigate(returnTo || '/dashboard', { replace: true });
            }
        };

        if (code) {
            if (exchangedCodeRef.current === code) {
                return;
            }
            exchangedCodeRef.current = code;

            // Immediately strip sensitive query parameters from browser history/URL bar
            if (window.location.search) {
                window.history.replaceState({}, document.title, window.location.pathname);
            }

            api.post('/auth/oauth/exchange', { code })
                .then((res) => {
                    const data = res.data;
                    if (data?.twoFactorRequired && data?.twoFactorToken) {
                        const q = new URLSearchParams();
                        q.set('twoFactorToken', data.twoFactorToken);
                        if (data.twoFactorType) q.set('method', String(data.twoFactorType));
                        if (returnTo) q.set('returnTo', returnTo);
                        navigate(`/2fa?${q.toString()}`, { replace: true });
                        return;
                    }
                    if (data?.token) {
                        void completeSignIn(data.token, Boolean(data.requiresContact));
                        return;
                    }
                    redirectWithAuthError();
                })
                .catch(() => {
                    redirectWithAuthError();
                });
            return;
        }

        if (window.location.search) {
            window.history.replaceState({}, document.title, window.location.pathname);
        }

        if (legacyToken) {
            void completeSignIn(legacyToken, requiresContact);
        } else {
            navigate('/login', { replace: true });
        }
    }, [isEn, login, navigate, searchParams]);

    return <StandalonePageSkeleton />;
};
