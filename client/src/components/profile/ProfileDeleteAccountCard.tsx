import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Check, KeyRound, Mail, ShieldAlert, Trash2, X } from 'lucide-react';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { getApiMessage } from '../../lib/authErrors';

export const ProfileDeleteAccountCard: React.FC = () => {
    const { user, logout } = useAuth();
    const { locale } = useLocale();
    const navigate = useNavigate();
    const isEn = locale === 'en';
    const hasPassword = user?.hasPassword !== false;

    const [isOpen, setIsOpen] = useState(false);
    const [step, setStep] = useState<1 | 2 | 3>(1);

    // Step 1
    const [ackDataLoss, setAckDataLoss] = useState(false);
    const [ackSubscriptions, setAckSubscriptions] = useState(false);
    const [reason, setReason] = useState('');

    // Step 2
    const [password, setPassword] = useState('');
    const [maskedEmail, setMaskedEmail] = useState('');
    const [sendingOtp, setSendingOtp] = useState(false);

    // Step 3
    const [otp, setOtp] = useState('');
    const [confirmationText, setConfirmationText] = useState('');
    const [confirming, setConfirming] = useState(false);
    const [cooldown, setCooldown] = useState(0);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const expectedKeyword = isEn ? 'DELETE' : 'ELIMINAR';

    useEffect(() => {
        if (cooldown <= 0) return;
        const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
        return () => window.clearTimeout(t);
    }, [cooldown]);

    const resetModal = () => {
        setIsOpen(false);
        setStep(1);
        setAckDataLoss(false);
        setAckSubscriptions(false);
        setReason('');
        setPassword('');
        setOtp('');
        setConfirmationText('');
        setErrorMsg(null);
    };

    const handleInitiateDelete = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        setSendingOtp(true);
        setErrorMsg(null);
        try {
            const res = await api.post('/auth/account/delete/initiate', {
                ...(hasPassword ? { password } : {}),
                ...(reason.trim() ? { reason: reason.trim() } : {}),
            });
            setMaskedEmail(res.data?.maskedEmail || user?.email || '');
            setCooldown(45);
            setStep(3);
        } catch (err: any) {
            setErrorMsg(
                getApiMessage(
                    err,
                    isEn
                        ? 'Failed to verify password or send confirmation code.'
                        : 'Falha ao validar senha ou enviar código de confirmação.',
                ),
            );
        } finally {
            setSendingOtp(false);
        }
    };

    const handleConfirmDelete = async (e: React.FormEvent) => {
        e.preventDefault();
        setConfirming(true);
        setErrorMsg(null);
        try {
            await api.post('/auth/account/delete/confirm', {
                otp: otp.trim(),
                confirmationText: confirmationText.trim(),
                ...(hasPassword ? { password } : {}),
                ...(reason.trim() ? { reason: reason.trim() } : {}),
            });
            resetModal();
            logout();
            navigate(isEn ? '/en/login' : '/login', { replace: true });
        } catch (err: any) {
            setErrorMsg(
                getApiMessage(
                    err,
                    isEn
                        ? 'Could not permanently delete your account.'
                        : 'Não foi possível eliminar a conta permanentemente.',
                ),
            );
        } finally {
            setConfirming(false);
        }
    };

    return (
        <>
            <div className="p-4 sm:p-5 rounded-xl bg-danger/[0.04] border border-danger/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-danger/10 border border-danger/25 text-danger-fg flex items-center justify-center shrink-0">
                        <AlertTriangle size={17} />
                    </div>
                    <div>
                        <h3 className="text-sm sm:text-base font-bold text-danger-fg">
                            {isEn ? 'Delete Account (Danger Zone)' : 'Eliminar Conta (Zona de Perigo)'}
                        </h3>
                        <p className="text-xs text-fg-muted mt-0.5 max-w-xl">
                            {isEn
                                ? 'Permanently close your Torex Journal account, revoke all sessions, cancel active plans, and anonymize personal data through a 3-step verification.'
                                : 'Encerre permanentemente a sua conta no Torex Journal, revogue todas as sessões, cancele planos ativos e anonimize dados pessoais em 3 etapas de confirmação.'}
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => setIsOpen(true)}
                    className="h-9 px-4 rounded-lg border border-danger/35 bg-danger/10 hover:bg-danger text-danger-fg hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
                >
                    <Trash2 size={14} />
                    <span>{isEn ? 'Delete Account' : 'Eliminar Conta'}</span>
                </button>
            </div>

            {isOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-canvas/80 backdrop-blur-sm">
                    <div className="w-full max-w-lg rounded-2xl bg-surface border border-line shadow-2xl overflow-hidden">
                        {/* Modal Header */}
                        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-danger/10 border border-danger/25 text-danger-fg flex items-center justify-center">
                                    <ShieldAlert size={16} />
                                </div>
                                <div>
                                    <h3 className="text-sm sm:text-base font-bold text-fg">
                                        {isEn ? 'Permanent Account Deletion' : 'Eliminação Permanente de Conta'}
                                    </h3>
                                    <p className="text-[11px] text-fg-muted">
                                        {isEn ? `Step ${step} of 3` : `Etapa ${step} de 3`}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={resetModal}
                                className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-surface-2"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* Step Indicator Bar */}
                        <div className="grid grid-cols-3 gap-1 px-5 pt-3">
                            {[1, 2, 3].map((n) => (
                                <div
                                    key={n}
                                    className={`h-1.5 rounded-full transition-colors ${
                                        step >= n ? 'bg-danger' : 'bg-surface-2'
                                    }`}
                                />
                            ))}
                        </div>

                        <div className="p-5 space-y-4">
                            {errorMsg && (
                                <div className="px-3.5 py-2.5 rounded-lg bg-danger/10 border border-danger/25 text-danger-fg text-xs font-medium">
                                    {errorMsg}
                                </div>
                            )}

                            {/* STEP 1: Impact & Reason */}
                            {step === 1 && (
                                <div className="space-y-4">
                                    <div className="p-3.5 rounded-xl bg-danger/5 border border-danger/20 space-y-2 text-xs text-fg">
                                        <p className="font-semibold text-danger-fg">
                                            {isEn
                                                ? 'Read carefully before continuing:'
                                                : 'Leia atentamente antes de continuar:'}
                                        </p>
                                        <ul className="list-disc pl-4 space-y-1 text-fg-muted">
                                            <li>
                                                {isEn
                                                    ? 'All active sessions and connected devices will be immediately revoked.'
                                                    : 'Todas as sessões ativas e dispositivos conectados serão revogados de imediato.'}
                                            </li>
                                            <li>
                                                {isEn
                                                    ? 'Active subscriptions/trials will be cancelled and your personal identifiers anonymized permanently.'
                                                    : 'Subscrições ou trials ativos serão cancelados e o seu e-mail e dados pessoais serão anonimizados irreversivelmente.'}
                                            </li>
                                            <li>
                                                {isEn
                                                    ? 'You will not be able to sign back into this account.'
                                                    : 'Esta ação é irreversível e não será possível voltar a aceder a esta conta.'}
                                            </li>
                                        </ul>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-fg-muted mb-1">
                                            {isEn
                                                ? 'Reason (optional)'
                                                : 'Motivo da eliminação (opcional)'}
                                        </label>
                                        <textarea
                                            rows={2}
                                            maxLength={300}
                                            value={reason}
                                            onChange={(e) => setReason(e.target.value)}
                                            placeholder={
                                                isEn
                                                    ? 'Tell us briefly why you are closing your account...'
                                                    : 'Conte-nos brevemente o motivo...'
                                            }
                                            className="w-full rounded-xl border border-line bg-canvas-subtle p-2.5 text-xs text-fg focus:outline-none focus:border-danger/60"
                                        />
                                    </div>

                                    <div className="space-y-2 text-xs text-fg">
                                        <label className="flex items-start gap-2 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={ackDataLoss}
                                                onChange={(e) => setAckDataLoss(e.target.checked)}
                                                className="mt-0.5 rounded border-line"
                                            />
                                            <span>
                                                {isEn
                                                    ? 'I understand that account closure is permanent and cannot be undone.'
                                                    : 'Compreendo que o encerramento da conta é permanente e irreversível.'}
                                            </span>
                                        </label>
                                        <label className="flex items-start gap-2 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={ackSubscriptions}
                                                onChange={(e) => setAckSubscriptions(e.target.checked)}
                                                className="mt-0.5 rounded border-line"
                                            />
                                            <span>
                                                {isEn
                                                    ? 'I acknowledge all active sessions and plans will be cancelled.'
                                                    : 'Aceito que todas as sessões e planos ativos sejam encerrados.'}
                                            </span>
                                        </label>
                                    </div>

                                    <div className="flex justify-end gap-2 pt-2 border-t border-line-subtle">
                                        <button
                                            type="button"
                                            onClick={resetModal}
                                            className="h-9 px-3.5 rounded-lg border border-line bg-surface-2 text-xs font-semibold text-fg"
                                        >
                                            {isEn ? 'Cancel' : 'Cancelar'}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={!ackDataLoss || !ackSubscriptions}
                                            onClick={() => setStep(2)}
                                            className="h-9 px-4 rounded-lg bg-danger text-white text-xs font-semibold disabled:opacity-40"
                                        >
                                            {isEn ? 'Continue to Verification' : 'Continuar'}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* STEP 2: Password + Email Code Dispatch */}
                            {step === 2 && (
                                <form onSubmit={handleInitiateDelete} className="space-y-4">
                                    <p className="text-xs text-fg-muted leading-relaxed">
                                        {hasPassword
                                            ? isEn
                                                ? 'Verify your current password so we can send a 6-digit final confirmation code to your email.'
                                                : 'Confirme a sua senha atual para enviarmos um código final de 6 dígitos para o seu e-mail.'
                                            : isEn
                                              ? 'We will send a 6-digit confirmation code to your registered email address.'
                                              : 'Vamos enviar um código final de 6 dígitos para o seu e-mail registado.'}
                                    </p>

                                    {hasPassword && (
                                        <div>
                                            <label className="block text-xs font-medium text-fg-muted mb-1">
                                                {isEn ? 'Current Password' : 'Senha Atual'}
                                            </label>
                                            <div className="relative">
                                                <KeyRound
                                                    size={14}
                                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle"
                                                />
                                                <input
                                                    type="password"
                                                    value={password}
                                                    onChange={(e) => setPassword(e.target.value)}
                                                    placeholder="••••••••"
                                                    className="h-9 w-full pl-9 pr-3 rounded-lg bg-canvas-subtle border border-line text-xs text-fg focus:outline-none focus:border-danger/60"
                                                    required
                                                />
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex justify-between gap-2 pt-2 border-t border-line-subtle">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setErrorMsg(null);
                                                setStep(1);
                                            }}
                                            className="h-9 px-3.5 rounded-lg border border-line bg-surface-2 text-xs font-semibold text-fg"
                                        >
                                            {isEn ? 'Back' : 'Voltar'}
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={sendingOtp || (hasPassword && !password)}
                                            className="h-9 px-4 rounded-lg bg-danger text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                                        >
                                            <Mail size={14} />
                                            <span>
                                                {sendingOtp
                                                    ? isEn
                                                        ? 'Sending code...'
                                                        : 'A enviar código...'
                                                    : isEn
                                                      ? 'Send Confirmation Code'
                                                      : 'Enviar Código por E-mail'}
                                            </span>
                                        </button>
                                    </div>
                                </form>
                            )}

                            {/* STEP 3: Final Email OTP + Explicit Keyword */}
                            {step === 3 && (
                                <form onSubmit={handleConfirmDelete} className="space-y-3.5">
                                    <div className="text-xs text-fg-muted">
                                        {isEn
                                            ? `Enter the 6-digit code sent to ${maskedEmail || 'your email'} and type "${expectedKeyword}" to finalize:`
                                            : `Insira o código de 6 dígitos enviado para ${maskedEmail || 'o seu e-mail'} e digite "${expectedKeyword}" para concluir:`}
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between mb-1">
                                            <label className="text-xs font-medium text-fg-muted">
                                                {isEn ? '6-Digit Email Code' : 'Código de 6 Dígitos'}
                                            </label>
                                            <button
                                                type="button"
                                                disabled={sendingOtp || cooldown > 0}
                                                onClick={() => void handleInitiateDelete()}
                                                className="text-[11px] font-semibold text-accent-fg hover:underline disabled:opacity-50"
                                            >
                                                {cooldown > 0
                                                    ? `${cooldown}s`
                                                    : isEn
                                                      ? 'Resend code'
                                                      : 'Reenviar'}
                                            </button>
                                        </div>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={6}
                                            value={otp}
                                            onChange={(e) =>
                                                setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                                            }
                                            placeholder="000000"
                                            className="h-9 w-full px-3 rounded-lg bg-canvas-subtle border border-line font-mono text-sm tracking-[0.25em] text-fg focus:outline-none focus:border-danger/60"
                                            required
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-fg-muted mb-1">
                                            {isEn
                                                ? `Type ${expectedKeyword} to confirm`
                                                : `Digite ${expectedKeyword} para confirmar`}
                                        </label>
                                        <input
                                            type="text"
                                            value={confirmationText}
                                            onChange={(e) => setConfirmationText(e.target.value)}
                                            placeholder={expectedKeyword}
                                            className="h-9 w-full px-3 rounded-lg bg-canvas-subtle border border-line text-xs font-mono uppercase text-fg focus:outline-none focus:border-danger/60"
                                            required
                                        />
                                    </div>

                                    <div className="flex justify-between gap-2 pt-2 border-t border-line-subtle">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setErrorMsg(null);
                                                setStep(2);
                                            }}
                                            className="h-9 px-3.5 rounded-lg border border-line bg-surface-2 text-xs font-semibold text-fg"
                                        >
                                            {isEn ? 'Back' : 'Voltar'}
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={
                                                confirming ||
                                                otp.length !== 6 ||
                                                confirmationText.trim().toUpperCase() !==
                                                    expectedKeyword
                                            }
                                            className="h-9 px-4 rounded-lg bg-danger text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
                                        >
                                            <Check size={14} />
                                            <span>
                                                {confirming
                                                    ? isEn
                                                        ? 'Deleting...'
                                                        : 'A eliminar...'
                                                    : isEn
                                                      ? 'Permanently Delete Account'
                                                      : 'Eliminar Conta Definitivamente'}
                                            </span>
                                        </button>
                                    </div>
                                </form>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};
