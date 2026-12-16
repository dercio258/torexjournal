import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Mail, ShieldCheck, AlertCircle, Loader2, SlidersHorizontal } from 'lucide-react';
import api from '../api';
import { useLocale } from '../context/LocaleContext';
import { usePageSeo } from '../lib/seo';
import { SolutionPublicLayout } from './solutions/SolutionPublicLayout';

interface UnsubscribeStatus {
    valid: boolean;
    emailMasked: string;
    category: 'marketing' | 'digests' | 'all';
    locale: 'pt' | 'en';
    preferences: {
        marketingEmails: boolean;
        digestEmails: boolean;
        allNonEssentialEmails: boolean;
    };
}

export const EmailUnsubscribe: React.FC = () => {
    const [searchParams] = useSearchParams();
    const { locale: routeLocale } = useLocale();

    const token = (searchParams.get('token') || '').trim();
    const invalidFlag = searchParams.get('invalid') === '1';

    const [status, setStatus] = useState<UnsubscribeStatus | null>(null);
    const [loading, setLoading] = useState<boolean>(Boolean(token && !invalidFlag));
    const [saving, setSaving] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(
        invalidFlag || !token ? 'INVALID_TOKEN' : null,
    );
    const [bannerMessage, setBannerMessage] = useState<string | null>(null);

    const activeLocale: 'pt' | 'en' =
        routeLocale === 'en' || status?.locale === 'en' ? 'en' : 'pt';
    const isEn = activeLocale === 'en';

    usePageSeo({
        title: isEn
            ? 'Email Preferences & Unsubscribe — Torex Journal'
            : 'Preferências de E-mail & Cancelamento — Torex Journal',
        description: isEn
            ? 'Manage your Torex Journal marketing and performance digest email subscriptions in one click.'
            : 'Gerencie suas inscrições de e-mails de marketing e resumos de performance no Torex Journal em 1 clique.',
        keywords: 'torex journal unsubscribe, email preferences, notification settings',
        lang: activeLocale,
        canonicalPath: '/unsubscribe',
        ptPath: '/unsubscribe',
        enPath: '/unsubscribe',
    });

    useEffect(() => {
        if (!token || invalidFlag) {
            setLoading(false);
            setError('INVALID_TOKEN');
            return;
        }

        let cancelled = false;
        setLoading(true);
        setError(null);

        api.get('/email/unsubscribe/status', { params: { token } })
            .then((res) => {
                if (cancelled) return;
                setStatus(res.data);
            })
            .catch(() => {
                if (cancelled) return;
                setError('INVALID_TOKEN');
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [token, invalidFlag]);

    const handleOneClickUnsubscribe = async () => {
        if (!token || saving) return;
        setSaving(true);
        setBannerMessage(null);
        try {
            const res = await api.post(`/email/unsubscribe?token=${encodeURIComponent(token)}`, {
                ListUnsubscribe: 'One-Click',
            });
            setStatus((prev) =>
                prev
                    ? {
                          ...prev,
                          preferences: res.data.preferences,
                      }
                    : prev,
            );
            setBannerMessage(
                isEn
                    ? 'You have been unsubscribed from this category in 1 click.'
                    : 'Subscrição cancelada nesta categoria em 1 clique.',
            );
        } catch {
            setError('SAVE_ERROR');
        } finally {
            setSaving(false);
        }
    };

    const handleTogglePreference = async (
        field: 'marketingEmails' | 'digestEmails',
        nextValue: boolean,
    ) => {
        if (!token || !status || saving) return;
        setSaving(true);
        setBannerMessage(null);
        try {
            const res = await api.post('/email/unsubscribe/preferences', {
                token,
                [field]: nextValue,
            });
            setStatus((prev) =>
                prev
                    ? {
                          ...prev,
                          preferences: res.data.preferences,
                      }
                    : prev,
            );
            setBannerMessage(
                isEn
                    ? 'Your email preferences were saved.'
                    : 'Suas preferências de e-mail foram salvas.',
            );
        } catch {
            setError('SAVE_ERROR');
        } finally {
            setSaving(false);
        }
    };

    return (
        <SolutionPublicLayout
            locale={activeLocale}
            breadcrumbs={[
                { label: isEn ? 'Home' : 'Início', href: isEn ? '/en' : '/' },
                {
                    label: isEn ? 'Email Preferences' : 'Preferências de E-mail',
                },
            ]}
        >
            <div className="mx-auto max-w-xl py-4">
                <div className="rounded-2xl border border-white/10 bg-[#0B1120]/90 p-6 sm:p-8 shadow-2xl">
                    <div className="flex items-center gap-3 mb-5">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                            <Mail className="h-5 w-5" />
                        </div>
                        <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                                {isEn ? 'RFC 8058 Deliverability & Privacy' : 'Entregabilidade & Privacidade'}
                            </p>
                            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                                {isEn ? 'Manage Email Preferences' : 'Gerir Preferências de E-mail'}
                            </h1>
                        </div>
                    </div>

                    {loading ? (
                        <div className="flex items-center justify-center py-12 text-slate-300 gap-2.5">
                            <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
                            <span className="text-sm">
                                {isEn ? 'Validating your preference link...' : 'Validando o seu link de preferências...'}
                            </span>
                        </div>
                    ) : error === 'INVALID_TOKEN' || !status ? (
                        <div className="space-y-5">
                            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3">
                                <AlertCircle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                                <div className="text-sm text-amber-100 leading-relaxed">
                                    {isEn
                                        ? 'This unsubscribe link is invalid or expired. You can update all email and notification settings directly inside your account.'
                                        : 'Este link de cancelamento é inválido ou expirou. Você pode ajustar todas as preferências de e-mail diretamente nas configurações da sua conta.'}
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-3">
                                <Link
                                    to={isEn ? '/en/configuration' : '/configuration'}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
                                >
                                    <SlidersHorizontal className="h-4 w-4" />
                                    {isEn ? 'Go to Account Settings' : 'Ir para Configurações'}
                                </Link>
                                <Link
                                    to={isEn ? '/en' : '/'}
                                    className="inline-flex items-center justify-center rounded-xl border border-white/15 px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/5 transition-colors"
                                >
                                    {isEn ? 'Back to Home' : 'Voltar ao Início'}
                                </Link>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 flex items-center justify-between gap-2">
                                <span className="text-xs text-slate-400">
                                    {isEn ? 'Recipient' : 'Destinatário'}
                                </span>
                                <span className="font-mono text-sm font-semibold text-white">
                                    {status.emailMasked}
                                </span>
                            </div>

                            {bannerMessage && (
                                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 flex items-center gap-2.5 text-sm text-emerald-200">
                                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                                    <span>{bannerMessage}</span>
                                </div>
                            )}

                            {error === 'SAVE_ERROR' && (
                                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 flex items-center gap-2.5 text-sm text-rose-200">
                                    <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                                    <span>
                                        {isEn
                                            ? 'Could not update your preferences right now. Please try again.'
                                            : 'Não foi possível atualizar suas preferências agora. Tente novamente.'}
                                    </span>
                                </div>
                            )}

                            <button
                                type="button"
                                disabled={saving}
                                onClick={handleOneClickUnsubscribe}
                                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-950 hover:bg-slate-200 transition-colors disabled:opacity-50 cursor-pointer"
                            >
                                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                                {isEn ? 'Unsubscribe in 1 click' : 'Cancelar subscrição em 1 clique'}
                            </button>

                            <div className="space-y-3 pt-2 border-t border-white/10">
                                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                    {isEn ? 'Granular Preferences' : 'Preferências Granulares'}
                                </p>

                                <label className="flex items-start justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.02] p-4 cursor-pointer hover:bg-white/[0.04] transition-colors">
                                    <div>
                                        <div className="text-sm font-semibold text-white">
                                            {isEn
                                                ? 'Retention, Coaching & Product Updates'
                                                : 'Campanhas de Retenção, Coaching & Novidades'}
                                        </div>
                                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                                            {isEn
                                                ? 'Behavioral guardrails, re-engagement reminders, and product announcements.'
                                                : 'Alertas comportamentais, lembretes de reativação e comunicados de produto.'}
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={status.preferences.marketingEmails}
                                        disabled={saving}
                                        onChange={(e) =>
                                            handleTogglePreference('marketingEmails', e.target.checked)
                                        }
                                        className="mt-1 h-4 w-4 accent-emerald-500 rounded cursor-pointer"
                                    />
                                </label>

                                <label className="flex items-start justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.02] p-4 cursor-pointer hover:bg-white/[0.04] transition-colors">
                                    <div>
                                        <div className="text-sm font-semibold text-white">
                                            {isEn
                                                ? 'Weekly & Monthly Performance Digests'
                                                : 'Resumos Semanais & Mensais de Performance'}
                                        </div>
                                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                                            {isEn
                                                ? 'Consolidated P&L, win rate, top journal notes, and trade import recaps.'
                                                : 'P&L consolidado, taxa de acerto, notas do diário e avisos de importação.'}
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={status.preferences.digestEmails}
                                        disabled={saving}
                                        onChange={(e) =>
                                            handleTogglePreference('digestEmails', e.target.checked)
                                        }
                                        className="mt-1 h-4 w-4 accent-emerald-500 rounded cursor-pointer"
                                    />
                                </label>
                            </div>

                            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 flex items-start gap-2.5 text-xs text-slate-300 leading-relaxed">
                                <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                                <span>
                                    {isEn
                                        ? 'Essential security and billing emails (2FA codes, password recovery, payment receipts, and MT5 disconnect alerts) remain active to protect your account.'
                                        : 'E-mails essenciais de segurança e faturação (códigos 2FA, recuperação de senha, recibos de pagamento e desconexão MT5) permanecem ativos para proteger sua conta.'}
                                </span>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </SolutionPublicLayout>
    );
};
