import { useCallback, useEffect, useState } from 'react';
import { Check, KeyRound, Loader2, Plus, Trash2, X } from 'lucide-react';
import { Card } from '../ui/Card';
import {
    PasskeyItem,
    deletePasskey,
    getPasskeyErrorMessage,
    isPasskeySupported,
    listPasskeys,
    registerNewPasskey,
} from '../../lib/passkey';

interface PasskeyManagerCardProps {
    isEn: boolean;
    notifySuccess: (message: string) => void;
    notifyError: (message: string) => void;
}

export const PasskeyManagerCard = ({
    isEn,
    notifySuccess,
    notifyError,
}: PasskeyManagerCardProps) => {
    const supported = isPasskeySupported();
    const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [adding, setAdding] = useState(false);
    const [showAddForm, setShowAddForm] = useState(false);
    const [label, setLabel] = useState('');
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const loadPasskeys = useCallback(async () => {
        setLoading(true);
        try {
            const items = await listPasskeys();
            setPasskeys(items);
        } catch {
            // Silently fail on initial offline/transient load
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadPasskeys();
    }, [loadPasskeys]);

    const handleRegister = async () => {
        if (!supported) {
            notifyError(
                isEn
                    ? 'This browser does not support Passkeys.'
                    : 'Este navegador não suporta Passkeys.',
            );
            return;
        }
        setAdding(true);
        try {
            const created = await registerNewPasskey(label.trim() || undefined);
            if (created) {
                setPasskeys((prev) => [created, ...prev]);
            } else {
                await loadPasskeys();
            }
            setLabel('');
            setShowAddForm(false);
            notifySuccess(
                isEn
                    ? 'Passkey added successfully! You can now sign in with biometrics or your device lock.'
                    : 'Passkey adicionada com sucesso! Já pode entrar com biometria ou chave do dispositivo.',
            );
        } catch (err) {
            notifyError(getPasskeyErrorMessage(err, isEn ? 'en' : 'pt'));
        } finally {
            setAdding(false);
        }
    };

    const handleDelete = async (id: string) => {
        setDeletingId(id);
        try {
            await deletePasskey(id);
            setPasskeys((prev) => prev.filter((item) => item.id !== id));
            setConfirmDeleteId(null);
            notifySuccess(
                isEn ? 'Passkey removed from your account.' : 'Passkey removida da sua conta.',
            );
        } catch (err) {
            notifyError(getPasskeyErrorMessage(err, isEn ? 'en' : 'pt'));
        } finally {
            setDeletingId(null);
        }
    };

    const formatDate = (iso: string | null) => {
        if (!iso) return isEn ? 'Never used' : 'Nunca utilizada';
        try {
            return new Intl.DateTimeFormat(isEn ? 'en-US' : 'pt-PT', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
            }).format(new Date(iso));
        } catch {
            return iso.slice(0, 10);
        }
    };

    return (
        <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-line-subtle">
                <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-accent-fg" />
                    <h2 className="text-xs font-bold text-fg uppercase tracking-wider">
                        {isEn ? 'Passkeys' : 'Passkeys (Chaves de Acesso)'}
                    </h2>
                </div>
                {supported && !showAddForm && (
                    <button
                        type="button"
                        onClick={() => setShowAddForm(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-on transition-opacity hover:opacity-95"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        {isEn ? 'Add Passkey' : 'Adicionar Passkey'}
                    </button>
                )}
            </div>

            <p className="text-[11px] text-fg-muted leading-relaxed">
                {isEn
                    ? 'Sign in faster and safer using Face ID, Touch ID, Windows Hello, or a hardware security key.'
                    : 'Entre de forma mais rápida e segura com biometria (Face ID, Touch ID, Windows Hello) ou chave física de segurança.'}
            </p>

            {!supported && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-300">
                    {isEn
                        ? 'Your current browser or device does not support WebAuthn Passkeys.'
                        : 'O seu navegador ou dispositivo atual não suporta Passkeys (WebAuthn).'}
                </div>
            )}

            {showAddForm && supported && (
                <div className="rounded-xl border border-line bg-canvas-subtle p-3 space-y-2.5">
                    <label className="block text-[10px] font-bold uppercase text-fg-subtle">
                        {isEn ? 'Device Name (optional)' : 'Nome do Dispositivo (opcional)'}
                    </label>
                    <input
                        value={label}
                        onChange={(e) => setLabel(e.target.value)}
                        maxLength={120}
                        placeholder={isEn ? 'e.g. MacBook Touch ID' : 'ex: Windows Hello / iPhone'}
                        className="w-full h-9 rounded-lg border border-line bg-surface px-3 text-xs text-fg focus:outline-none focus:border-accent/60"
                    />
                    <div className="flex gap-2">
                        <button
                            type="button"
                            disabled={adding}
                            onClick={handleRegister}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-accent px-3 text-xs font-semibold text-accent-on transition-opacity hover:opacity-95 disabled:opacity-60"
                        >
                            {adding ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <KeyRound className="w-3.5 h-3.5" />
                            )}
                            {adding
                                ? isEn
                                    ? 'Waiting for device...'
                                    : 'Aguardando dispositivo...'
                                : isEn
                                  ? 'Create Passkey'
                                  : 'Criar Passkey'}
                        </button>
                        <button
                            type="button"
                            disabled={adding}
                            onClick={() => {
                                setShowAddForm(false);
                                setLabel('');
                            }}
                            className="h-9 px-3 rounded-lg border border-line text-[11px] text-fg-subtle hover:text-fg"
                        >
                            {isEn ? 'Cancel' : 'Cancelar'}
                        </button>
                    </div>
                </div>
            )}

            {loading ? (
                <div className="flex items-center gap-2 py-2 text-xs text-fg-muted">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {isEn ? 'Loading passkeys...' : 'A carregar Passkeys...'}
                </div>
            ) : passkeys.length === 0 ? (
                <div className="rounded-lg border border-dashed border-line p-3 text-center text-[11px] text-fg-subtle">
                    {isEn
                        ? 'No passkeys registered yet.'
                        : 'Ainda não tem nenhuma Passkey registada.'}
                </div>
            ) : (
                <div className="space-y-2">
                    {passkeys.map((pk) => (
                        <div
                            key={pk.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-line-subtle bg-canvas-subtle px-3 py-2.5"
                        >
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <p className="truncate text-xs font-semibold text-fg">
                                        {pk.name}
                                    </p>
                                    <span className="shrink-0 rounded-full border border-line bg-surface px-1.5 py-0.5 text-[10px] font-medium text-fg-muted">
                                        {pk.backedUp || pk.deviceType === 'multiDevice'
                                            ? isEn
                                                ? 'Synced'
                                                : 'Sincronizada'
                                            : isEn
                                              ? 'Device'
                                              : 'Dispositivo'}
                                    </span>
                                </div>
                                <p className="text-[10px] text-fg-subtle mt-0.5">
                                    {isEn ? 'Last used: ' : 'Último uso: '}
                                    {formatDate(pk.lastUsedAt)}
                                </p>
                            </div>

                            {confirmDeleteId === pk.id ? (
                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        type="button"
                                        disabled={deletingId === pk.id}
                                        onClick={() => handleDelete(pk.id)}
                                        aria-label={isEn ? 'Confirm delete' : 'Confirmar remoção'}
                                        className="rounded-md bg-danger p-1.5 text-white hover:opacity-90 disabled:opacity-50"
                                    >
                                        {deletingId === pk.id ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                            <Check className="w-3.5 h-3.5" />
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(null)}
                                        aria-label={isEn ? 'Cancel' : 'Cancelar'}
                                        className="rounded-md border border-line p-1.5 text-fg-subtle hover:text-fg"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(pk.id)}
                                    aria-label={isEn ? 'Remove passkey' : 'Remover passkey'}
                                    className="shrink-0 rounded-md p-1.5 text-fg-subtle hover:text-danger transition-colors"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </Card>
    );
};
