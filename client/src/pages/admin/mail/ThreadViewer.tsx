import {
    Archive,
    ArrowLeft,
    Download,
    Forward,
    Lock,
    Paperclip,
    Reply,
    ReplyAll,
    Star,
    Trash2,
} from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import { cn } from '../../../lib/cn';
import { formatShortDate } from '../../../lib/adminFinanceFormat';
import { sanitizeRichHtml } from '../../../utils/sanitizeHtml';
import {
    formatBytes,
    MailAttachment,
    MailMessage,
    MailThreadItem,
    MailThreadStatus,
    TEAM_AGENTS,
} from './types';

interface ThreadViewerProps {
    thread: MailThreadItem;
    messages: MailMessage[];
    loading: boolean;
    onBack: () => void;
    onUpdateThread: (patch: {
        status?: MailThreadStatus;
        assignedToEmail?: string | null;
        folder?: 'INBOX' | 'ARCHIVE' | 'TRASH';
        isStarred?: boolean;
    }) => void;
    onActionMessage: (mode: 'REPLY' | 'REPLY_ALL' | 'FORWARD', msg: MailMessage) => void;
}

export function ThreadViewer({
    thread,
    messages,
    loading,
    onBack,
    onUpdateThread,
    onActionMessage,
}: ThreadViewerProps) {
    const canSend = Boolean(thread.permissions?.canSend && !thread.maskSensitiveBody);
    const canAssign = Boolean(thread.permissions?.canAssign);

    const handleDownloadAttachment = async (att: MailAttachment) => {
        try {
            const url = att.downloadUrl.replace(/^\/api/, '');
            const res = await api.get(url, { responseType: 'blob' });
            const blobUrl = URL.createObjectURL(res.data);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = att.filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
        } catch {
            // handled globally by toast/error handler
        }
    };

    const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null;

    return (
        <div className="flex-1 flex flex-col min-w-0">
            {/* Header Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/12 px-5 py-3.5">
                <div className="flex items-center gap-3 min-w-0">
                    <button
                        type="button"
                        onClick={onBack}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line/15 text-fg-muted hover:bg-surface-2 hover:text-fg cursor-pointer shrink-0"
                        title="Voltar à lista"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </button>
                    <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-semibold text-fg truncate">
                            {thread.subject}
                        </h2>
                        <div className="text-[11px] text-fg-subtle font-mono truncate">
                            Caixa: {thread.accountAddress}
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={thread.status}
                        disabled={!canAssign}
                        onChange={(e) =>
                            onUpdateThread({ status: e.target.value as MailThreadStatus })
                        }
                        className="h-8 rounded-lg border border-line/15 bg-canvas px-2 text-xs text-fg disabled:opacity-60"
                        title="Status do atendimento"
                    >
                        <option value="OPEN">Aberto</option>
                        <option value="PENDING">Pendente</option>
                        <option value="RESOLVED">Resolvido</option>
                    </select>

                    <select
                        value={thread.assignedToEmail || ''}
                        disabled={!canAssign}
                        onChange={(e) =>
                            onUpdateThread({
                                assignedToEmail: e.target.value || null,
                            })
                        }
                        className="h-8 rounded-lg border border-line/15 bg-canvas px-2 text-xs text-fg disabled:opacity-60"
                        title="Atribuir a atendente"
                    >
                        <option value="">Não atribuído</option>
                        {TEAM_AGENTS.map((ag) => (
                            <option key={ag.email} value={ag.email}>
                                {ag.label}
                            </option>
                        ))}
                    </select>

                    <button
                        type="button"
                        onClick={() => onUpdateThread({ isStarred: !thread.isStarred })}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line/15 text-fg-muted hover:bg-surface-2 cursor-pointer"
                        title="Favoritar"
                    >
                        <Star
                            className={cn(
                                'h-3.5 w-3.5',
                                thread.isStarred && 'fill-amber-400 text-amber-400',
                            )}
                        />
                    </button>
                    <button
                        type="button"
                        onClick={() =>
                            onUpdateThread({
                                folder: thread.folder === 'ARCHIVE' ? 'INBOX' : 'ARCHIVE',
                            })
                        }
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line/15 text-fg-muted hover:bg-surface-2 cursor-pointer"
                        title="Arquivar"
                    >
                        <Archive className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => onUpdateThread({ folder: 'TRASH' })}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line/15 text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                        title="Mover para Lixeira"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>

            {/* Messages Timeline */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {loading ? (
                    <div className="text-xs text-fg-muted">A carregar conversa...</div>
                ) : (
                    messages.map((msg) => {
                        const isOutbound = msg.direction === 'OUTBOUND';
                        const safeHtml = msg.bodyHtml ? sanitizeRichHtml(msg.bodyHtml) : null;
                        return (
                            <article
                                key={msg.id}
                                className={cn(
                                    'rounded-2xl border p-4 sm:p-5 space-y-3',
                                    isOutbound
                                        ? 'border-emerald-500/25 bg-emerald-500/[0.035]'
                                        : 'border-line/15 bg-canvas',
                                )}
                            >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="space-y-0.5 text-xs">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="font-semibold text-fg text-sm">
                                                {msg.fromName || msg.fromEmail}
                                            </span>
                                            <span className="text-fg-muted">
                                                &lt;{msg.fromEmail}&gt;
                                            </span>
                                            {isOutbound && msg.sentByAdminEmail && (
                                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                                                    Enviado por {msg.sentByAdminEmail.split('@')[0]}
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-fg-subtle">
                                            <strong>Para:</strong> {(msg.to || []).join(', ')}
                                        </div>
                                        {msg.cc && msg.cc.length > 0 && (
                                            <div className="text-fg-subtle">
                                                <strong>Cc:</strong> {msg.cc.join(', ')}
                                            </div>
                                        )}
                                        {isOutbound && msg.bcc && msg.bcc.length > 0 && (
                                            <div className="text-amber-700 dark:text-amber-300">
                                                <strong>Bcc (interno):</strong> {msg.bcc.join(', ')}
                                            </div>
                                        )}
                                    </div>
                                    <div className="text-[11px] text-fg-subtle tabular-nums shrink-0">
                                        {formatShortDate(msg.sentAt)}
                                    </div>
                                </div>

                                {/* Body */}
                                {msg.isBodyMasked ? (
                                    <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                                        <Lock className="h-4 w-4 shrink-0" />
                                        Corpo protegido por política de segurança (OTP/credenciais/links
                                        nunca são exibidos no painel).
                                    </div>
                                ) : safeHtml ? (
                                    <div
                                        className="prose prose-sm dark:prose-invert max-w-none text-sm leading-relaxed text-fg break-words"
                                        dangerouslySetInnerHTML={{ __html: safeHtml }}
                                    />
                                ) : (
                                    <div className="text-sm leading-relaxed text-fg whitespace-pre-wrap break-words">
                                        {msg.bodyText || '(Mensagem sem conteúdo)'}
                                    </div>
                                )}

                                {/* Attachments */}
                                {msg.attachments && msg.attachments.length > 0 && (
                                    <div className="pt-2 border-t border-line/10 flex flex-wrap gap-2">
                                        {msg.attachments.map((att) => (
                                            <button
                                                key={att.id}
                                                type="button"
                                                onClick={() => void handleDownloadAttachment(att)}
                                                className="inline-flex items-center gap-2 rounded-xl border border-line/20 bg-surface px-3 py-1.5 text-xs text-fg hover:border-emerald-500/50 transition-colors cursor-pointer"
                                            >
                                                <Paperclip className="h-3.5 w-3.5 text-fg-subtle" />
                                                <span className="max-w-[200px] truncate font-medium">
                                                    {att.filename}
                                                </span>
                                                <span className="text-[10px] text-fg-subtle tabular-nums">
                                                    {formatBytes(att.size)}
                                                </span>
                                                <Download className="h-3 w-3 text-emerald-600" />
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {/* Per-message actions */}
                                {canSend && (
                                    <div className="pt-2 flex flex-wrap items-center gap-1.5">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => onActionMessage('REPLY', msg)}
                                        >
                                            <Reply className="h-3.5 w-3.5 mr-1" />
                                            Responder
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => onActionMessage('REPLY_ALL', msg)}
                                        >
                                            <ReplyAll className="h-3.5 w-3.5 mr-1" />
                                            Responder a Todos
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => onActionMessage('FORWARD', msg)}
                                        >
                                            <Forward className="h-3.5 w-3.5 mr-1" />
                                            Reencaminhar
                                        </Button>
                                    </div>
                                )}
                            </article>
                        );
                    })
                )}
            </div>

            {/* Bottom Quick Action Bar */}
            {canSend && lastMessage && (
                <div className="border-t border-line/12 px-5 py-3 flex flex-wrap items-center gap-2 bg-surface">
                    <Button
                        variant="primary"
                        size="sm"
                        onClick={() => onActionMessage('REPLY', lastMessage)}
                    >
                        <Reply className="h-3.5 w-3.5 mr-1.5" />
                        Responder
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onActionMessage('REPLY_ALL', lastMessage)}
                    >
                        <ReplyAll className="h-3.5 w-3.5 mr-1.5" />
                        Responder a Todos
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onActionMessage('FORWARD', lastMessage)}
                    >
                        <Forward className="h-3.5 w-3.5 mr-1.5" />
                        Reencaminhar
                    </Button>
                </div>
            )}
        </div>
    );
}
