import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Mail, ShieldAlert, ShieldCheck } from 'lucide-react';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { getApiMessage } from '../../lib/authErrors';

export const ProfileEmail2FACard: React.FC = () => {
    const { user, login, updateUser, refreshProfile } = useAuth();
    const { locale } = useLocale();
    const isEn = locale === 'en';

    const isEnabled = Boolean(user?.twoFactorEnabled);
    const activeMethod = user?.twoFactorMethod || (isEnabled ? 'EMAIL' : 'NONE');
    const hasPassword = user?.hasPassword !== false;

    const [step, setStep] = useState<'idle' | 'verify_enable' | 'disable'>('idle');
    const [maskedEmail, setMaskedEmail] = useState<string>('');
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [cooldown, setCooldown] = useState(0);
    const [sendingCode, setSendingCode] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [feedback, setFeedback] = useState<{
        tone: 'success' | 'danger';
        text: string;
    } | null>(null);

    useEffect(() => {
        if (cooldown <= 0) return;
        const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
        return () => window.clearTimeout(t);
    }, [cooldown]);

    const handleSendCode = async (purpose: 'ENABLE' | 'DISABLE') => {
        setSendingCode(true);
        setFeedback(null);
        try {
            const res = await api.post('/auth/2fa/email/send-code', { purpose });
            setMaskedEmail(res.data?.maskedEmail || user?.email || '');
            setCooldown(45);
            setStep(purpose === 'ENABLE' ? 'verify_enable' : 'disable');
            setFeedback({
                tone: 'success',
                text: isEn
                    ? `Verification code sent to ${res.data?.maskedEmail || 'your email'}.`
                    : `Código de verificação enviado para ${res.data?.maskedEmail || 'o seu e-mail'}.`,
            });
        } catch (err: any) {
            setFeedback({
                tone: 'danger',
                text: getApiMessage(
                    err,
                    isEn ? 'Failed to send verification code.' : 'Falha ao enviar código por e-mail.',
                ),
            });
        } finally {
            setSendingCode(false);
        }
    };

    const handleConfirmEnable = async (e: React.FormEvent) => {
        e.preventDefault();
        if (code.trim().length !== 6) return;
        setSubmitting(true);
        setFeedback(null);
        try {
            const res = await api.post('/auth/2fa/email/verify-setup', {
                code: code.trim(),
            });
            if (res.data?.token) {
                await login(res.data.token, undefined, res.data.refreshToken);
            } else {
                updateUser({ twoFactorEnabled: true, twoFactorMethod: 'EMAIL' });
                await refreshProfile();
            }
            setStep('idle');
            setCode('');
            setFeedback({
                tone: 'success',
                text: isEn
                    ? 'Email two-factor authentication enabled successfully!'
                    : 'Autenticação em 2 fatores (2FA) por e-mail ativada com sucesso!',
            });
        } catch (err: any) {
            setFeedback({
                tone: 'danger',
                text: getApiMessage(
                    err,
                    isEn ? 'Invalid or expired code.' : 'Código inválido ou expirado.',
                ),
            });
        } finally {
            setSubmitting(false);
        }
    };

    const handleConfirmDisable = async (e: React.FormEvent) => {
        e.preventDefault();
        if (code.trim().length !== 6) return;
        setSubmitting(true);
        setFeedback(null);
        try {
            await api.put('/auth/2fa', {
                enabled: false,
                code: code.trim(),
                ...(hasPassword ? { password } : {}),
            });
            updateUser({ twoFactorEnabled: false, twoFactorMethod: 'NONE' });
            await refreshProfile();
            setStep('idle');
            setCode('');
            setPassword('');
            setFeedback({
                tone: 'success',
                text: isEn
                    ? 'Two-factor authentication has been disabled.'
                    : 'Autenticação em dois fatores (2FA) desativada.',
            });
        } catch (err: any) {
            setFeedback({
                tone: 'danger',
                text: getApiMessage(
                    err,
                    isEn ? 'Could not disable 2FA.' : 'Não foi possível desativar o 2FA.',
                ),
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="p-4 sm:p-5 rounded-xl bg-surface border border-line space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                    <div
                        className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                            isEnabled
                                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-500'
                                : 'bg-surface-2 border-line text-fg-muted'
                        }`}
                    >
                        {isEnabled ? <ShieldCheck size={17} /> : <Mail size={17} />}
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm sm:text-base font-bold text-fg">
                                {isEn
                                    ? 'Two-Factor Authentication (2FA via Email)'
                                    : 'Autenticação em Dois Fatores (2FA por E-mail)'}
                            </h3>
                            <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                    isEnabled
                                        ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/25'
                                        : 'bg-surface-2 text-fg-muted border-line'
                                }`}
                            >
                                {isEnabled
                                    ? activeMethod === 'TOTP'
                                        ? isEn
                                            ? 'Active (App)'
                                            : 'Ativo (App)'
                                        : isEn
                                          ? 'Active (Email)'
                                          : 'Ativo (E-mail)'
                                    : isEn
                                      ? 'Disabled'
                                      : 'Desativado'}
                            </span>
                        </div>
                        <p className="text-xs text-fg-muted mt-0.5">
                            {isEn
                                ? 'Receive a 6-digit security verification code by email whenever you sign in from a new session.'
                                : 'Receba um código de verificação de 6 dígitos no seu e-mail ao iniciar sessão.'}
                        </p>
                    </div>
                </div>

                {step === 'idle' && (
                    <div className="shrink-0">
                        {!isEnabled ? (
                            <button
                                type="button"
                                disabled={sendingCode}
                                onClick={() => void handleSendCode('ENABLE')}
                                className="h-9 px-3.5 rounded-lg bg-accent hover:opacity-95 text-accent-on text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity disabled:opacity-50"
                            >
                                <Mail size={14} />
                                <span>
                                    {sendingCode
                                        ? isEn
                                            ? 'Sending code...'
                                            : 'A enviar código...'
                                        : isEn
                                          ? 'Enable Email 2FA'
                                          : 'Ativar 2FA por E-mail'}
                                </span>
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => {
                                    setStep('disable');
                                    setFeedback(null);
                                }}
                                className="h-9 px-3.5 rounded-lg border border-danger/30 bg-danger/10 hover:bg-danger/15 text-danger-fg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                            >
                                <ShieldAlert size={14} />
                                <span>{isEn ? 'Disable 2FA' : 'Desativar 2FA'}</span>
                            </button>
                        )}
                    </div>
                )}
            </div>

            {feedback && (
                <div
                    className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium ${
                        feedback.tone === 'success'
                            ? 'bg-accent/10 border-accent/25 text-accent-fg'
                            : 'bg-danger/10 border-danger/25 text-danger-fg'
                    }`}
                >
                    {feedback.text}
                </div>
            )}

            {/* Step: Verify Enable Email 2FA */}
            {step === 'verify_enable' && (
                <form
                    onSubmit={handleConfirmEnable}
                    className="p-4 rounded-xl bg-canvas-subtle border border-line space-y-3"
                >
                    <div className="text-xs text-fg-muted">
                        {isEn
                            ? `Enter the 6-digit code sent to ${maskedEmail || 'your email'} to activate Email 2FA:`
                            : `Insira o código de 6 dígitos enviado para ${maskedEmail || 'o seu e-mail'} para ativar o 2FA:`}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                        <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={code}
                            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="000000"
                            className="h-9 w-full sm:w-44 px-3 rounded-lg bg-surface border border-line font-mono text-sm tracking-[0.25em] text-center text-fg focus:outline-none focus:border-accent"
                            required
                        />
                        <button
                            type="submit"
                            disabled={submitting || code.length !== 6}
                            className="h-9 px-4 rounded-lg bg-accent text-accent-on text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                            <CheckCircle2 size={14} />
                            <span>
                                {submitting
                                    ? isEn
                                        ? 'Confirming...'
                                        : 'A confirmar...'
                                    : isEn
                                      ? 'Confirm & Enable'
                                      : 'Confirmar & Ativar'}
                            </span>
                        </button>
                        <button
                            type="button"
                            disabled={sendingCode || cooldown > 0}
                            onClick={() => void handleSendCode('ENABLE')}
                            className="h-9 px-3 rounded-lg border border-line bg-surface text-xs font-medium text-fg-muted hover:text-fg disabled:opacity-50"
                        >
                            {cooldown > 0
                                ? `${cooldown}s`
                                : isEn
                                  ? 'Resend code'
                                  : 'Reenviar código'}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setStep('idle');
                                setCode('');
                            }}
                            className="h-9 px-3 rounded-lg text-xs text-fg-muted hover:text-fg"
                        >
                            {isEn ? 'Cancel' : 'Cancelar'}
                        </button>
                    </div>
                </form>
            )}

            {/* Step: Disable 2FA */}
            {step === 'disable' && (
                <form
                    onSubmit={handleConfirmDisable}
                    className="p-4 rounded-xl bg-canvas-subtle border border-line space-y-3"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-fg">
                            {isEn
                                ? 'Confirm with an email OTP (or authenticator code) and your password:'
                                : 'Confirme com um código por e-mail (ou aplicativo) e a sua senha:'}
                        </span>
                        <button
                            type="button"
                            disabled={sendingCode || cooldown > 0}
                            onClick={() => void handleSendCode('DISABLE')}
                            className="text-xs font-semibold text-accent-fg hover:underline disabled:opacity-50"
                        >
                            {cooldown > 0
                                ? `${isEn ? 'Resend in' : 'Reenviar em'} ${cooldown}s`
                                : isEn
                                  ? 'Send code to my email'
                                  : 'Enviar código para o meu e-mail'}
                        </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[11px] text-fg-muted mb-1">
                                {isEn ? '6-digit code' : 'Código de 6 dígitos'}
                            </label>
                            <input
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                value={code}
                                onChange={(e) =>
                                    setCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                                }
                                placeholder="000000"
                                className="h-9 w-full px-3 rounded-lg bg-surface border border-line font-mono text-sm tracking-[0.25em] text-fg focus:outline-none focus:border-accent"
                                required
                            />
                        </div>
                        {hasPassword && (
                            <div>
                                <label className="block text-[11px] text-fg-muted mb-1">
                                    {isEn ? 'Current password' : 'Senha atual'}
                                </label>
                                <div className="relative">
                                    <KeyRound
                                        size={13}
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle"
                                    />
                                    <input
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="••••••••"
                                        className="h-9 w-full pl-8 pr-3 rounded-lg bg-surface border border-line text-xs text-fg focus:outline-none focus:border-accent"
                                        required
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                        <button
                            type="submit"
                            disabled={submitting || code.length !== 6}
                            className="h-9 px-4 rounded-lg bg-danger text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50"
                        >
                            {submitting
                                ? isEn
                                    ? 'Disabling...'
                                    : 'A desativar...'
                                : isEn
                                  ? 'Confirm Disable 2FA'
                                  : 'Confirmar Desativação'}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setStep('idle');
                                setCode('');
                                setPassword('');
                            }}
                            className="h-9 px-3 rounded-lg border border-line bg-surface text-xs text-fg-muted hover:text-fg"
                        >
                            {isEn ? 'Cancel' : 'Cancelar'}
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
};
