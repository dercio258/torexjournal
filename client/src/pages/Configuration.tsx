import React, { useState, useEffect, useRef } from 'react';
import {
    Shield,
    User,
    CheckCircle2,
    Camera,
    Upload,
    RefreshCw,
    Trash2,
    AlertCircle,
    X,
    Eye,
    EyeOff,
    Mail,
    Smartphone,
    Copy,
    Check,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { AiMemoryCard } from '../components/ai/AiMemoryCard';
import { PasskeyManagerCard } from '../components/settings/PasskeyManagerCard';
import { AccountRiskGuardrailsPanel } from '../components/trading/AccountRiskGuardrailsPanel';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';
import { ConfigurationSkeleton } from '../components/ui/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useLocale } from '../context/LocaleContext';
import { getApiMessage } from '../lib/authErrors';
import api from '../api';
import {
    updateUserContactOfflineAware,
    updateUserPreferencesOfflineAware,
    updateUserProfileOfflineAware,
} from '../services/offlineMutations';

interface UserProfile {
    id: string;
    name: string;
    username?: string;
    email: string;
    avatarUrl?: string | null;
    whatsapp?: string;
    token?: string;
    is_connected: boolean;
    role?: string;
    twoFactorEnabled: boolean;
    twoFactorMethod?: 'NONE' | 'EMAIL' | 'TOTP';
    hasPassword?: boolean;
    dailyLossLimit?: number;
    notificationPreferences?: Record<string, boolean>;
}

const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];

export const Configuration = () => {
    const { user: authUser, login, updateUser, refreshProfile } = useAuth();
    const { locale } = useLocale();
    const isEn = locale === 'en';
    const [user, setUser] = useState<UserProfile | null>(() =>
        authUser
            ? {
                  id: authUser.id,
                  name: authUser.name || authUser.username || '',
                  username: authUser.username,
                  email: authUser.email,
                  avatarUrl: authUser.avatarUrl,
                  whatsapp: authUser.whatsapp || '',
                  is_connected: Boolean(authUser.is_connected),
                  twoFactorEnabled: Boolean(authUser.twoFactorEnabled),
                  twoFactorMethod: authUser.twoFactorMethod || (authUser.twoFactorEnabled ? 'EMAIL' : 'NONE'),
                  hasPassword: authUser.hasPassword,
                  notificationPreferences: authUser.notificationPreferences || {},
              }
            : null
    );
    const [isLoading, setIsLoading] = useState(() => !authUser);

    const [show2FASetup, setShow2FASetup] = useState(false);
    const [show2FAMethodPicker, setShow2FAMethodPicker] = useState(false);
    const [setup2faMethod, setSetup2faMethod] = useState<'TOTP' | 'EMAIL'>('TOTP');
    const [qrCode, setQrCode] = useState('');
    const [totpManualSecret, setTotpManualSecret] = useState('');
    const [copiedTotpSecret, setCopiedTotpSecret] = useState(false);
    const [email2faMasked, setEmail2faMasked] = useState('');
    const [email2faCooldown, setEmail2faCooldown] = useState(0);
    const [isSendingEmail2fa, setIsSendingEmail2fa] = useState(false);
    const [otpCode, setOtpCode] = useState('');
    const [show2FADisable, setShow2FADisable] = useState(false);
    const [disable2faCode, setDisable2faCode] = useState('');
    const [disable2faPassword, setDisable2faPassword] = useState('');
    const [isDisabling2fa, setIsDisabling2fa] = useState(false);
    const [isVerifying2fa, setIsVerifying2fa] = useState(false);

    useEffect(() => {
        if (email2faCooldown <= 0) return;
        const timer = window.setTimeout(() => setEmail2faCooldown((c) => c - 1), 1000);
        return () => window.clearTimeout(timer);
    }, [email2faCooldown]);

    // Avatar upload / replace / delete states
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
    const [isDeletingAvatar, setIsDeletingAvatar] = useState(false);
    const [confirmDeleteAvatar, setConfirmDeleteAvatar] = useState(false);
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [avatarLoadError, setAvatarLoadError] = useState(false);

    // WhatsApp contact edit state
    const [isEditingWhatsapp, setIsEditingWhatsapp] = useState(false);
    const [whatsappInput, setWhatsappInput] = useState('');
    const [isSavingWhatsapp, setIsSavingWhatsapp] = useState(false);

    // Ephemeral unmasked PII reveal state (never persisted to storage)
    const [isSensitiveRevealed, setIsSensitiveRevealed] = useState(false);
    const [isLoadingSensitive, setIsLoadingSensitive] = useState(false);
    const [sensitiveData, setSensitiveData] = useState<{ email: string; whatsapp: string } | null>(null);
    const [guardrailAccounts, setGuardrailAccounts] = useState<any[]>([]);
    const [selectedGuardrailAccountId, setSelectedGuardrailAccountId] = useState<string>('');

    useEffect(() => {
        let active = true;
        api.get('/accounts')
            .then((res) => {
                if (!active) return;
                const list = Array.isArray(res.data) ? res.data : [];
                setGuardrailAccounts(list);
                if (list.length > 0) {
                    const primary = list.find((a: any) => a.isPrimary) || list[0];
                    setSelectedGuardrailAccountId(primary.id);
                }
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, []);

    // Feedback banners
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const notifySuccess = (msg: string) => {
        setErrorMessage(null);
        setSuccessMessage(msg);
        setTimeout(() => {
            setSuccessMessage((prev) => (prev === msg ? null : prev));
        }, 4000);
    };

    const notifyError = (msg: string) => {
        setSuccessMessage(null);
        setErrorMessage(msg);
        setTimeout(() => {
            setErrorMessage((prev) => (prev === msg ? null : prev));
        }, 5000);
    };

    useEffect(() => {
        fetchUser();
    }, []);

    const fetchUser = async () => {
        try {
            const fresh = await refreshProfile();
            if (fresh) {
                setUser(fresh as unknown as UserProfile);
                setWhatsappInput(fresh.whatsapp || '');
                setAvatarLoadError(false);
            }
        } catch (err) {
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    };

    const currentAvatarUrl =
        !avatarLoadError && (user?.avatarUrl ?? authUser?.avatarUrl)
            ? (user?.avatarUrl ?? authUser?.avatarUrl)
            : null;

    const initials = (() => {
        const source = user?.name?.trim() || user?.username?.trim() || authUser?.username?.trim() || 'TR';
        const parts = source.split(/\s+/).filter(Boolean);
        if (parts.length >= 2) {
            return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
        }
        return source.substring(0, 2).toUpperCase();
    })();

    const processAvatarFile = async (file: File) => {
        if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
            notifyError(
                isEn
                    ? 'Invalid format. Upload a JPG, PNG, WEBP, or GIF image.'
                    : 'Formato inválido. Envie uma imagem JPG, PNG, WEBP ou GIF.'
            );
            return;
        }

        if (file.size > MAX_AVATAR_SIZE_BYTES) {
            notifyError(
                isEn
                    ? 'Selected image exceeds the 5MB maximum size.'
                    : 'A imagem selecionada excede o tamanho máximo de 5MB.'
            );
            return;
        }

        const hadPreviousAvatar = Boolean(currentAvatarUrl);
        setIsUploadingAvatar(true);
        setConfirmDeleteAvatar(false);

        try {
            const formData = new FormData();
            formData.append('file', file);

            const res = await api.post('/auth/profile/avatar', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });

            const newAvatarUrl: string = res.data?.avatarUrl;
            setAvatarLoadError(false);
            setUser((prev) => (prev ? { ...prev, avatarUrl: newAvatarUrl } : prev));
            updateUser({ avatarUrl: newAvatarUrl });

            notifySuccess(
                hadPreviousAvatar
                    ? isEn
                        ? 'Profile photo replaced successfully!'
                        : 'Foto de perfil substituída com sucesso!'
                    : isEn
                      ? 'Profile photo uploaded successfully!'
                      : 'Foto de perfil enviada com sucesso!'
            );
        } catch (err: any) {
            console.error('Error uploading avatar:', err);
            notifyError(err.response?.data?.message || (isEn ? 'Error uploading profile photo.' : 'Erro ao enviar foto de perfil.'));
        } finally {
            setIsUploadingAvatar(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        processAvatarFile(file);
    };

    const handleDropAvatar = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOver(false);
        if (isUploadingAvatar || isDeletingAvatar) return;

        const file = e.dataTransfer.files?.[0];
        if (file) {
            processAvatarFile(file);
        }
    };

    const handleDeleteAvatar = async () => {
        if (!currentAvatarUrl) return;
        setIsDeletingAvatar(true);
        try {
            await api.delete('/auth/profile/avatar');
            setAvatarLoadError(false);
            setConfirmDeleteAvatar(false);
            setUser((prev) => (prev ? { ...prev, avatarUrl: null } : prev));
            updateUser({ avatarUrl: null });
            notifySuccess(isEn ? 'Profile photo removed successfully!' : 'Foto de perfil removida com sucesso!');
        } catch (err: any) {
            console.error('Error deleting avatar:', err);
            notifyError(err.response?.data?.message || (isEn ? 'Error removing profile photo.' : 'Erro ao remover foto de perfil.'));
        } finally {
            setIsDeletingAvatar(false);
        }
    };

    const fetchSensitiveProfile = async (): Promise<{ email: string; whatsapp: string } | null> => {
        setIsLoadingSensitive(true);
        try {
            const res = await api.get('/auth/profile/sensitive');
            const next = {
                email: String(res.data?.email || ''),
                whatsapp: String(res.data?.whatsapp || ''),
            };
            setSensitiveData(next);
            return next;
        } catch (err: any) {
            notifyError(
                err?.response?.data?.message ||
                    (isEn
                        ? 'Could not load complete personal details right now.'
                        : 'Não foi possível revelar os dados completos agora.')
            );
            return null;
        } finally {
            setIsLoadingSensitive(false);
        }
    };

    const handleToggleSensitiveReveal = async () => {
        if (isSensitiveRevealed) {
            setIsSensitiveRevealed(false);
            setSensitiveData(null);
            return;
        }
        const loaded = await fetchSensitiveProfile();
        if (loaded) {
            setIsSensitiveRevealed(true);
        }
    };

    const handleSaveWhatsapp = async () => {
        setIsSavingWhatsapp(true);
        try {
            const res = await updateUserContactOfflineAware({ whatsapp: whatsappInput.trim() });
            const nextWhatsapp = res?.data?.whatsapp ?? whatsappInput.trim();
            setUser((prev) => (prev ? { ...prev, whatsapp: nextWhatsapp } : prev));
            if (res?.data?.whatsapp) {
                updateUser({ whatsapp: res.data.whatsapp });
            }
            setSensitiveData(null);
            setIsSensitiveRevealed(false);
            setIsEditingWhatsapp(false);
            notifySuccess(isEn ? 'Mobile contact updated successfully!' : 'Contacto móvel atualizado com sucesso!');
        } catch (err: any) {
            console.error('Error updating mobile contact:', err);
            notifyError(err.response?.data?.message || (isEn ? 'Error updating contact.' : 'Erro ao atualizar contacto.'));
        } finally {
            setIsSavingWhatsapp(false);
        }
    };

    const handleStartTotpSetup = async () => {
        setShow2FADisable(false);
        setShow2FAMethodPicker(false);
        setOtpCode('');
        try {
            const res = await api.post('/auth/2fa/setup');
            setQrCode(res.data?.qrCodeDataUrl || '');
            setTotpManualSecret(res.data?.secret || '');
            setSetup2faMethod('TOTP');
            setShow2FASetup(true);
        } catch (err) {
            console.error('Error starting 2FA setup:', err);
            notifyError(
                getApiMessage(
                    err,
                    isEn ? 'Error starting Google Authenticator setup.' : 'Erro ao iniciar configuração do Google Authenticator.',
                    locale,
                ),
            );
        }
    };

    const handleSendEmail2faCode = async (purpose: 'ENABLE' | 'DISABLE') => {
        setIsSendingEmail2fa(true);
        try {
            const res = await api.post('/auth/2fa/email/send-code', { purpose });
            setEmail2faMasked(res.data?.maskedEmail || user?.email || '');
            setEmail2faCooldown(45);
            if (purpose === 'ENABLE') {
                setShow2FADisable(false);
                setShow2FAMethodPicker(false);
                setOtpCode('');
                setSetup2faMethod('EMAIL');
                setShow2FASetup(true);
            }
            notifySuccess(
                isEn
                    ? `Verification code sent to ${res.data?.maskedEmail || 'your email'}.`
                    : `Código de verificação enviado para ${res.data?.maskedEmail || 'o seu e-mail'}.`,
            );
        } catch (err) {
            notifyError(
                getApiMessage(
                    err,
                    isEn ? 'Error sending email verification code.' : 'Erro ao enviar código por e-mail.',
                    locale,
                ),
            );
        } finally {
            setIsSendingEmail2fa(false);
        }
    };

    const handleToggle2FA = async () => {
        if (!user) return;

        if (!user.twoFactorEnabled) {
            setShow2FADisable(false);
            setShow2FASetup(false);
            setShow2FAMethodPicker((prev) => !prev);
        } else {
            setShow2FASetup(false);
            setShow2FAMethodPicker(false);
            setShow2FADisable((prev) => !prev);
        }
    };

    const handleConfirmDisable2FA = async () => {
        if (!user) return;
        const cleanCode = disable2faCode.trim();
        const needsPassword = user.hasPassword !== false && authUser?.hasPassword !== false;
        if (!cleanCode || (needsPassword && !disable2faPassword)) {
            notifyError(
                isEn
                    ? needsPassword
                        ? 'Enter your 6-digit 2FA code AND current password to disable 2FA.'
                        : 'Enter your 6-digit 2FA code to disable 2FA.'
                    : needsPassword
                      ? 'Informe o código 2FA de 6 dígitos E a sua senha atual para desativar.'
                      : 'Informe o código 2FA de 6 dígitos para desativar.',
            );
            return;
        }
        setIsDisabling2fa(true);
        try {
            await api.put('/auth/2fa', {
                enabled: false,
                code: cleanCode,
                password: disable2faPassword || undefined,
            });
            setUser({ ...user, twoFactorEnabled: false, twoFactorMethod: 'NONE' });
            updateUser({ twoFactorEnabled: false, twoFactorMethod: 'NONE' } as any);
            await refreshProfile();
            setShow2FADisable(false);
            setDisable2faCode('');
            setDisable2faPassword('');
            notifySuccess(isEn ? 'Two-factor authentication disabled.' : 'Autenticação de dois fatores desativada.');
        } catch (err: any) {
            console.error('Error disabling 2FA:', err);
            notifyError(
                getApiMessage(
                    err,
                    isEn ? 'Invalid code or password.' : 'Código ou senha inválidos para desativar 2FA.',
                    locale,
                ),
            );
        } finally {
            setIsDisabling2fa(false);
        }
    };

    const handleVerifySetup = async () => {
        if (isVerifying2fa) return;
        const cleanCode = otpCode.trim();
        if (cleanCode.length !== 6) return;
        setIsVerifying2fa(true);
        try {
            const res =
                setup2faMethod === 'EMAIL'
                    ? await api.post('/auth/2fa/email/verify-setup', { code: cleanCode })
                    : await api.post('/auth/2fa/verify-setup', { token: cleanCode });
            if (res.data?.token) {
                login(res.data.token);
            }
            setUser((prev) =>
                prev ? { ...prev, twoFactorEnabled: true, twoFactorMethod: setup2faMethod } : null,
            );
            updateUser({ twoFactorEnabled: true, twoFactorMethod: setup2faMethod } as any);
            await refreshProfile();
            setShow2FASetup(false);
            setShow2FAMethodPicker(false);
            setOtpCode('');
            notifySuccess(
                setup2faMethod === 'EMAIL'
                    ? isEn
                        ? 'Email OTP 2FA enabled successfully!'
                        : '2FA por E-mail (OTP) ativado com sucesso!'
                    : isEn
                      ? 'Google Authenticator (TOTP) 2FA enabled successfully!'
                      : '2FA via Google Authenticator (TOTP) ativado com sucesso!',
            );
        } catch (err) {
            console.error('Error verifying 2FA setup:', err);
            notifyError(
                getApiMessage(
                    err,
                    isEn ? 'Invalid verification code. Please try again.' : 'Código inválido. Tente novamente.',
                    locale,
                ),
            );
        } finally {
            setIsVerifying2fa(false);
        }
    };

    if (isLoading) {
        return <ConfigurationSkeleton />;
    }

    const isBusyAvatar = isUploadingAvatar || isDeletingAvatar;

    return (
        <div className="w-full space-y-3 pb-10">
            {/* Feedback Alerts */}
            {successMessage && (
                <div className="px-4 py-3 rounded-xl bg-accent/10 border border-accent/25 text-accent-fg text-xs sm:text-sm flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{successMessage}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setSuccessMessage(null)}
                        className="text-accent-fg/80 hover:text-accent-fg"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {errorMessage && (
                <div className="px-4 py-3 rounded-xl bg-danger/10 border border-danger/25 text-danger-fg text-xs sm:text-sm flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{errorMessage}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setErrorMessage(null)}
                        className="text-danger-fg/80 hover:text-danger-fg"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                {/* User Info & Risk Management */}
                <Card className="lg:col-span-7 space-y-5">
                    <div className="flex items-center justify-between pb-3 border-b border-line-subtle">
                        <h2 className="text-xs font-bold text-fg uppercase tracking-wider flex items-center gap-2">
                            <User className="w-4 h-4 text-accent-fg" />
                            <span>{isEn ? 'User Information' : 'Informações do Usuário'}</span>
                        </h2>
                        <span className="px-2 py-0.5 bg-accent/10 text-accent-fg text-[10px] font-bold uppercase rounded border border-accent/25">
                            {user?.role || 'Trader'}
                        </span>
                    </div>

                    <div className="space-y-4">
                        {/* Foto de Perfil: Upload, Substituir e Apagar */}
                        <div
                            onDragOver={(e) => {
                                e.preventDefault();
                                if (!isBusyAvatar) setIsDraggingOver(true);
                            }}
                            onDragLeave={() => setIsDraggingOver(false)}
                            onDrop={handleDropAvatar}
                            className={`p-3.5 sm:p-4 rounded-xl border transition-colors ${
                                isDraggingOver
                                    ? 'bg-accent/10 border-accent/50'
                                    : 'bg-canvas-subtle border-line-subtle'
                            }`}
                        >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                                <div className="flex items-center gap-3.5 min-w-0">
                                    <button
                                        type="button"
                                        disabled={isBusyAvatar}
                                        onClick={() => fileInputRef.current?.click()}
                                        title={
                                            currentAvatarUrl
                                                ? (isEn ? 'Click to replace profile photo' : 'Clique para substituir a foto de perfil')
                                                : (isEn ? 'Click to upload profile photo' : 'Clique para enviar uma foto de perfil')
                                        }
                                        className="relative w-16 h-16 rounded-full bg-surface-2 border-2 border-line-strong ring-2 ring-accent/30 text-accent-fg font-bold text-lg flex items-center justify-center shrink-0 overflow-hidden group cursor-pointer focus:outline-none disabled:cursor-not-allowed"
                                    >
                                        {currentAvatarUrl ? (
                                            <img
                                                src={currentAvatarUrl}
                                                alt={user?.name || (isEn ? 'Profile photo' : 'Foto de perfil')}
                                                onError={() => setAvatarLoadError(true)}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <span className="tracking-tight select-none">{initials}</span>
                                        )}

                                        {isBusyAvatar ? (
                                            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                                                <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                                            </div>
                                        ) : (
                                            <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                <Camera className="w-4 h-4 text-white" />
                                            </div>
                                        )}
                                    </button>

                                    <div className="min-w-0 space-y-0.5">
                                        <p className="text-xs sm:text-sm font-bold text-fg">
                                            {isEn ? 'Profile Photo' : 'Foto de Perfil'}
                                        </p>
                                        <p className="text-[11px] text-fg-muted leading-relaxed">
                                            {isDraggingOver
                                                ? (isEn ? 'Drop the image here to update your profile.' : 'Solte a imagem aqui para atualizar seu perfil.')
                                                : currentAvatarUrl
                                                  ? (isEn ? 'Replace with another image or remove current photo.' : 'Substitua por outra imagem ou apague a foto atual.')
                                                  : (isEn ? 'Upload an image or drag and drop here.' : 'Faça upload de uma imagem ou arraste e solte aqui.')}
                                        </p>
                                        <p className="text-[10px] text-fg-subtle">
                                            {isEn ? 'JPG, PNG, WEBP or GIF • Max 5MB' : 'JPG, PNG, WEBP ou GIF • Máx. 5MB'}
                                        </p>
                                    </div>
                                </div>

                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp,image/gif"
                                    onChange={handleFileSelect}
                                    className="hidden"
                                />

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    {!currentAvatarUrl ? (
                                        <button
                                            type="button"
                                            disabled={isBusyAvatar}
                                            onClick={() => fileInputRef.current?.click()}
                                            className="inline-flex items-center justify-center gap-1.5 h-8 px-3.5 rounded-lg bg-accent hover:opacity-95 disabled:opacity-50 text-accent-on text-xs font-semibold transition-opacity cursor-pointer"
                                        >
                                            <Upload className="w-3.5 h-3.5" />
                                            <span>{isUploadingAvatar ? (isEn ? 'Uploading...' : 'Enviando...') : (isEn ? 'Upload Photo' : 'Fazer Upload')}</span>
                                        </button>
                                    ) : confirmDeleteAvatar ? (
                                        <>
                                            <button
                                                type="button"
                                                disabled={isBusyAvatar}
                                                onClick={handleDeleteAvatar}
                                                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-danger/15 hover:bg-danger/25 border border-danger/35 text-danger-fg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                                <span>{isDeletingAvatar ? (isEn ? 'Deleting...' : 'Apagando...') : (isEn ? 'Confirm Removal' : 'Confirmar Exclusão')}</span>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={isBusyAvatar}
                                                onClick={() => setConfirmDeleteAvatar(false)}
                                                className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-surface-2 hover:bg-surface-3 border border-line text-fg-muted hover:text-fg text-xs font-semibold transition-colors cursor-pointer"
                                            >
                                                {isEn ? 'Cancel' : 'Cancelar'}
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <button
                                                type="button"
                                                disabled={isBusyAvatar}
                                                onClick={() => fileInputRef.current?.click()}
                                                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-surface-2 hover:bg-surface-3 disabled:opacity-50 border border-line text-fg text-xs font-semibold transition-colors cursor-pointer"
                                            >
                                                <RefreshCw
                                                    className={`w-3.5 h-3.5 ${isUploadingAvatar ? 'animate-spin' : ''}`}
                                                />
                                                <span>{isUploadingAvatar ? (isEn ? 'Replacing...' : 'Substituindo...') : (isEn ? 'Replace' : 'Substituir')}</span>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={isBusyAvatar}
                                                onClick={() => setConfirmDeleteAvatar(true)}
                                                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-danger/10 hover:bg-danger/20 disabled:opacity-50 border border-danger/25 text-danger-fg text-xs font-semibold transition-colors cursor-pointer"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                                <span>{isEn ? 'Remove' : 'Apagar'}</span>
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] uppercase font-bold text-fg-subtle">
                                {isEn ? 'Personal Contact Details' : 'Dados Pessoais'}
                            </span>
                            <button
                                type="button"
                                disabled={isLoadingSensitive}
                                onClick={() => void handleToggleSensitiveReveal()}
                                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent-fg hover:underline disabled:opacity-50 cursor-pointer"
                            >
                                {isSensitiveRevealed ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                )}
                                <span>
                                    {isLoadingSensitive
                                        ? isEn
                                            ? 'Loading...'
                                            : 'Carregando...'
                                        : isSensitiveRevealed
                                          ? isEn
                                              ? 'Hide sensitive data'
                                              : 'Ocultar dados'
                                          : isEn
                                            ? 'Show full details'
                                            : 'Mostrar dados completos'}
                                </span>
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                                <label className="text-[10px] uppercase font-bold text-fg-subtle mb-1 block">
                                    {isEn ? 'Full Name' : 'Nome Completo'}
                                </label>
                                <input
                                    disabled
                                    value={user?.name || ''}
                                    className="w-full h-9 bg-canvas-subtle border border-line rounded-lg px-3 text-xs sm:text-sm text-fg-muted focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="text-[10px] uppercase font-bold text-fg-subtle mb-1 block">
                                    Email
                                </label>
                                <input
                                    disabled
                                    value={
                                        isSensitiveRevealed && sensitiveData
                                            ? sensitiveData.email
                                            : user?.email || ''
                                    }
                                    className="w-full h-9 bg-canvas-subtle border border-line rounded-lg px-3 text-xs sm:text-sm text-fg-muted focus:outline-none"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="text-[10px] uppercase font-bold text-fg-subtle mb-1 block">
                                {isEn ? 'Mobile Contact' : 'Contacto Móvel'}
                            </label>
                            <div className="flex gap-2">
                                <input
                                    disabled={!isEditingWhatsapp}
                                    value={
                                        isEditingWhatsapp
                                            ? whatsappInput
                                            : isSensitiveRevealed && sensitiveData
                                              ? sensitiveData.whatsapp
                                              : user?.whatsapp || ''
                                    }
                                    onChange={(e) => setWhatsappInput(e.target.value)}
                                    className={`flex-1 h-9 bg-canvas-subtle border rounded-lg px-3 text-xs sm:text-sm focus:outline-none ${
                                        isEditingWhatsapp
                                            ? 'border-accent/60 text-fg'
                                            : 'border-line text-fg-muted'
                                    }`}
                                    placeholder={isEn ? 'Not provided' : 'Não informado'}
                                />
                                {isEditingWhatsapp ? (
                                    <>
                                        <button
                                            type="button"
                                            disabled={isSavingWhatsapp}
                                            onClick={handleSaveWhatsapp}
                                            className="h-9 px-3.5 bg-accent hover:opacity-95 disabled:opacity-50 text-accent-on text-xs font-semibold rounded-lg transition-opacity"
                                        >
                                            {isSavingWhatsapp ? (isEn ? 'Saving...' : 'Salvando...') : (isEn ? 'Save' : 'Salvar')}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={isSavingWhatsapp}
                                            onClick={() => {
                                                setIsEditingWhatsapp(false);
                                                setWhatsappInput('');
                                            }}
                                            className="h-9 px-3 bg-surface-2 hover:bg-surface-3 border border-line text-fg-muted hover:text-fg text-xs font-semibold rounded-lg transition-colors"
                                        >
                                            {isEn ? 'Cancel' : 'Cancelar'}
                                        </button>
                                    </>
                                ) : (
                                    <button
                                        type="button"
                                        disabled={isLoadingSensitive}
                                        onClick={async () => {
                                            const revealed = sensitiveData ?? (await fetchSensitiveProfile());
                                            if (!revealed) return;
                                            setWhatsappInput(revealed.whatsapp || '');
                                            setIsEditingWhatsapp(true);
                                        }}
                                        className="h-9 px-3.5 bg-surface-2 hover:bg-surface-3 border border-line text-fg text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
                                    >
                                        {isEn ? 'Edit' : 'Editar'}
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Language & Regional Preferences */}
                        <div className="pt-4 border-t border-line-subtle flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                            <div>
                                <label className="text-[10px] uppercase font-bold text-fg-subtle block">
                                    {isEn ? 'Platform Language' : 'Idioma da Plataforma'}
                                </label>
                                <p className="text-[11px] text-fg-muted mt-0.5">
                                    {isEn ? (
                                        <>Switch manually between Portuguese (<code>/</code>) and English (<code>/en</code>).</>
                                    ) : (
                                        <>Alterne manualmente entre Português (<code>/</code>) e Inglês (<code>/en</code>).</>
                                    )}
                                </p>
                            </div>
                            <LanguageSwitcher variant="pill" />
                        </div>

                        {/* Email Deliverability Preferences */}
                        <div className="pt-4 border-t border-line-subtle space-y-2.5">
                            <label className="text-[10px] uppercase font-bold text-fg-subtle block">
                                {isEn ? 'Email Preferences' : 'Preferências de E-mail'}
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {(
                                    [
                                        {
                                            key: 'marketingEmails' as const,
                                            title: isEn
                                                ? 'Retention & Behavioral Emails'
                                                : 'Retenção & Dicas Comportamentais',
                                            desc: isEn
                                                ? 'Re-engagement reminders and announcements.'
                                                : 'Lembretes de retorno e novidades do produto.',
                                            checked:
                                                user?.notificationPreferences?.marketingEmails !== false &&
                                                user?.notificationPreferences?.allNonEssentialEmails !== false,
                                        },
                                        {
                                            key: 'digestEmails' as const,
                                            title: isEn
                                                ? 'Weekly & Monthly Digests'
                                                : 'Resumos Semanais & Mensais',
                                            desc: isEn
                                                ? 'Performance summaries and import recaps.'
                                                : 'Balanços de performance e importações.',
                                            checked:
                                                user?.notificationPreferences?.digestEmails !== false &&
                                                user?.notificationPreferences?.weeklySummaryEmails !== false &&
                                                user?.notificationPreferences?.allNonEssentialEmails !== false,
                                        },
                                    ]
                                ).map((item) => (
                                    <label
                                        key={item.key}
                                        className="flex items-start justify-between gap-3 rounded-lg border border-line bg-canvas-subtle px-3 py-2.5 cursor-pointer hover:bg-surface-2 transition-colors"
                                    >
                                        <div className="min-w-0">
                                            <div className="text-xs font-semibold text-fg">
                                                {item.title}
                                            </div>
                                            <p className="text-[11px] text-fg-muted mt-0.5 leading-snug">
                                                {item.desc}
                                            </p>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={item.checked}
                                            onChange={async (e) => {
                                                const nextVal = e.target.checked;
                                                const nextPrefs = {
                                                    ...(user?.notificationPreferences || {}),
                                                    [item.key]: nextVal,
                                                    ...(item.key === 'digestEmails'
                                                        ? { weeklySummaryEmails: nextVal }
                                                        : {}),
                                                    ...(nextVal ? { allNonEssentialEmails: true } : {}),
                                                };
                                                setUser((prev) =>
                                                    prev
                                                        ? { ...prev, notificationPreferences: nextPrefs }
                                                        : prev
                                                );
                                                updateUser({ notificationPreferences: nextPrefs });
                                                try {
                                                    await updateUserPreferencesOfflineAware({
                                                        notificationPreferences: {
                                                            [item.key]: nextVal,
                                                        },
                                                    });
                                                    notifySuccess(
                                                        isEn
                                                            ? 'Email preferences updated!'
                                                            : 'Preferências de e-mail atualizadas!'
                                                    );
                                                } catch {
                                                    notifyError(
                                                        isEn
                                                            ? 'Error saving email preferences.'
                                                            : 'Erro ao salvar preferências de e-mail.'
                                                    );
                                                }
                                            }}
                                            className="mt-0.5 h-4 w-4 accent-emerald-500 rounded cursor-pointer shrink-0"
                                        />
                                    </label>
                                ))}
                            </div>
                        </div>

                        {/* Risk Management */}
                        <div className="pt-4 border-t border-line-subtle space-y-2.5">
                            <label className="text-[10px] uppercase font-bold text-fg-subtle block">
                                {isEn ? 'Risk Management' : 'Gerenciamento de Risco'}
                            </label>
                            <div className="flex flex-col sm:flex-row gap-2.5 sm:items-end">
                                <div className="flex-1">
                                    <p className="text-xs text-fg-muted mb-1.5">
                                        {isEn ? 'Daily Loss Limit (MT5)' : 'Limite de Perda Diária (MT)'}
                                    </p>
                                    <input
                                        type="number"
                                        placeholder="0.00"
                                        value={user?.dailyLossLimit ?? ''}
                                        onChange={(e) =>
                                            setUser((prev) =>
                                                prev
                                                    ? {
                                                          ...prev,
                                                          dailyLossLimit:
                                                              e.target.value === ''
                                                                  ? undefined
                                                                  : parseFloat(e.target.value),
                                                      }
                                                    : null
                                            )
                                        }
                                        className="w-full h-9 bg-canvas-subtle border border-line rounded-lg px-3 text-xs sm:text-sm font-mono tabular-nums text-fg focus:border-accent/60 outline-none"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={async () => {
                                        try {
                                            await updateUserProfileOfflineAware({
                                                dailyLossLimit: user?.dailyLossLimit ?? null,
                                            });
                                            notifySuccess(isEn ? 'Risk guardrails updated!' : 'Configurações de risco atualizadas!');
                                        } catch {
                                            notifyError(isEn ? 'Error saving risk settings.' : 'Erro ao salvar configurações de risco.');
                                        }
                                    }}
                                    className="h-9 px-4 bg-accent hover:opacity-95 text-accent-on text-xs font-semibold rounded-lg transition-opacity shrink-0"
                                >
                                    {isEn ? 'Save Limit' : 'Gravar Limite'}
                                </button>
                            </div>
                            <p className="text-[11px] text-fg-subtle">
                                {isEn
                                    ? 'You will receive an E-mail & In-App security alert as soon as your daily drawdown hits this threshold.'
                                    : 'Você receberá um alerta por E-mail e na Central de Notificações assim que sua perda diária atingir este valor.'}
                            </p>
                        </div>
                    </div>
                </Card>

                {/* Right Column: Security & AI Memory */}
                <div className="lg:col-span-5 space-y-3">
                    {/* Security Card */}
                    <Card className="space-y-4">
                        <div className="flex items-center gap-2 pb-3 border-b border-line-subtle">
                            <Shield className="w-4 h-4 text-accent-fg" />
                            <h2 className="text-xs font-bold text-fg uppercase tracking-wider">
                                {isEn ? 'Security' : 'Segurança'}
                            </h2>
                        </div>

                        <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-canvas-subtle border border-line-subtle">
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-xs sm:text-sm font-bold text-fg">
                                        {isEn ? '2FA Authentication' : 'Autenticação 2FA'}
                                    </p>
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                            user?.twoFactorEnabled
                                                ? 'bg-accent/10 text-accent-fg border-accent/25'
                                                : 'bg-surface text-fg-subtle border-line'
                                        }`}
                                    >
                                        {user?.twoFactorEnabled
                                            ? (authUser?.twoFactorMethod || user?.twoFactorMethod) === 'TOTP'
                                                ? 'Google Auth (TOTP)'
                                                : isEn
                                                  ? 'Email OTP'
                                                  : 'OTP por E-mail'
                                            : isEn
                                              ? 'Disabled'
                                              : 'Desativado'}
                                    </span>
                                </div>
                                <p className="text-[11px] text-fg-muted mt-0.5">
                                    {isEn
                                        ? 'Choose between Google Authenticator (TOTP) or Email OTP.'
                                        : 'Escolha entre Google Authenticator (TOTP) ou OTP por E-mail.'}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleToggle2FA}
                                aria-label={isEn ? 'Toggle 2FA' : 'Alternar 2FA'}
                                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none ${
                                    user?.twoFactorEnabled ? 'bg-accent' : 'bg-surface-3'
                                }`}
                            >
                                <span
                                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                        user?.twoFactorEnabled ? 'translate-x-6' : 'translate-x-1'
                                    }`}
                                />
                            </button>
                        </div>

                        <div
                            className={`p-3 rounded-lg text-xs leading-relaxed border ${
                                user?.twoFactorEnabled
                                    ? 'bg-accent/10 text-accent-fg border-accent/25'
                                    : 'bg-canvas-subtle text-fg-muted border-line-subtle'
                            }`}
                        >
                            {user?.twoFactorEnabled
                                ? (authUser?.twoFactorMethod || user?.twoFactorMethod) === 'TOTP'
                                    ? isEn
                                        ? 'Protected with Google Authenticator (TOTP). Emergency email OTP remains available if you lose access.'
                                        : 'Protegida com Google Authenticator (TOTP). O código de emergência por e-mail continua disponível caso perca acesso.'
                                    : isEn
                                      ? 'Protected with 6-digit OTP codes sent to your email on each login.'
                                      : 'Protegida com códigos OTP de 6 dígitos enviados para o seu e-mail a cada login.'
                                : isEn
                                  ? 'Enable two-factor authentication (Google Authenticator or Email OTP) to strengthen account security.'
                                  : 'Ative o 2FA (Google Authenticator ou OTP por E-mail) para reforçar a segurança da sua conta.'}
                        </div>

                        {user?.twoFactorEnabled && !show2FASetup && !show2FADisable && (
                            <button
                                type="button"
                                onClick={() => setShow2FAMethodPicker((prev) => !prev)}
                                className="w-full h-8 rounded-lg border border-line bg-canvas-subtle text-[11px] font-semibold text-fg-muted hover:text-fg hover:border-accent/40 transition-colors"
                            >
                                {isEn ? 'Switch 2FA Method (Google Auth / Email OTP)' : 'Trocar modelo de 2FA (Google Auth / OTP E-mail)'}
                            </button>
                        )}

                        {show2FAMethodPicker && !show2FASetup && (
                            <div className="p-3.5 bg-canvas-subtle rounded-xl border border-line space-y-2.5">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-fg">
                                    {isEn ? 'Choose 2FA Method' : 'Escolha o modelo de 2FA'}
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => void handleStartTotpSetup()}
                                        className="flex items-start gap-2.5 p-3 rounded-xl border border-line bg-surface hover:border-accent/50 text-left transition-colors"
                                    >
                                        <Smartphone className="w-4 h-4 text-accent-fg shrink-0 mt-0.5" />
                                        <div>
                                            <p className="text-xs font-bold text-fg">Google Authenticator</p>
                                            <p className="text-[10px] text-fg-muted mt-0.5">
                                                {isEn ? 'App TOTP (offline, fastest)' : 'App TOTP (offline e mais rápido)'}
                                            </p>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isSendingEmail2fa}
                                        onClick={() => void handleSendEmail2faCode('ENABLE')}
                                        className="flex items-start gap-2.5 p-3 rounded-xl border border-line bg-surface hover:border-accent/50 text-left transition-colors disabled:opacity-50"
                                    >
                                        <Mail className="w-4 h-4 text-accent-fg shrink-0 mt-0.5" />
                                        <div>
                                            <p className="text-xs font-bold text-fg">
                                                {isEn ? 'Email OTP' : 'OTP por E-mail'}
                                            </p>
                                            <p className="text-[10px] text-fg-muted mt-0.5">
                                                {isSendingEmail2fa
                                                    ? isEn
                                                        ? 'Sending code...'
                                                        : 'A enviar código...'
                                                    : isEn
                                                      ? '6-digit code via email'
                                                      : 'Código de 6 dígitos no e-mail'}
                                            </p>
                                        </div>
                                    </button>
                                </div>
                            </div>
                        )}

                        {show2FASetup && (
                            <div className="p-3.5 bg-canvas-subtle rounded-xl border border-line space-y-3">
                                <p className="text-xs font-bold text-fg uppercase">
                                    {setup2faMethod === 'EMAIL'
                                        ? isEn
                                            ? 'Set Up Email OTP 2FA'
                                            : 'Configurar 2FA por E-mail (OTP)'
                                        : isEn
                                          ? 'Set Up Google Authenticator (TOTP)'
                                          : 'Configurar Google Authenticator (TOTP)'}
                                </p>

                                {setup2faMethod === 'TOTP' ? (
                                    <>
                                        <p className="text-[11px] text-fg-muted">
                                            {isEn
                                                ? 'Scan the QR code below using Google Authenticator or a compatible app.'
                                                : 'Escaneie o QR Code abaixo no Google Authenticator ou app compatível.'}
                                        </p>
                                        <div className="flex justify-center p-2 bg-white rounded-lg w-fit mx-auto">
                                            <img src={qrCode} alt="2FA QR Code" className="w-28 h-28" />
                                        </div>
                                        {totpManualSecret && (
                                            <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5">
                                                <code className="truncate font-mono text-[10px] text-fg-muted">
                                                    {totpManualSecret}
                                                </code>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        void navigator.clipboard?.writeText(totpManualSecret);
                                                        setCopiedTotpSecret(true);
                                                        window.setTimeout(() => setCopiedTotpSecret(false), 2000);
                                                    }}
                                                    className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-accent-fg hover:underline"
                                                >
                                                    {copiedTotpSecret ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                                    {copiedTotpSecret ? (isEn ? 'Copied' : 'Copiado') : isEn ? 'Copy' : 'Copiar'}
                                                </button>
                                            </div>
                                        )}
                                    </>
                                ) : (
                                    <p className="text-[11px] text-fg-muted">
                                        {isEn
                                            ? `Enter the 6-digit code sent to ${email2faMasked || 'your email'}.`
                                            : `Insira o código de 6 dígitos enviado para ${email2faMasked || 'o seu e-mail'}.`}
                                    </p>
                                )}

                                <div className="space-y-2">
                                    <label className="text-[10px] uppercase font-bold text-fg-subtle block">
                                        {isEn ? 'Verification Code' : 'Código de Verificação'}
                                    </label>
                                    <div className="flex gap-2">
                                        <input
                                            value={otpCode}
                                            inputMode="numeric"
                                            maxLength={6}
                                            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                            placeholder="000000"
                                            className="flex-1 h-9 bg-surface border border-line rounded-lg px-3 text-xs font-mono text-fg focus:outline-none focus:border-accent/60"
                                        />
                                        <button
                                            type="button"
                                            onClick={handleVerifySetup}
                                            disabled={isVerifying2fa || otpCode.trim().length !== 6}
                                            className="h-9 px-3.5 bg-accent hover:opacity-95 disabled:opacity-50 text-accent-on text-xs font-semibold rounded-lg transition-opacity cursor-pointer"
                                        >
                                            {isVerifying2fa
                                                ? isEn
                                                    ? 'Verifying...'
                                                    : 'Verificando...'
                                                : isEn
                                                  ? 'Verify'
                                                  : 'Verificar'}
                                        </button>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 pt-1">
                                        {setup2faMethod === 'EMAIL' ? (
                                            <button
                                                type="button"
                                                disabled={isSendingEmail2fa || email2faCooldown > 0}
                                                onClick={() => void handleSendEmail2faCode('ENABLE')}
                                                className="text-[11px] font-semibold text-accent-fg hover:underline disabled:opacity-50"
                                            >
                                                {email2faCooldown > 0
                                                    ? `${email2faCooldown}s`
                                                    : isEn
                                                      ? 'Resend email code'
                                                      : 'Reenviar código'}
                                            </button>
                                        ) : (
                                            <span />
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShow2FASetup(false);
                                                setOtpCode('');
                                            }}
                                            className="py-1 text-[11px] text-fg-subtle hover:text-fg"
                                        >
                                            {isEn ? 'Cancel' : 'Cancelar'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {show2FADisable && user?.twoFactorEnabled && (
                            <div className="p-3.5 bg-canvas-subtle rounded-xl border border-danger/30 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-xs font-bold text-fg uppercase">
                                        {isEn ? 'Confirm 2FA Deactivation' : 'Confirmar Desativação do 2FA'}
                                    </p>
                                    <button
                                        type="button"
                                        disabled={isSendingEmail2fa || email2faCooldown > 0}
                                        onClick={() => void handleSendEmail2faCode('DISABLE')}
                                        className="text-[11px] font-semibold text-accent-fg hover:underline disabled:opacity-50"
                                    >
                                        {email2faCooldown > 0
                                            ? `${isEn ? 'Resend in' : 'Reenviar em'} ${email2faCooldown}s`
                                            : isEn
                                              ? 'Send OTP to email'
                                              : 'Enviar OTP por e-mail'}
                                    </button>
                                </div>
                                <p className="text-[11px] text-fg-muted">
                                    {isEn
                                        ? 'Enter your 6-digit code (Google Authenticator or email OTP) and current password.'
                                        : 'Informe o código de 6 dígitos (Google Authenticator ou OTP por e-mail) e a sua senha atual.'}
                                </p>
                                <div className="space-y-2">
                                    <input
                                        value={disable2faCode}
                                        inputMode="numeric"
                                        maxLength={6}
                                        onChange={(e) => setDisable2faCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                        placeholder={isEn ? '6-digit code' : 'Código de 6 dígitos'}
                                        className="w-full h-9 bg-surface border border-line rounded-lg px-3 text-xs font-mono text-fg focus:outline-none focus:border-accent/60"
                                    />
                                    {(user.hasPassword !== false && authUser?.hasPassword !== false) && (
                                        <input
                                            type="password"
                                            value={disable2faPassword}
                                            onChange={(e) => setDisable2faPassword(e.target.value)}
                                            placeholder={isEn ? 'Current password' : 'Senha atual'}
                                            className="w-full h-9 bg-surface border border-line rounded-lg px-3 text-xs text-fg focus:outline-none focus:border-accent/60"
                                        />
                                    )}
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            disabled={isDisabling2fa}
                                            onClick={handleConfirmDisable2FA}
                                            className="flex-1 h-9 px-3.5 bg-danger hover:opacity-95 disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-opacity"
                                        >
                                            {isDisabling2fa
                                                ? isEn
                                                    ? 'Disabling...'
                                                    : 'Desativando...'
                                                : isEn
                                                  ? 'Disable 2FA'
                                                  : 'Desativar 2FA'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShow2FADisable(false);
                                                setDisable2faCode('');
                                                setDisable2faPassword('');
                                            }}
                                            className="h-9 px-3 text-[11px] text-fg-subtle hover:text-fg rounded-lg border border-line"
                                        >
                                            {isEn ? 'Cancel' : 'Cancelar'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </Card>

                    <PasskeyManagerCard
                        isEn={isEn}
                        notifySuccess={notifySuccess}
                        notifyError={notifyError}
                    />

                    <AiMemoryCard isEn={isEn} />
                </div>
            </div>

            {guardrailAccounts.length > 0 && (
                <div className="space-y-2.5">
                    {guardrailAccounts.length > 1 && (
                        <div className="flex items-center gap-2 text-xs">
                            <span className="text-fg-muted font-semibold">
                                {isEn ? 'Account for Risk Guardrails:' : 'Conta para Guardrails de Risco:'}
                            </span>
                            <select
                                value={selectedGuardrailAccountId}
                                onChange={(e) => setSelectedGuardrailAccountId(e.target.value)}
                                className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-fg"
                            >
                                {guardrailAccounts.map((a: any) => (
                                    <option key={a.id} value={a.id}>
                                        {a.name} ({a.broker})
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                    <AccountRiskGuardrailsPanel
                        account={
                            guardrailAccounts.find((a: any) => a.id === selectedGuardrailAccountId) ||
                            guardrailAccounts[0]
                        }
                        isEn={isEn}
                        onSaved={() => {
                            api.get('/accounts')
                                .then((res) => {
                                    if (Array.isArray(res.data)) setGuardrailAccounts(res.data);
                                })
                                .catch(() => {});
                        }}
                    />
                </div>
            )}
        </div>
    );
};
