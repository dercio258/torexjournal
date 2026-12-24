import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Key, Loader2, Mail, Moon, ShieldCheck, Sun, Eye } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useTheme } from '../../context/ThemeContext';
import api from '../../api';
import { AdminRoleType, isValidAdminToken } from '../../lib/adminAuth';

const GoogleIcon = () => (
    <svg aria-hidden className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24">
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

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
    not_authorized: 'Esta conta Google não está autorizada para acesso administrativo.',
    email_not_verified: 'O e-mail desta conta Google não está verificado.',
    cancelled: 'Autenticação com Google cancelada.',
    invalid_state: 'A verificação de segurança expirou. Tente novamente.',
    provider_unavailable: 'O login via Google não está configurado no servidor.',
    google_failed: 'Não foi possível concluir a autenticação com Google. Tente novamente.',
};

interface ChallengeMeta {
    maskedEmail: string;
    name: string;
    adminType: AdminRoleType;
}

export const AdminLogin = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { theme, toggleTheme } = useTheme();

    const [challengeId, setChallengeId] = useState<string | null>(null);
    const [challengeMeta, setChallengeMeta] = useState<ChallengeMeta | null>(null);
    const [loadingChallenge, setLoadingChallenge] = useState(false);
    const [otp, setOtp] = useState('');
    const [isVerifying, setIsVerifying] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (isValidAdminToken()) {
            navigate('/admin/dashboard', { replace: true });
        }
    }, [navigate]);

    useEffect(() => {
        const oauthError = searchParams.get('oauthError');
        const incomingChallenge = searchParams.get('challenge');

        if (!oauthError && !incomingChallenge) return;

        window.history.replaceState({}, document.title, window.location.pathname);

        if (oauthError) {
            setError(OAUTH_ERROR_MESSAGES[oauthError] || OAUTH_ERROR_MESSAGES.google_failed);
            return;
        }

        if (incomingChallenge) {
            setChallengeId(incomingChallenge);
            setLoadingChallenge(true);
            setError('');
            api.get(`/admin/auth/google/challenge/${encodeURIComponent(incomingChallenge)}`)
                .then((res) => {
                    if (res.data?.valid) {
                        setChallengeMeta({
                            maskedEmail: String(res.data.maskedEmail || ''),
                            name: String(res.data.name || ''),
                            adminType: res.data.adminType || 'AUDITOR',
                        });
                    } else {
                        setChallengeId(null);
                        setError('Sessão de verificação expirada. Autentique novamente com Google.');
                    }
                })
                .catch((err: any) => {
                    setChallengeId(null);
                    setError(
                        err?.response?.data?.message ||
                            'Sessão de verificação expirada. Autentique novamente com Google.',
                    );
                })
                .finally(() => {
                    setLoadingChallenge(false);
                });
        }
    }, [searchParams]);

    const handleVerifyOtp = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!challengeId || otp.length !== 6) return;
        setError('');
        setIsVerifying(true);

        try {
            const res = await api.post('/admin/auth/verify-challenge', {
                challengeId,
                otp,
            });

            if (res.data?.success && res.data?.token) {
                localStorage.setItem('adminToken', res.data.token);
                const resolvedType: AdminRoleType =
                    res.data?.user?.adminType || challengeMeta?.adminType || 'SUPER_ADMIN';
                navigate(resolvedType === 'AGENT' ? '/admin/mail' : '/admin/dashboard', {
                    replace: true,
                });
            } else {
                setError('Verificação falhou. Token não recebido.');
            }
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Código de verificação inválido ou expirado.');
        } finally {
            setIsVerifying(false);
        }
    };

    const renderRoleBadge = (role: AdminRoleType) => {
        if (role === 'AUDITOR') {
            return (
                <>
                    <Eye className="h-3.5 w-3.5 text-amber-500" />
                    <span>Auditor · Somente Leitura</span>
                </>
            );
        }
        if (role === 'AGENT') {
            return (
                <>
                    <Mail className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Atendente · Central de E-mails</span>
                </>
            );
        }
        return (
            <>
                <ShieldCheck className="h-3.5 w-3.5 text-accent-fg" />
                <span>Super Admin · Acesso Total</span>
            </>
        );
    };

    const showOtpStep = Boolean(challengeId);

    return (
        <div className="min-h-screen bg-canvas text-fg flex flex-col justify-between p-4 sm:p-6">
            <div className="flex items-center justify-between max-w-md w-full mx-auto">
                <Link
                    to="/"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted hover:text-fg transition-colors"
                >
                    <ArrowLeft className="h-3.5 w-3.5" /> Voltar ao início
                </Link>
                <button
                    type="button"
                    onClick={toggleTheme}
                    className="rounded-lg border border-line bg-surface p-2 text-fg-muted hover:text-fg transition-colors"
                    aria-label="Alternar tema"
                >
                    {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
            </div>

            <div className="flex-1 flex items-center justify-center py-6">
                <Card className="w-full max-w-md p-7 sm:p-8 border-line bg-surface shadow-panel relative overflow-hidden">
                    <div
                        aria-hidden
                        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent"
                    />

                    {!showOtpStep ? (
                        <>
                            <div className="text-center mb-7">
                                <div className="inline-flex h-12 w-12 items-center justify-center bg-accent/15 border border-accent/25 text-accent-fg rounded-2xl mb-4">
                                    <ShieldCheck className="w-6 h-6" />
                                </div>
                                <h1 className="text-2xl font-bold tracking-tight text-fg">
                                    Torex Command Center
                                </h1>
                                <p className="text-fg-muted text-sm mt-1.5">
                                    Acesso restrito a contas Google autorizadas com confirmação OTP
                                </p>
                            </div>

                            {error && (
                                <div className="bg-rose-500/10 border border-rose-500/25 text-danger-fg p-3 rounded-xl mb-5 text-xs sm:text-sm text-center">
                                    {error}
                                </div>
                            )}

                            <div className="space-y-4">
                                <a
                                    href="/api/admin/auth/google"
                                    className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-line bg-canvas px-4 text-sm font-semibold text-fg shadow-sm transition-all hover:border-accent/50 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 active:scale-[0.99]"
                                >
                                    <GoogleIcon />
                                    <span>Continuar com Google</span>
                                </a>

                                <div className="rounded-xl border border-line bg-canvas/60 p-3.5 text-xs text-fg-muted leading-relaxed">
                                    <p className="font-semibold text-fg mb-1">
                                        Autenticação exclusiva em 2 etapas
                                    </p>
                                    <p>
                                        Após validar a sua conta Google autorizada, enviamos um código OTP de 6 dígitos para o e-mail administrativo de segurança.
                                    </p>
                                </div>
                            </div>
                        </>
                    ) : loadingChallenge ? (
                        <div className="py-10 flex flex-col items-center gap-3 text-fg-muted text-sm">
                            <Loader2 className="h-6 w-6 animate-spin text-accent-fg" />
                            <span>A validar sessão Google...</span>
                        </div>
                    ) : (
                        <>
                            <div className="text-center mb-6">
                                <div className="inline-flex h-12 w-12 items-center justify-center bg-accent/15 border border-accent/25 text-accent-fg rounded-2xl mb-4">
                                    <Key className="w-6 h-6" />
                                </div>
                                <h1 className="text-2xl font-bold tracking-tight text-fg">
                                    Confirmação OTP
                                </h1>
                                <p className="text-fg-muted text-sm mt-1">
                                    Digite o código de 6 dígitos enviado para o e-mail administrativo.
                                </p>
                                {challengeMeta && (
                                    <div className="mt-3 flex flex-col items-center gap-1.5">
                                        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 py-1 text-[11px] font-semibold text-fg">
                                            {renderRoleBadge(challengeMeta.adminType)}
                                        </span>
                                        {challengeMeta.maskedEmail && (
                                            <span className="text-[11px] text-fg-subtle">
                                                Conta Google: {challengeMeta.maskedEmail}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>

                            {error && (
                                <div className="bg-rose-500/10 border border-rose-500/25 text-danger-fg p-3 rounded-xl mb-5 text-xs sm:text-sm text-center">
                                    {error}
                                </div>
                            )}

                            <form onSubmit={handleVerifyOtp} className="space-y-4">
                                <div>
                                    <label className="block text-xs font-semibold uppercase tracking-wider text-fg-muted mb-1.5 text-center">
                                        Código de Verificação
                                    </label>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={6}
                                        autoFocus
                                        value={otp}
                                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                        className="w-full bg-canvas border border-line rounded-xl px-4 py-3 text-center text-2xl tracking-[0.35em] font-bold text-fg focus:outline-none focus:border-accent transition-colors"
                                        placeholder="000000"
                                        required
                                    />
                                </div>

                                <Button
                                    variant="brand"
                                    size="lg"
                                    fullWidth
                                    isLoading={isVerifying}
                                    disabled={otp.length !== 6}
                                    type="submit"
                                >
                                    Validar & Acessar Painel
                                </Button>

                                <button
                                    type="button"
                                    onClick={() => {
                                        setChallengeId(null);
                                        setChallengeMeta(null);
                                        setOtp('');
                                        setError('');
                                    }}
                                    className="w-full flex items-center justify-center gap-2 text-fg-muted hover:text-fg transition-colors text-xs sm:text-sm pt-2"
                                >
                                    <ArrowLeft className="w-4 h-4" /> Voltar e escolher outra conta Google
                                </button>
                            </form>
                        </>
                    )}
                </Card>
            </div>

            <div className="text-center text-[11px] text-fg-subtle">
                Torex Journal · Área Administrativa Restrita
            </div>
        </div>
    );
};
