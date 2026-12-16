import { useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, Lock, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import {
    COOKIE_CONSENT_EVENT,
    acceptAllCookies,
    getCookieConsent,
    rejectNonEssentialCookies,
    saveCookieConsent,
} from '../../lib/cookieConsent';
import { captureAttributionFromWindow } from '../../lib/attribution';
import { usePageSeo } from '../../lib/seo';
import { LegalPageLayout } from './LegalPageLayout';

interface CookieInventoryItem {
    name: string;
    storage: string;
    category: 'essential' | 'preferences' | 'attribution';
    purposePt: string;
    purposeEn: string;
    retentionPt: string;
    retentionEn: string;
}

const INVENTORY: CookieInventoryItem[] = [
    {
        name: 'torex_consent / torex_cookie_consent_v1',
        storage: 'Cookie + localStorage',
        category: 'essential',
        purposePt: 'Regista a sua escolha de consentimento de cookies e data de atualização.',
        purposeEn: 'Stores your cookie consent choice and timestamp.',
        retentionPt: '180 dias / até revogação',
        retentionEn: '180 days / until revoked',
    },
    {
        name: 'token / adminToken / torex_auth_expired',
        storage: 'localStorage / sessionStorage',
        category: 'essential',
        purposePt: 'Mantêm a autenticação segura JWT do trader ou administrador e validade da sessão.',
        purposeEn: 'Maintains authenticated JWT session continuity and secure expiry flags.',
        retentionPt: 'Sessão / até logout',
        retentionEn: 'Session / until logout',
    },
    {
        name: 'torex_asset_recover / torex_checkout_selection:*',
        storage: 'sessionStorage / localStorage',
        category: 'essential',
        purposePt: 'Preservam o estado temporário de checkout e evitam falhas após deploys de bundle.',
        purposeEn: 'Preserves temporary checkout selection and recovers gracefully across bundle updates.',
        retentionPt: 'Até 24h / sessão',
        retentionEn: 'Up to 24h / tab session',
    },
    {
        name: 'torex_locale / torex_selected_account_id / torex_sidebar_collapsed',
        storage: 'localStorage',
        category: 'preferences',
        purposePt: 'Memorizam idioma (/pt ou /en), conta MT5/Deriv selecionada e layout do painel.',
        purposeEn: 'Remembers language (/pt or /en), active MT5/Deriv account, and sidebar layout.',
        retentionPt: 'Persistente até alteração',
        retentionEn: 'Persistent until changed',
    },
    {
        name: 'torex_attribution_v1 / torex_session_utms_v1',
        storage: 'localStorage / sessionStorage',
        category: 'attribution',
        purposePt: 'Registam parâmetros UTM, referência e fuso horário apenas quando autorizado.',
        purposeEn: 'Captures UTM/referral attribution and timezone only with explicit consent.',
        retentionPt: 'Até revogação ou limpeza',
        retentionEn: 'Until revoked or cleared',
    },
];

export const Cookies = () => {
    const { locale } = useLocale();
    const isEn = locale === 'en';

    usePageSeo({
        title: isEn
            ? 'Cookie & Storage Policy — Torex Journal'
            : 'Política de Cookies e Armazenamento — Torex Journal',
        description: isEn
            ? 'Manage cookie preferences and review Torex Journal first-party storage inventory aligned with GDPR and LGPD.'
            : 'Gerencie suas preferências de cookies e consulte o inventário completo de armazenamento local do Torex Journal.',
        keywords: 'torex journal cookies, cookie preferences, lgpd cookies, gdpr cookies',
        lang: isEn ? 'en' : 'pt',
        canonicalPath: '/cookies',
        ptPath: '/cookies',
        enPath: '/cookies',
    });

    const initial = getCookieConsent();
    const [preferences, setPreferences] = useState<boolean>(initial?.preferences ?? true);
    const [attribution, setAttribution] = useState<boolean>(initial?.attribution ?? true);
    const [savedNotice, setSavedNotice] = useState<string | null>(null);

    useEffect(() => {
        const sync = () => {
            const current = getCookieConsent();
            if (current) {
                setPreferences(current.preferences);
                setAttribution(current.attribution);
            }
        };
        window.addEventListener(COOKIE_CONSENT_EVENT, sync);
        return () => window.removeEventListener(COOKIE_CONSENT_EVENT, sync);
    }, []);

    const handleSave = () => {
        saveCookieConsent({ preferences, attribution });
        if (attribution) captureAttributionFromWindow();
        setSavedNotice(
            isEn
                ? 'Your cookie preferences have been saved.'
                : 'As suas preferências de cookies foram guardadas com sucesso.'
        );
    };

    const handleAcceptAll = () => {
        acceptAllCookies();
        captureAttributionFromWindow();
        setPreferences(true);
        setAttribution(true);
        setSavedNotice(
            isEn ? 'All cookie categories accepted.' : 'Todas as categorias de cookies foram aceites.'
        );
    };

    const handleEssentialOnly = () => {
        rejectNonEssentialCookies();
        setPreferences(false);
        setAttribution(false);
        setSavedNotice(
            isEn
                ? 'Only strictly necessary cookies remain active.'
                : 'Apenas os cookies estritamente necessários permanecem ativos.'
        );
    };

    const sections = isEn
        ? [
              { id: 'technologies', label: '1. Technologies We Use' },
              { id: 'preferences', label: '2. Manage Preferences' },
              { id: 'inventory', label: '3. Storage Inventory' },
              { id: 'browser', label: '4. Browser Controls' },
          ]
        : [
              { id: 'technologies', label: '1. Tecnologias Utilizadas' },
              { id: 'preferences', label: '2. Centro de Preferências' },
              { id: 'inventory', label: '3. Inventário Detalhado' },
              { id: 'browser', label: '4. Controlo no Navegador' },
          ];

    return (
        <LegalPageLayout
            category={isEn ? 'Transparency & Consent Controls' : 'Transparência & Consentimento'}
            title={isEn ? 'Cookie & Local Storage Policy' : 'Política de Cookies e Armazenamento'}
            subtitle={
                isEn
                    ? 'Inspect every first-party key stored by Torex Journal and toggle optional workspace or attribution preferences at any moment.'
                    : 'Consulte todas as chaves de armazenamento usadas pelo Torex Journal e ajuste suas preferências de consentimento em tempo real.'
            }
            lastUpdated={isEn ? 'Last Updated: December 15, 2026' : 'Última Atualização: 15 de Dezembro de 2026'}
            jurisdiction={isEn ? 'GDPR & LGPD Compliant' : 'Conformidade GDPR & LGPD'}
            sections={sections}
        >
            <section id="technologies" className="scroll-mt-28 space-y-2">
                <h2 className="text-lg font-bold text-fg">
                    {isEn ? '1. Technologies We Use' : '1. Que tecnologias utilizamos'}
                </h2>
                <p>
                    {isEn
                        ? 'Torex Journal uses strictly first-party cookies and browser storage (localStorage / sessionStorage) to keep your trading terminal authenticated, preserve selected MT5/Deriv accounts, and — only when authorized — measure onboarding attribution.'
                        : 'O Torex Journal utiliza cookies próprios (first-party) e armazenamento do navegador (localStorage / sessionStorage) para manter sua sessão autenticada com segurança, memorizar contas MT5/Deriv e — apenas mediante consentimento — medir a origem do onboarding.'}
                </p>
            </section>

            <section id="preferences" className="scroll-mt-28 rounded-2xl border border-emerald-500/25 bg-canvas/80 p-5 space-y-4">
                <div className="flex items-center gap-2.5">
                    <ShieldCheck className="h-5 w-5 text-emerald-400" />
                    <h2 className="text-lg font-bold text-fg">
                        {isEn ? '2. Manage Your Cookie Preferences' : '2. Centro de Preferências de Cookies'}
                    </h2>
                </div>
                <p className="text-xs text-fg-muted">
                    {isEn
                        ? 'Update preferences below at any time. Disabling attribution immediately clears local campaign tracking keys.'
                        : 'Ajuste suas preferências abaixo a qualquer momento. Desativar atribuição remove imediatamente os registos locais de campanha.'}
                </p>

                <div className="space-y-3">
                    <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-surface/60 p-4">
                        <div>
                            <div className="flex items-center gap-2 font-semibold text-fg text-xs sm:text-sm">
                                <Lock className="h-4 w-4 text-emerald-400" />
                                <span>{isEn ? 'Strictly Necessary' : 'Estritamente Necessários'}</span>
                            </div>
                            <p className="mt-1 text-xs text-fg-muted">
                                {isEn
                                    ? 'Required for login sessions, checkout continuity, and consent storage.'
                                    : 'Essenciais para autenticação, continuidade do checkout e gravação do consentimento.'}
                            </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300">
                            {isEn ? 'Always active' : 'Sempre ativo'}
                        </span>
                    </div>

                    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-line bg-surface/60 p-4 hover:border-line-strong">
                        <div>
                            <div className="flex items-center gap-2 font-semibold text-fg text-xs sm:text-sm">
                                <SlidersHorizontal className="h-4 w-4 text-sky-400" />
                                <span>{isEn ? 'Workspace Preferences' : 'Preferências de Workspace'}</span>
                            </div>
                            <p className="mt-1 text-xs text-fg-muted">
                                {isEn
                                    ? 'Remembers interface language (/pt or /en) and selected broker account.'
                                    : 'Memoriza idioma (/pt ou /en) e conta de trading ativa.'}
                            </p>
                        </div>
                        <input
                            type="checkbox"
                            checked={preferences}
                            onChange={(e) => setPreferences(e.target.checked)}
                            className="mt-1 h-4 w-4 accent-emerald-500"
                        />
                    </label>

                    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-line bg-surface/60 p-4 hover:border-line-strong">
                        <div>
                            <div className="flex items-center gap-2 font-semibold text-fg text-xs sm:text-sm">
                                <BarChart3 className="h-4 w-4 text-violet-400" />
                                <span>{isEn ? 'Campaign Attribution & Telemetry' : 'Atribuição & Telemetria'}</span>
                            </div>
                            <p className="mt-1 text-xs text-fg-muted">
                                {isEn
                                    ? 'Captures UTM/referral parameters and timezone during signup.'
                                    : 'Recolhe parâmetros UTM/origem e fuso horário durante o cadastro.'}
                            </p>
                        </div>
                        <input
                            type="checkbox"
                            checked={attribution}
                            onChange={(e) => setAttribution(e.target.checked)}
                            className="mt-1 h-4 w-4 accent-emerald-500"
                        />
                    </label>
                </div>

                {savedNotice && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{savedNotice}</span>
                    </div>
                )}

                <div className="flex flex-wrap gap-2.5 pt-1">
                    <button
                        type="button"
                        onClick={handleSave}
                        className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
                    >
                        {isEn ? 'Save preferences' : 'Guardar preferências'}
                    </button>
                    <button
                        type="button"
                        onClick={handleAcceptAll}
                        className="rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-fg hover:bg-surface-2 transition-colors cursor-pointer"
                    >
                        {isEn ? 'Accept all' : 'Aceitar todos'}
                    </button>
                    <button
                        type="button"
                        onClick={handleEssentialOnly}
                        className="rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-fg-muted hover:text-fg transition-colors cursor-pointer"
                    >
                        {isEn ? 'Essential only' : 'Apenas essenciais'}
                    </button>
                </div>
            </section>

            <section id="inventory" className="scroll-mt-28 space-y-3">
                <h2 className="text-lg font-bold text-fg">
                    {isEn ? '3. Detailed Cookie & Storage Inventory' : '3. Inventário Detalhado'}
                </h2>
                <div className="overflow-x-auto rounded-2xl border border-line">
                    <table className="w-full border-collapse text-left text-xs">
                        <thead className="bg-surface/80 text-fg">
                            <tr>
                                <th className="border-b border-line px-3.5 py-3 font-semibold">
                                    {isEn ? 'Key / Cookie' : 'Chave / Cookie'}
                                </th>
                                <th className="border-b border-line px-3.5 py-3 font-semibold">
                                    {isEn ? 'Mechanism' : 'Mecanismo'}
                                </th>
                                <th className="border-b border-line px-3.5 py-3 font-semibold">
                                    {isEn ? 'Purpose' : 'Finalidade'}
                                </th>
                                <th className="border-b border-line px-3.5 py-3 font-semibold">
                                    {isEn ? 'Retention' : 'Retenção'}
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                            {INVENTORY.map((item) => (
                                <tr key={item.name} className="bg-canvas/40">
                                    <td className="px-3.5 py-3 font-mono text-[11px] font-semibold text-emerald-300">
                                        {item.name}
                                    </td>
                                    <td className="px-3.5 py-3 text-fg-muted">{item.storage}</td>
                                    <td className="px-3.5 py-3 text-fg/85">
                                        {isEn ? item.purposeEn : item.purposePt}
                                    </td>
                                    <td className="px-3.5 py-3 text-fg-subtle">
                                        {isEn ? item.retentionEn : item.retentionPt}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <section id="browser" className="scroll-mt-28 space-y-2">
                <h2 className="text-lg font-bold text-fg">
                    {isEn ? '4. Browser Controls & Contact' : '4. Controlo no Navegador & Contacto'}
                </h2>
                <p>
                    {isEn
                        ? 'You can clear or restrict browser storage anytime via Chrome, Safari, Edge, or Firefox privacy preferences. Disabling strictly necessary storage prevents authenticated workspace access. Questions may be sent to info@torexjournal.com.'
                        : 'Você pode apagar ou restringir cookies e armazenamento local nas definições do seu navegador. Desativar chaves estritamente necessárias impede o acesso autenticado ao terminal. Dúvidas: info@torexjournal.com.'}
                </p>
            </section>
        </LegalPageLayout>
    );
};
