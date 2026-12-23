import { useState } from 'react';
import { Fingerprint, Loader2 } from 'lucide-react';
import { Divider } from '../ui/Divider';
import { cn } from '../../lib/cn';
import { useLocale } from '../../context/LocaleContext';
import { captureAttributionFromWindow } from '../../lib/attribution';
import { flushEvents, trackButtonClick } from '../../lib/tracking';
import {
    authenticateWithPasskey,
    getPasskeyErrorMessage,
    isPasskeySupported,
} from '../../lib/passkey';

const GoogleIcon = () => (
    <svg aria-hidden className="h-4 w-4 shrink-0" viewBox="0 0 24 24">
        <path
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            fill="#4285F4"
        />
        <path
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            fill="#34A853"
        />
        <path
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            fill="#FBBC05"
        />
        <path
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            fill="#EA4335"
        />
    </svg>
);

interface OAuthButtonsProps {
    className?: string;
    mode?: 'login' | 'register';
    placement?: 'top' | 'bottom';
    emailHint?: string;
    returnTo?: string | null;
    onPasskeySuccess?: (data: any) => void;
    onAuthError?: (message: string) => void;
}

/** Quick sign-in options: Google OAuth and Passkey (WebAuthn), with a contextual divider. */
export const OAuthButtons = ({
    className,
    mode = 'login',
    placement = 'top',
    emailHint,
    returnTo,
    onPasskeySuccess,
    onAuthError,
}: OAuthButtonsProps) => {
    const { locale } = useLocale();
    const isEn = locale === 'en';
    const [passkeyLoading, setPasskeyLoading] = useState(false);

    const handleGoogleClick = () => {
        if (returnTo) {
            try {
                sessionStorage.setItem('torex_oauth_return_to', returnTo);
            } catch {
                // ignore storage errors
            }
        }
        captureAttributionFromWindow();
        trackButtonClick({
            ctaTag: 'oauth_google_login',
            intent: 'oauth_google',
            label: 'Google',
            targetUrl: '/api/auth/google',
        });
        void flushEvents(true);
    };

    const handlePasskeyLogin = async () => {
        if (!isPasskeySupported()) {
            onAuthError?.(
                isEn
                    ? 'Your browser does not support Passkeys on this device.'
                    : 'Este navegador não suporta Passkeys neste dispositivo.',
            );
            return;
        }
        setPasskeyLoading(true);
        try {
            captureAttributionFromWindow();
            trackButtonClick({
                ctaTag: 'auth_passkey_login',
                intent: 'auth_passkey',
                label: 'Passkey',
                targetUrl: '/api/auth/passkey/login/options',
            });
            const data = await authenticateWithPasskey(emailHint);
            onPasskeySuccess?.(data);
        } catch (err) {
            onAuthError?.(getPasskeyErrorMessage(err, isEn ? 'en' : 'pt'));
        } finally {
            setPasskeyLoading(false);
        }
    };

    const dividerLabel =
        placement === 'top'
            ? mode === 'login'
                ? isEn
                    ? 'or sign in with email'
                    : 'ou entre com e-mail e senha'
                : isEn
                  ? 'or register with email'
                  : 'ou crie com e-mail e senha'
            : isEn
              ? 'Or continue with'
              : 'Ou continue com';

    const buttonClasses =
        'relative flex h-11 w-full items-center justify-center gap-2.5 rounded-control border border-line bg-surface/90 px-4 text-sm font-semibold text-fg shadow-sm transition-all hover:border-accent/40 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60';

    const buttonsRow = (
        <div className="grid grid-cols-2 gap-3">
            <a
                href="/api/auth/google"
                data-cta-tag="oauth_google_login"
                data-intent="oauth_google"
                data-track-explicit="true"
                onClick={handleGoogleClick}
                aria-label={isEn ? 'Continue with Google' : 'Continuar com Google'}
                className={buttonClasses}
            >
                <GoogleIcon />
                <span>Google</span>
            </a>

            <button
                type="button"
                onClick={handlePasskeyLogin}
                disabled={passkeyLoading}
                data-cta-tag="auth_passkey_login"
                data-intent="auth_passkey"
                data-track-explicit="true"
                aria-label={isEn ? 'Continue with Passkey' : 'Continuar com Passkey'}
                className={buttonClasses}
            >
                {passkeyLoading ? (
                    <Loader2 size={16} className="animate-spin text-accent-fg" aria-hidden />
                ) : (
                    <Fingerprint size={17} className="text-accent-fg" aria-hidden />
                )}
                <span>Passkey</span>
            </button>
        </div>
    );

    if (placement === 'bottom') {
        return (
            <div className={cn('space-y-4', className)}>
                <Divider label={dividerLabel} />
                {buttonsRow}
            </div>
        );
    }

    return (
        <div className={cn('space-y-3.5', className)}>
            {buttonsRow}
            {mode === 'register' && (
                <p className="text-center text-[11px] leading-snug text-fg-subtle">
                    {isEn
                        ? '1-click sign up with Google, or sign in right away with your Passkey.'
                        : 'Crie conta em 1 clique com Google ou entre já com a sua Passkey.'}
                </p>
            )}
            <Divider className="pt-1" label={dividerLabel} />
        </div>
    );
};
