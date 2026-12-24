import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, BrainCircuit, History, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocale } from '../context/LocaleContext';
import api from '../api';
import { AuthLayout } from '../layouts/AuthLayout';
import { AuthCard } from '../components/auth/AuthCard';
import { AuthAside } from '../components/auth/AuthAside';
import { OAuthButtons } from '../components/auth/OAuthButtons';
import { CloudflareTurnstile } from '../components/auth/CloudflareTurnstile';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';
import { Logo } from '../components/ui/Logo';
import { Input } from '../components/ui/Input';
import { PasswordInput } from '../components/ui/PasswordInput';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { useCountdown } from '../hooks/useCountdown';
import { EMAIL_RE, getApiMessage, isRateLimited, parseRetryAfter, sanitizeClientErrorMessage } from '../lib/authErrors';
import { mergeSessionUtmsIntoSearch, sanitizeReturnTo } from '../lib/attribution';
import { savePendingVerification } from '../lib/pendingVerification';
import { identifyUserOnTracker, trackConversion } from '../lib/tracking';

type FieldErrors = Partial<Record<'email' | 'password', string>>;

/**
 * Backward compatibility: e-mails already sent by the backend link to
 * `/login?recover=true&...`, and older social flows used
 * `/login?twoFactorRequired=true&userId=...`. Forward them to the new routes.
 */
const useLegacyRedirect = (): string | null => {
    const { search } = useLocation();
    const params = new URLSearchParams(search);
    if (params.get('recover') === 'true' && params.get('email') && params.get('token') && params.get('sig')) {
        return `/forgot-password${search}`;
    }
    const userId = params.get('userId');
    if (params.get('twoFactorRequired') === 'true' && userId) {
        const nextParams = new URLSearchParams();
        nextParams.set('twoFactorToken', userId);
        const safeReturnTo = sanitizeReturnTo(params.get('returnTo'));
        if (safeReturnTo) nextParams.set('returnTo', safeReturnTo);
        return `/2fa?${nextParams.toString()}`;
    }
    return null;
};

export const Login = () => {
    const { login } = useAuth();
    const { locale } = useLocale();
    const isEn = locale === 'en';
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const legacyRedirect = useLegacyRedirect();

    const safeReturnTo = sanitizeReturnTo(searchParams.get('returnTo'));
    const sessionExpired = searchParams.get('reason') === 'session_expired';
    const oauthErrorParam = searchParams.get('oauthError');
    const oauthErrorMessage = React.useMemo(() => {
        if (!oauthErrorParam) return null;
        switch (oauthErrorParam) {
            case 'cancelled':
                return isEn
                    ? 'Google sign-in was cancelled. You can try again whenever you want.'
                    : 'O login com Google foi cancelado. Pode tentar novamente quando quiser.';
            case 'invalid_state':
                return isEn
                    ? 'Security verification expired during Google sign-in. Please try again.'
                    : 'A verificação de segurança expirou durante o login com Google. Tente novamente.';
            case 'account_blocked':
                return isEn
                    ? 'This account has been blocked. Please reset your password or contact support.'
                    : 'Esta conta foi bloqueada. Redefina a sua senha ou contacte o suporte.';
            case 'provider_unavailable':
                return isEn
                    ? 'Google sign-in is temporarily unavailable. Use email/password or a Passkey.'
                    : 'O login com Google está temporariamente indisponível. Use e-mail/senha ou Passkey.';
            case 'email_not_verified':
                return isEn
                    ? 'Your Google email address is not verified.'
                    : 'O e-mail da sua conta Google não está verificado.';
            default:
                return isEn
                    ? 'Unable to complete Google sign-in. Please try again.'
                    : 'Não foi possível concluir o login com Google. Tente novamente.';
        }
    }, [isEn, oauthErrorParam]);
    const infoMessage = (location.state as { infoMessage?: string } | null)?.infoMessage || null;

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
    const [error, setError] = useState<string | null>(oauthErrorMessage);
    const [isLoading, setIsLoading] = useState(false);
    const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
    const [turnstileRequired, setTurnstileRequired] = useState(false);
    const [turnstileReset, setTurnstileReset] = useState(0);
    const cooldown = useCountdown();

    React.useEffect(() => {
        if (!oauthErrorParam) return;
        setError(oauthErrorMessage);
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete('oauthError');
        const nextSearch = nextParams.toString();
        window.history.replaceState(
            {},
            document.title,
            `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`,
        );
    }, [oauthErrorMessage, oauthErrorParam, searchParams]);

    const handlePasskeySuccess = (data: any) => {
        setError(null);
        if (data?.twoFactorRequired && data?.twoFactorToken) {
            const nextParams = new URLSearchParams();
            nextParams.set('twoFactorToken', data.twoFactorToken);
            if (data.twoFactorType) nextParams.set('method', String(data.twoFactorType));
            if (safeReturnTo) nextParams.set('returnTo', safeReturnTo);
            navigate(`/2fa?${nextParams.toString()}`);
            return;
        }
        if (data?.token) {
            login(data.token);
            void identifyUserOnTracker();
            trackConversion('login', { metadata: { method: 'passkey' } });
            navigate(safeReturnTo || '/dashboard', { replace: true });
        }
    };

    if (legacyRedirect) return <Navigate to={legacyRedirect} replace />;

    const baseAuthSearch = safeReturnTo ? `?returnTo=${encodeURIComponent(safeReturnTo)}` : '';
    const registerSearch = mergeSessionUtmsIntoSearch(baseAuthSearch);
    const loginSearch = mergeSessionUtmsIntoSearch(baseAuthSearch);

    const validate = (): FieldErrors => {
        const errors: FieldErrors = {};
        if (!email.trim()) errors.email = isEn ? 'Enter your email address.' : 'Informe seu e-mail.';
        else if (!EMAIL_RE.test(email.trim())) errors.email = isEn ? 'Enter a valid email address.' : 'E-mail inválido.';
        if (!password) errors.password = isEn ? 'Enter your password.' : 'Informe sua senha.';
        return errors;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        const errors = validate();
        setFieldErrors(errors);
        if (Object.keys(errors).length) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setError(
                isEn
                    ? 'You are offline. Reconnect to sign in.'
                    : 'Sem ligação à internet. Reconecte-se para fazer login.',
            );
            return;
        }
        if (turnstileRequired && !turnstileToken) {
            setError(
                isEn
                    ? 'Complete the Cloudflare security verification to continue.'
                    : 'Conclua a verificação de segurança Cloudflare para continuar.',
            );
            return;
        }

        setIsLoading(true);
        try {
            const res = await api.post('/auth/login', {
                email: email.trim(),
                password,
                ...(turnstileToken ? { turnstileToken } : {}),
            });
            if (!res.data.success) {
                setError(
                    sanitizeClientErrorMessage(
                        res.data.message,
                        res.status,
                        isEn ? 'Invalid credentials.' : 'Credenciais inválidas.',
                        locale,
                    ),
                );
                setTurnstileReset((n) => n + 1);
                return;
            }
            if (res.data.requiresEmailVerification && res.data.verificationToken) {
                const pending = {
                    verificationToken: res.data.verificationToken,
                    emailMasked: res.data.emailMasked || email.trim(),
                    returnTo: safeReturnTo,
                    fromLogin: true,
                    codeSent: res.data.codeSent !== false,
                };
                savePendingVerification(pending);
                navigate('/verify-account', {
                    replace: true,
                    state: { pendingVerification: pending },
                });
                return;
            }
            if (res.data.twoFactorRequired) {
                const nextParams = new URLSearchParams();
                nextParams.set('twoFactorToken', res.data.twoFactorToken);
                if (res.data.twoFactorType) nextParams.set('method', String(res.data.twoFactorType));
                if (safeReturnTo) nextParams.set('returnTo', safeReturnTo);
                navigate(`/2fa?${nextParams.toString()}`);
            } else {
                login(res.data.token);
                void identifyUserOnTracker();
                trackConversion('login', { metadata: { method: 'email_password' } });
                navigate(safeReturnTo || '/dashboard', { replace: true });
            }
        } catch (err) {
            const message = getApiMessage(
                err,
                isEn ? 'Unable to reach authentication server.' : 'Erro ao conectar com o servidor.',
                locale,
            );
            setError(message);
            setTurnstileReset((n) => n + 1);
            if (isRateLimited(err)) cooldown.start(parseRetryAfter(message, 60));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthLayout
            showHeader={false}
            alignTop
            cardMaxWidthClass="max-w-[440px]"
            aside={
                <AuthAside
                    eyebrow={isEn ? 'Institutional Trading OS' : 'Plataforma Quantitativa & IA'}
                    title={
                        isEn ? (
                            <>
                                Backtest your setups. <span className="text-accent-fg">Let AI sharpen the edge.</span>
                            </>
                        ) : (
                            <>
                                Transforme dados em <span className="text-accent-fg">consistência.</span>
                            </>
                        )
                    }
                    description={
                        isEn
                            ? 'Replay historical market sessions candle-by-candle, stress-test risk rules before risking live equity, and let our AI engine isolate the exact behaviors driving your expectancy.'
                            : 'Acesse seu diário automatizado, valide cenários em backtest histórico e descubra com IA os padrões que estão drenando ou alavancando seu capital.'
                    }
                    highlights={
                        isEn
                            ? [
                                  'Multi-timeframe Market Replay & Strategy Backtester',
                                  'AI Trade Copilot diagnosing execution leaks & expectancy',
                                  'MT5 & Deriv sync with Net P&L, Profit Factor & R-multiple stats',
                              ]
                            : [
                                  'Importação automática das suas operações MT5 e Deriv',
                                  'Backtest histórico e diagnóstico inteligente por IA',
                                  'Relatórios de performance e calendário de P&L',
                              ]
                    }
                    footer={
                        <div className="grid grid-cols-2 gap-3.5 pt-2">
                            <div className="rounded-xl border border-line bg-raised/70 p-4 backdrop-blur-md">
                                <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent-fg">
                                    <BrainCircuit size={15} aria-hidden />
                                    <span>{isEn ? 'AI Diagnostics' : 'IA Analítica'}</span>
                                </div>
                                <p className="text-xs leading-relaxed text-fg-muted">
                                    {isEn
                                        ? 'Detects tilt cycles, session edge decay, and optimal R:R windows automatically.'
                                        : 'Identifica padrões emocionais, horários lucrativos e gargalos de execução.'}
                                </p>
                            </div>
                            <div className="rounded-xl border border-line bg-raised/70 p-4 backdrop-blur-md">
                                <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent-fg">
                                    <History size={15} aria-hidden />
                                    <span>{isEn ? 'Backtest Lab' : 'Laboratório Backtest'}</span>
                                </div>
                                <p className="text-xs leading-relaxed text-fg-muted">
                                    {isEn
                                        ? 'Simulate setups tick-by-tick across historical feeds before deploying real capital.'
                                        : 'Simule entradas vela a vela em dados históricos antes de operar em conta real.'}
                                </p>
                            </div>
                        </div>
                    }
                />
            }
        >
            <AuthCard
                topBar={
                    <div className="flex items-center justify-between gap-3">
                        <Logo to="/" size="sm" />
                        <LanguageSwitcher variant="pill" />
                    </div>
                }
                tabs={[
                    { label: isEn ? 'Sign in' : 'Entrar', to: `/login${loginSearch}`, active: true },
                    { label: isEn ? 'Create account' : 'Criar conta', to: `/register${registerSearch}`, active: false },
                ]}
                title={isEn ? 'Welcome back' : 'Bem-vindo de volta'}
                description={
                    isEn
                        ? 'Access your workspace with Google, Passkey, or email.'
                        : 'Acesse o seu painel com Google, Passkey ou e-mail e senha.'
                }
                securityNote={
                    <>
                        <ShieldCheck size={14} className="shrink-0 text-accent-fg" aria-hidden />
                        <span>
                            {isEn
                                ? 'Protected with end-to-end encryption & WebAuthn'
                                : 'Sessão protegida com encriptação & WebAuthn'}
                        </span>
                    </>
                }
                footer={
                    isEn ? (
                        <>
                            New to Torex Journal?{' '}
                            <Link to={`/register${registerSearch}`} className="font-bold text-accent-fg transition-colors hover:text-accent-hover">
                                Start free workspace
                            </Link>
                        </>
                    ) : (
                        <>
                            Não tem uma conta?{' '}
                            <Link to={`/register${registerSearch}`} className="font-bold text-accent-fg transition-colors hover:text-accent-hover">
                                Começar teste grátis
                            </Link>
                        </>
                    )
                }
            >
                <div className="space-y-4">
                    {infoMessage && !error && <Alert tone="info">{infoMessage}</Alert>}
                    {sessionExpired && !error && !infoMessage && (
                        <Alert tone="info">
                            {isEn
                                ? 'Your session expired for security. Sign in again to resume where you left off.'
                                : 'Sua sessão expirou por segurança. Faça login novamente para continuar de onde parou.'}
                        </Alert>
                    )}
                    {error && <Alert tone="error">{error}</Alert>}

                    <OAuthButtons
                        placement="top"
                        mode="login"
                        emailHint={email}
                        returnTo={safeReturnTo}
                        onPasskeySuccess={handlePasskeySuccess}
                        onAuthError={setError}
                    />
                </div>

                <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
                    <Input
                        variant="field"
                        label={isEn ? 'Email' : 'E-mail'}
                        name="email"
                        type="email"
                        autoComplete="email webauthn"
                        placeholder={isEn ? 'trader@torexjournal.com' : 'exemplo@torex.com'}
                        icon={<Mail size={18} />}
                        value={email}
                        onChange={(e) => {
                            setEmail(e.target.value);
                            if (fieldErrors.email) setFieldErrors((fe) => ({ ...fe, email: undefined }));
                        }}
                        error={fieldErrors.email}
                        autoFocus
                    />

                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                            <label
                                htmlFor="login-password"
                                className="text-xs font-semibold uppercase tracking-wider text-fg-muted"
                            >
                                {isEn ? 'Password' : 'Senha'}
                            </label>
                            <Link
                                to="/forgot-password"
                                className="text-xs font-semibold text-accent-fg transition-colors hover:text-accent-hover"
                            >
                                {isEn ? 'Forgot password?' : 'Esqueceu a senha?'}
                            </Link>
                        </div>
                        <PasswordInput
                            id="login-password"
                            name="password"
                            autoComplete="current-password"
                            placeholder="••••••••"
                            icon={<Lock size={18} />}
                            value={password}
                            onChange={(e) => {
                                setPassword(e.target.value);
                                if (fieldErrors.password) setFieldErrors((fe) => ({ ...fe, password: undefined }));
                            }}
                            error={fieldErrors.password}
                        />
                    </div>

                    <CloudflareTurnstile
                        action="login"
                        resetTrigger={turnstileReset}
                        onTokenChange={setTurnstileToken}
                        onRequirementChange={setTurnstileRequired}
                    />

                    <Button
                        type="submit"
                        variant="brand"
                        size="lg"
                        fullWidth
                        isLoading={isLoading}
                        disabled={cooldown.active}
                        iconRight={!cooldown.active && <ArrowRight size={18} aria-hidden />}
                    >
                        {cooldown.active
                            ? isEn
                                ? `Wait ${cooldown.remaining}s`
                                : `Aguarde ${cooldown.remaining}s`
                            : isEn
                              ? 'Sign in with Email'
                              : 'Entrar na Plataforma'}
                    </Button>
                </form>
            </AuthCard>
        </AuthLayout>
    );
};
