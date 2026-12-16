import React, { useEffect, useState } from 'react';
import {
    Check,
    Copy,
    Download,
    Image as ImageIcon,
    Loader2,
    MessageCircle,
    Send,
    Share2,
    Sparkles,
} from 'lucide-react';
import {
    renderSocialInviteCardDataUrl,
    renderSocialInviteCardFile,
    SocialInviteFormat,
    SocialInviteTheme,
} from '../../lib/socialInviteCardCanvas';
import { useLocale } from '../../context/LocaleContext';

export interface SocialInviteBannerStudioProps {
    shareUrl: string;
    referralCode?: string;
    inviterHandle?: string;
    locale?: 'pt' | 'en';
    compact?: boolean;
    planHighlight?: string;
    onShared?: (channel: string) => void;
}

async function copyTextFallback(text: string): Promise<boolean> {
    if (!text) return false;
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        // fallback below
    }
    try {
        const el = document.createElement('textarea');
        el.value = text;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(el);
        return ok;
    } catch {
        return false;
    }
}

export const SocialInviteBannerStudio: React.FC<SocialInviteBannerStudioProps> = ({
    shareUrl,
    referralCode,
    inviterHandle,
    locale: explicitLocale,
    compact = false,
    planHighlight,
    onShared,
}) => {
    const { locale: ctxLocale } = useLocale();
    const activeLocale: 'pt' | 'en' = explicitLocale || (ctxLocale === 'en' ? 'en' : 'pt');
    const isEn = activeLocale === 'en';

    const [format, setFormat] = useState<SocialInviteFormat>('landscape');
    const [theme, setTheme] = useState<SocialInviteTheme>('emerald');
    const [previewUrl, setPreviewUrl] = useState<string>('');
    const [rendering, setRendering] = useState<boolean>(true);
    const [busyAction, setBusyAction] = useState<'download' | 'share' | null>(null);
    const [feedback, setFeedback] = useState<'downloaded' | 'copied' | 'shared' | null>(null);

    const resolvedUrl =
        shareUrl ||
        (typeof window !== 'undefined'
            ? `${window.location.origin}/register`
            : 'https://torexjournal.com/register');

    const cleanCode = (referralCode || '').trim().toUpperCase();

    useEffect(() => {
        let cancelled = false;
        setRendering(true);
        renderSocialInviteCardDataUrl({
            format,
            theme,
            locale: activeLocale,
            referralCode: cleanCode || undefined,
            inviterHandle,
            shareUrl: resolvedUrl,
            planHighlight,
        })
            .then((url) => {
                if (!cancelled) {
                    setPreviewUrl(url);
                }
            })
            .catch(() => {
                if (!cancelled) setPreviewUrl('');
            })
            .finally(() => {
                if (!cancelled) setRendering(false);
            });

        return () => {
            cancelled = true;
        };
    }, [format, theme, activeLocale, cleanCode, inviterHandle, resolvedUrl, planHighlight]);

    const showFeedback = (kind: 'downloaded' | 'copied' | 'shared') => {
        setFeedback(kind);
        window.setTimeout(() => setFeedback(null), 2600);
    };

    const buildPersuasiveText = () => {
        if (isEn) {
            return cleanCode
                ? `Track every trade automatically with Torex Journal — AI Coach, Market Replay backtesting & MT5/Deriv sync. Join free with code ${cleanCode}:`
                : 'Track every trade automatically with Torex Journal — AI Coach, Market Replay backtesting & MT5/Deriv sync. Start free:';
        }
        return cleanCode
            ? `Transforme seus trades em consistência real com o Torex Journal — AI Coach, Backtest Replay e sincronização MT5/Deriv. Comece grátis com o código ${cleanCode}:`
            : 'Transforme seus trades em consistência real com o Torex Journal — AI Coach, Backtest Replay e sincronização MT5/Deriv. Comece grátis:';
    };

    const triggerFileDownload = (file: File) => {
        const blobUrl = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = file.name;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    };

    const handleDownloadBanner = async () => {
        if (busyAction) return;
        setBusyAction('download');
        try {
            const file = await renderSocialInviteCardFile({
                format,
                theme,
                locale: activeLocale,
                referralCode: cleanCode || undefined,
                inviterHandle,
                shareUrl: resolvedUrl,
                planHighlight,
            });
            triggerFileDownload(file);
            showFeedback('downloaded');
            onShared?.(`download_${format}`);
        } finally {
            setBusyAction(null);
        }
    };

    const handleShareCard = async () => {
        if (busyAction) return;
        setBusyAction('share');
        const inviteCopy = buildPersuasiveText();
        try {
            const file = await renderSocialInviteCardFile({
                format,
                theme,
                locale: activeLocale,
                referralCode: cleanCode || undefined,
                inviterHandle,
                shareUrl: resolvedUrl,
                planHighlight,
            });

            const nav: any = typeof navigator !== 'undefined' ? navigator : null;
            if (nav && typeof nav.share === 'function') {
                if (typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
                    try {
                        await nav.share({
                            files: [file],
                            title: 'Torex Journal',
                            text: `${inviteCopy} ${resolvedUrl}`,
                            url: resolvedUrl,
                        });
                        showFeedback('shared');
                        onShared?.(`native_card_${format}`);
                        return;
                    } catch {
                        // user cancelled or device rejected file share — fallback below
                    }
                }
                try {
                    await nav.share({
                        title: 'Torex Journal',
                        text: inviteCopy,
                        url: resolvedUrl,
                    });
                    showFeedback('shared');
                    onShared?.('native_link');
                    return;
                } catch {
                    // fallback below
                }
            }

            triggerFileDownload(file);
            await copyTextFallback(`${inviteCopy} ${resolvedUrl}`);
            showFeedback('downloaded');
            onShared?.(`download_copy_${format}`);
        } finally {
            setBusyAction(null);
        }
    };

    const handleCopyInvite = async () => {
        const text = `${buildPersuasiveText()} ${resolvedUrl}`;
        const ok = await copyTextFallback(text);
        if (ok) {
            showFeedback('copied');
            onShared?.('copy_invite');
        }
    };

    const fullShareLine = `${buildPersuasiveText()} ${resolvedUrl}`;
    const whatsappHref = `https://wa.me/?text=${encodeURIComponent(fullShareLine)}`;
    const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(resolvedUrl)}&text=${encodeURIComponent(buildPersuasiveText())}`;
    const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(buildPersuasiveText())}&url=${encodeURIComponent(resolvedUrl)}`;
    const linkedinHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(resolvedUrl)}`;

    const formatOptions: Array<{ id: SocialInviteFormat; label: string }> = [
        { id: 'landscape', label: isEn ? 'Feed / Link (16:9)' : 'Feed / Link (16:9)' },
        { id: 'story', label: isEn ? 'Story / Status (9:16)' : 'Story / Status (9:16)' },
        { id: 'square', label: isEn ? 'Post (1:1)' : 'Post (1:1)' },
    ];

    const themeOptions: Array<{ id: SocialInviteTheme; label: string; dot: string }> = [
        { id: 'emerald', label: isEn ? 'Institutional' : 'Institucional', dot: 'bg-emerald-500' },
        { id: 'indigo', label: 'AI Coach', dot: 'bg-indigo-500' },
        { id: 'amber', label: 'Prop Firm', dot: 'bg-amber-500' },
    ];

    return (
        <div
            className={`rounded-xl border border-line-subtle bg-canvas-subtle/75 ${
                compact ? 'p-3 space-y-2.5' : 'p-3.5 sm:p-4 space-y-3'
            }`}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-fg">
                    <ImageIcon size={14} className="text-accent-fg shrink-0" />
                    <span>
                        {isEn ? 'Social Media Invite Banners' : 'Cartões & Banners para Redes Sociais'}
                    </span>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                    {themeOptions.map((item) => {
                        const active = theme === item.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setTheme(item.id)}
                                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                    active
                                        ? 'bg-surface-2 text-fg border border-accent/50 shadow-xs'
                                        : 'bg-surface/60 text-fg-muted border border-line-subtle hover:text-fg'
                                }`}
                            >
                                <span className={`w-1.5 h-1.5 rounded-full ${item.dot}`} />
                                <span>{item.label}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Format switcher */}
            <div className="flex flex-wrap items-center gap-1.5">
                {formatOptions.map((opt) => {
                    const active = format === opt.id;
                    return (
                        <button
                            key={opt.id}
                            type="button"
                            onClick={() => setFormat(opt.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                active
                                    ? 'bg-accent text-accent-on shadow-xs'
                                    : 'bg-surface border border-line text-fg-muted hover:text-fg'
                            }`}
                        >
                            {opt.label}
                        </button>
                    );
                })}
            </div>

            {/* WYSIWYG Banner Preview */}
            <div className="rounded-xl bg-[#050811] border border-line-subtle p-2.5 flex items-center justify-center min-h-[140px]">
                {rendering && !previewUrl ? (
                    <div className="flex items-center gap-2 py-8 text-xs text-fg-muted">
                        <Loader2 size={15} className="animate-spin text-accent-fg" />
                        <span>{isEn ? 'Generating banner...' : 'A gerar cartão visual...'}</span>
                    </div>
                ) : previewUrl ? (
                    <img
                        src={previewUrl}
                        alt={isEn ? 'Torex Journal Social Invite Banner' : 'Cartão de Convite Torex Journal'}
                        className={`rounded-lg shadow-lg object-contain transition-opacity duration-200 ${
                            rendering ? 'opacity-70' : 'opacity-100'
                        } ${
                            format === 'story'
                                ? compact
                                    ? 'max-h-[210px] w-auto'
                                    : 'max-h-[290px] w-auto'
                                : format === 'square'
                                  ? compact
                                      ? 'max-h-[195px] w-auto'
                                      : 'max-h-[250px] w-auto'
                                  : compact
                                    ? 'w-full max-h-[175px]'
                                    : 'w-full max-h-[240px]'
                        }`}
                    />
                ) : null}
            </div>

            {/* Primary Actions: Download PNG + Share Card */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleDownloadBanner()}
                    className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl bg-surface-2 hover:bg-surface-3 border border-line text-xs font-bold text-fg transition-colors cursor-pointer disabled:opacity-60"
                >
                    {busyAction === 'download' ? (
                        <Loader2 size={14} className="animate-spin" />
                    ) : feedback === 'downloaded' ? (
                        <Check size={14} className="text-emerald-400" />
                    ) : (
                        <Download size={14} className="text-accent-fg" />
                    )}
                    <span>
                        {feedback === 'downloaded'
                            ? isEn
                                ? 'PNG Downloaded!'
                                : 'Banner Baixado!'
                            : isEn
                              ? 'Download PNG Banner'
                              : 'Baixar Banner PNG'}
                    </span>
                </button>

                <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleShareCard()}
                    className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl bg-accent hover:bg-accent-hover text-accent-on text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                >
                    {busyAction === 'share' ? (
                        <Loader2 size={14} className="animate-spin" />
                    ) : feedback === 'shared' ? (
                        <Check size={14} />
                    ) : (
                        <Share2 size={14} />
                    )}
                    <span>
                        {feedback === 'shared'
                            ? isEn
                                ? 'Shared!'
                                : 'Partilhado!'
                            : isEn
                              ? 'Share Card & Link'
                              : 'Partilhar Card'}
                    </span>
                </button>
            </div>

            {/* Quick Social Channels (Open Graph Rich Link Preview) */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onShared?.('whatsapp')}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-2 text-[11px] font-semibold text-fg transition-colors"
                >
                    <MessageCircle size={13} className="text-emerald-400" />
                    <span>WhatsApp</span>
                </a>
                <a
                    href={telegramHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onShared?.('telegram')}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-2 text-[11px] font-semibold text-fg transition-colors"
                >
                    <Send size={12} className="text-sky-400" />
                    <span>Telegram</span>
                </a>
                <a
                    href={xHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onShared?.('x')}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-2 text-[11px] font-semibold text-fg transition-colors"
                >
                    <Sparkles size={12} className="text-fg-muted" />
                    <span>X / Twitter</span>
                </a>
                <a
                    href={linkedinHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onShared?.('linkedin')}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-2 text-[11px] font-semibold text-fg transition-colors"
                >
                    <span>LinkedIn</span>
                </a>
                <button
                    type="button"
                    onClick={() => void handleCopyInvite()}
                    className="ml-auto inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-2 text-[11px] font-semibold text-fg-muted hover:text-fg transition-colors cursor-pointer"
                >
                    {feedback === 'copied' ? (
                        <>
                            <Check size={12} className="text-emerald-400" />
                            <span className="text-emerald-400">{isEn ? 'Copied!' : 'Copiado!'}</span>
                        </>
                    ) : (
                        <>
                            <Copy size={12} />
                            <span>{isEn ? 'Copy Invite' : 'Copiar Convite'}</span>
                        </>
                    )}
                </button>
            </div>
        </div>
    );
};
