import { useEffect, useRef, useState } from 'react';
import { Paperclip, Send, Sparkles, X } from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { cn } from '../../../lib/cn';
import {
    ComposerLaunchState,
    formatBytes,
    MailAccount,
    MailAttachment,
    MailQuickReply,
    MAX_ATTACHMENTS_BYTES,
} from './types';

interface MailComposerModalProps {
    isOpen: boolean;
    launch: ComposerLaunchState | null;
    sendableAccounts: MailAccount[];
    quickReplies: MailQuickReply[];
    onClose: () => void;
    onSent: (threadId: string) => void;
    onError: (msg: string) => void;
}

function parseList(raw: string): string[] {
    return Array.from(
        new Set(
            raw
                .split(/[,;\n]+/)
                .map((s) => s.trim().toLowerCase())
                .filter(Boolean),
        ),
    );
}

export function MailComposerModal({
    isOpen,
    launch,
    sendableAccounts,
    quickReplies,
    onClose,
    onSent,
    onError,
}: MailComposerModalProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [accountId, setAccountId] = useState('');
    const [to, setTo] = useState('');
    const [cc, setCc] = useState('');
    const [bcc, setBcc] = useState('');
    const [showCcBcc, setShowCcBcc] = useState(false);
    const [subject, setSubject] = useState('');
    const [bodyText, setBodyText] = useState('');
    const [stagedAttachments, setStagedAttachments] = useState<MailAttachment[]>([]);
    const [forwardAttachmentIds, setForwardAttachmentIds] = useState<string[]>([]);
    const [uploading, setUploading] = useState(false);
    const [sending, setSending] = useState(false);

    useEffect(() => {
        if (!isOpen || !launch) return;
        const selectedAcc =
            sendableAccounts.find((a) => a.id === launch.accountId) || sendableAccounts[0];
        const selfAddr = selectedAcc?.address?.toLowerCase() || '';
        setAccountId(selectedAcc?.id || '');
        setStagedAttachments([]);

        const msg = launch.replyToMessage;
        if (launch.mode === 'REPLY' && msg) {
            const target = (msg.replyTo || msg.fromEmail || '').toLowerCase();
            setTo(target);
            setCc('');
            setBcc('');
            setShowCcBcc(false);
            setSubject(/^re:/i.test(msg.subject) ? msg.subject : `Re: ${msg.subject}`);
            setBodyText('');
            setForwardAttachmentIds([]);
        } else if (launch.mode === 'REPLY_ALL' && msg) {
            const primary = (msg.replyTo || msg.fromEmail || '').toLowerCase();
            const rest = Array.from(
                new Set([...(msg.to || []), ...(msg.cc || [])].map((e) => e.toLowerCase())),
            ).filter((e) => e !== selfAddr && e !== primary);
            setTo(primary === selfAddr ? rest.shift() || '' : primary);
            setCc(rest.join(', '));
            setBcc('');
            setShowCcBcc(rest.length > 0);
            setSubject(/^re:/i.test(msg.subject) ? msg.subject : `Re: ${msg.subject}`);
            setBodyText('');
            setForwardAttachmentIds([]);
        } else if (launch.mode === 'FORWARD' && msg) {
            const stripped = msg.subject.replace(/^(?:(?:fwd|fw|enc)\s*:\s*)+/i, '').trim();
            setTo('');
            setCc('');
            setBcc('');
            setShowCcBcc(false);
            setSubject(`Fwd: ${stripped}`);
            const quote = [
                '',
                '---------- Mensagem reencaminhada ----------',
                `De: ${msg.fromName} <${msg.fromEmail}>`,
                `Data: ${new Date(msg.sentAt).toLocaleString('pt-PT')}`,
                `Assunto: ${msg.subject}`,
                `Para: ${(msg.to || []).join(', ')}`,
                '',
                msg.bodyText || '',
            ].join('\n');
            setBodyText(quote);
            setForwardAttachmentIds((msg.attachments || []).map((a) => a.id));
        } else {
            setTo('');
            setCc('');
            setBcc('');
            setShowCcBcc(false);
            setSubject('');
            setBodyText('');
            setForwardAttachmentIds([]);
        }
    }, [isOpen, launch, sendableAccounts]);

    const forwardAvailableAttachments =
        launch?.mode === 'FORWARD' && launch.replyToMessage?.attachments
            ? launch.replyToMessage.attachments
            : [];

    const totalAttachmentBytes =
        stagedAttachments.reduce((sum, a) => sum + Number(a.size || 0), 0) +
        forwardAvailableAttachments
            .filter((a) => forwardAttachmentIds.includes(a.id))
            .reduce((sum, a) => sum + Number(a.size || 0), 0);

    const handleUploadFiles = async (files: FileList | null) => {
        if (!files || !accountId) return;
        setUploading(true);
        try {
            let currentBytes = totalAttachmentBytes;
            for (const file of Array.from(files)) {
                if (currentBytes + file.size > MAX_ATTACHMENTS_BYTES) {
                    onError('Tamanho total de anexos excede o limite de 25 MB.');
                    break;
                }
                const form = new FormData();
                form.append('accountId', accountId);
                form.append('file', file);
                const { data } = await api.post('/admin/mail/attachments/upload', form, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                setStagedAttachments((prev) => [...prev, data]);
                currentBytes += Number(data?.size || file.size);
            }
        } catch (err: any) {
            onError(err?.response?.data?.message || 'Erro ao carregar anexo.');
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!accountId) return;
        const toList = parseList(to);
        if (toList.length === 0) {
            onError('Informe pelo menos um destinatário em "Para".');
            return;
        }
        if (totalAttachmentBytes > MAX_ATTACHMENTS_BYTES) {
            onError('Anexos excedem o limite máximo de 25 MB.');
            return;
        }

        setSending(true);
        try {
            const { data } = await api.post('/admin/mail/messages/send', {
                mode: launch?.mode || 'NEW',
                accountId,
                threadId: launch?.threadId,
                replyToMessageId: launch?.replyToMessage?.id,
                to: toList,
                cc: parseList(cc),
                bcc: parseList(bcc),
                subject: subject.trim(),
                bodyText,
                stagedAttachmentIds: stagedAttachments.map((a) => a.id),
                forwardAttachmentIds:
                    launch?.mode === 'FORWARD' ? forwardAttachmentIds : undefined,
            });
            onSent(data.threadId);
            onClose();
        } catch (err: any) {
            onError(err?.response?.data?.message || 'Falha ao enviar e-mail.');
        } finally {
            setSending(false);
        }
    };

    const titleMap = {
        NEW: 'Novo E-mail',
        REPLY: 'Responder',
        REPLY_ALL: 'Responder a Todos',
        FORWARD: 'Reencaminhar E-mail',
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={titleMap[launch?.mode || 'NEW']}
        >
            <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                    <label className="mb-1 block text-xs font-medium text-fg-muted">De</label>
                    <select
                        value={accountId}
                        onChange={(e) => setAccountId(e.target.value)}
                        className="h-9 w-full rounded-xl border border-line/20 bg-canvas px-2.5 text-xs text-fg"
                        required
                    >
                        {sendableAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                                {acc.displayName} &lt;{acc.address}&gt;
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-fg-muted">Para</label>
                        {!showCcBcc && (
                            <button
                                type="button"
                                onClick={() => setShowCcBcc(true)}
                                className="text-[11px] font-medium text-emerald-600 hover:underline cursor-pointer"
                            >
                                + Cc / Bcc
                            </button>
                        )}
                    </div>
                    <Input
                        value={to}
                        onChange={(e) => setTo(e.target.value)}
                        placeholder="destinatario@exemplo.com (separar por vírgula)"
                        required
                    />
                </div>

                {showCcBcc && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-fg-muted">
                                Cc
                            </label>
                            <Input
                                value={cc}
                                onChange={(e) => setCc(e.target.value)}
                                placeholder="copia@exemplo.com"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-fg-muted">
                                Bcc (Oculto)
                            </label>
                            <Input
                                value={bcc}
                                onChange={(e) => setBcc(e.target.value)}
                                placeholder="oculto@exemplo.com"
                            />
                        </div>
                    </div>
                )}

                <div>
                    <label className="mb-1 block text-xs font-medium text-fg-muted">Assunto</label>
                    <Input
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Assunto do e-mail"
                        required
                    />
                </div>

                {quickReplies.length > 0 && (
                    <div className="flex items-center gap-2">
                        <Sparkles className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <select
                            defaultValue=""
                            onChange={(e) => {
                                const qr = quickReplies.find((q) => q.id === e.target.value);
                                if (qr) {
                                    setBodyText((prev) =>
                                        prev ? `${qr.body}\n\n${prev}` : qr.body,
                                    );
                                }
                                e.target.value = '';
                            }}
                            className="h-8 flex-1 rounded-lg border border-line/15 bg-canvas px-2 text-xs text-fg-muted"
                        >
                            <option value="">Inserir resposta rápida...</option>
                            {quickReplies.map((qr) => (
                                <option key={qr.id} value={qr.id}>
                                    {qr.shortcut ? `[${qr.shortcut}] ` : ''}
                                    {qr.title}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                <div>
                    <label className="mb-1 block text-xs font-medium text-fg-muted">Mensagem</label>
                    <textarea
                        rows={7}
                        value={bodyText}
                        onChange={(e) => setBodyText(e.target.value)}
                        placeholder="Escreva a sua mensagem..."
                        className="w-full rounded-xl border border-line/20 bg-canvas p-3 text-xs text-fg placeholder:text-fg-subtle focus:border-emerald-600 focus:outline-none"
                        required
                    />
                </div>

                {/* Forwarded attachments reused without re-upload */}
                {forwardAvailableAttachments.length > 0 && (
                    <div className="rounded-xl border border-line/15 bg-surface-2/40 p-2.5 space-y-1.5">
                        <div className="text-[11px] font-medium text-fg-muted">
                            Incluir anexos originais (sem novo upload):
                        </div>
                        {forwardAvailableAttachments.map((att) => {
                            const checked = forwardAttachmentIds.includes(att.id);
                            return (
                                <label
                                    key={att.id}
                                    className="flex items-center gap-2 text-xs text-fg cursor-pointer"
                                >
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() =>
                                            setForwardAttachmentIds((prev) =>
                                                checked
                                                    ? prev.filter((id) => id !== att.id)
                                                    : [...prev, att.id],
                                            )
                                        }
                                    />
                                    <span className="truncate">{att.filename}</span>
                                    <span className="text-[10px] text-fg-subtle tabular-nums">
                                        {formatBytes(att.size)}
                                    </span>
                                </label>
                            );
                        })}
                    </div>
                )}

                {/* Uploaded new attachments */}
                {stagedAttachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                        {stagedAttachments.map((att) => (
                            <span
                                key={att.id}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-line/20 bg-surface-2 px-2 py-1 text-[11px] text-fg"
                            >
                                <Paperclip className="h-3 w-3 text-fg-subtle" />
                                <span className="max-w-[160px] truncate">{att.filename}</span>
                                <span className="text-fg-subtle">{formatBytes(att.size)}</span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setStagedAttachments((prev) =>
                                            prev.filter((x) => x.id !== att.id),
                                        )
                                    }
                                    className="text-rose-500 hover:text-rose-700 cursor-pointer"
                                >
                                    <X className="h-3 w-3" />
                                </button>
                            </span>
                        ))}
                    </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/10">
                    <div className="flex items-center gap-2">
                        <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            className="hidden"
                            onChange={(e) => void handleUploadFiles(e.target.files)}
                        />
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={uploading}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            <Paperclip className="h-3.5 w-3.5 mr-1" />
                            {uploading ? 'A carregar...' : 'Anexar'}
                        </Button>
                        <span
                            className={cn(
                                'text-[10px] tabular-nums',
                                totalAttachmentBytes > MAX_ATTACHMENTS_BYTES * 0.85
                                    ? 'text-rose-600 font-semibold'
                                    : 'text-fg-subtle',
                            )}
                        >
                            {formatBytes(totalAttachmentBytes)} / 25 MB
                        </span>
                    </div>

                    <div className="flex items-center gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button type="submit" variant="primary" size="sm" disabled={sending || uploading}>
                            <Send className="h-3.5 w-3.5 mr-1.5" />
                            {sending ? 'A enviar...' : 'Enviar'}
                        </Button>
                    </div>
                </div>
            </form>
        </Modal>
    );
}
