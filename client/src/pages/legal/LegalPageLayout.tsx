import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
    AlertTriangle,
    ArrowUpRight,
    Cookie,
    FileText,
    Mail,
    RefreshCcw,
    Scale,
    Shield,
} from 'lucide-react';
import { SolutionPublicLayout } from '../solutions/SolutionPublicLayout';
import { TOREX_COMPANY_INFO } from '../solutions/solutionsData';
import { useLocale } from '../../context/LocaleContext';
import { cn } from '../../lib/cn';

export interface LegalSectionTocItem {
    id: string;
    label: string;
}

interface LegalPageLayoutProps {
    category: string;
    title: string;
    subtitle: string;
    lastUpdated: string;
    jurisdiction: string;
    sections?: LegalSectionTocItem[];
    children: React.ReactNode;
}

export const LegalPageLayout: React.FC<LegalPageLayoutProps> = ({
    category,
    title,
    subtitle,
    lastUpdated,
    jurisdiction,
    sections = [],
    children,
}) => {
    const { locale } = useLocale();
    const isEn = locale === 'en';
    const { pathname } = useLocation();

    const navDocs = [
        {
            to: '/legal',
            label: isEn ? 'Legal Center Overview' : 'Visão Geral Legal',
            icon: Scale,
        },
        {
            to: '/privacy',
            label: isEn ? 'Privacy Policy' : 'Política de Privacidade',
            icon: Shield,
        },
        {
            to: '/refund-policy',
            label: isEn ? 'Refund Policy' : 'Política de Reembolso',
            icon: RefreshCcw,
        },
        {
            to: '/cookies',
            label: isEn ? 'Cookie Policy' : 'Política de Cookies',
            icon: Cookie,
        },
        {
            to: '/terms',
            label: isEn ? 'Terms of Service' : 'Termos de Uso',
            icon: FileText,
        },
        {
            to: '/risk-disclosure',
            label: isEn ? 'Risk Disclosure' : 'Aviso de Risco',
            icon: AlertTriangle,
        },
    ];

    const breadcrumbs =
        pathname === '/legal'
            ? [{ label: isEn ? 'Legal Center' : 'Central Legal' }]
            : [
                  { label: isEn ? 'Legal Center' : 'Central Legal', href: '/legal' },
                  { label: title },
              ];

    return (
        <SolutionPublicLayout locale={isEn ? 'en' : 'pt'} breadcrumbs={breadcrumbs}>
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                {/* Left Sticky Document Directory */}
                <aside className="lg:col-span-3">
                    <div className="lg:sticky lg:top-28 space-y-5">
                        <div className="rounded-2xl border border-line bg-surface/70 p-4 backdrop-blur-md">
                            <div className="mb-3 px-2 text-[10px] font-extrabold uppercase tracking-widest text-accent-fg">
                                {isEn ? 'Compliance Directory' : 'Documentos Legais'}
                            </div>
                            <nav aria-label={isEn ? 'Legal documents' : 'Documentos legais'} className="space-y-1">
                                {navDocs.map((doc) => {
                                    const Icon = doc.icon;
                                    const active = pathname === doc.to;
                                    return (
                                        <Link
                                            key={doc.to}
                                            to={doc.to}
                                            className={cn(
                                                'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors',
                                                active
                                                    ? 'border border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                                                    : 'text-fg-muted hover:bg-white/5 hover:text-fg'
                                            )}
                                        >
                                            <Icon size={14} className="shrink-0" aria-hidden />
                                            <span>{doc.label}</span>
                                        </Link>
                                    );
                                })}
                            </nav>
                        </div>

                        <div className="rounded-2xl border border-line bg-surface/50 p-4 text-xs space-y-2.5">
                            <div className="font-bold text-fg">
                                {isEn ? 'Data Protection & Billing Desk' : 'Privacidade, DPO & Faturamento'}
                            </div>
                            <p className="text-fg-muted leading-relaxed">
                                {isEn
                                    ? 'Need a copy of your workspace data, deletion request, or 7-day refund assistance?'
                                    : 'Precisa de exportação de dados, solicitação LGPD/GDPR ou apoio com reembolso em até 7 dias?'}
                            </p>
                            <a
                                href={`mailto:${TOREX_COMPANY_INFO.email}`}
                                className="inline-flex items-center gap-1.5 font-semibold text-accent-fg hover:underline"
                            >
                                <Mail size={13} aria-hidden />
                                <span>{TOREX_COMPANY_INFO.email}</span>
                            </a>
                            <Link
                                to={isEn ? '/contact' : '/contato'}
                                className="inline-flex items-center gap-1 font-bold text-fg hover:text-accent-fg transition-colors"
                            >
                                <span>{isEn ? 'Open Contact Desk' : 'Abrir Canal de Contacto'}</span>
                                <ArrowUpRight size={13} aria-hidden />
                            </Link>
                        </div>
                    </div>
                </aside>

                {/* Center Structured Legal Document */}
                <article
                    className={cn(
                        'space-y-8',
                        sections.length > 0 ? 'lg:col-span-6 xl:col-span-6' : 'lg:col-span-9'
                    )}
                >
                    <header className="rounded-3xl border border-line bg-surface/75 p-6 sm:p-8 shadow-panel">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest text-emerald-300">
                            {category}
                        </span>
                        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-fg sm:text-4xl">
                            {title}
                        </h1>
                        <p className="mt-3 text-sm leading-relaxed text-fg-muted sm:text-base">
                            {subtitle}
                        </p>
                        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-4 text-[11px] font-semibold text-fg-subtle">
                            <span>{lastUpdated}</span>
                            <span>{jurisdiction}</span>
                        </div>
                    </header>

                    <div className="space-y-6 rounded-3xl border border-line bg-surface/55 p-6 sm:p-8 text-sm sm:text-base leading-relaxed text-fg/85">
                        {children}
                    </div>
                </article>

                {/* Right Sticky On-This-Page TOC */}
                {sections.length > 0 && (
                    <aside className="hidden lg:block lg:col-span-3">
                        <div className="lg:sticky lg:top-28 rounded-2xl border border-line bg-surface/60 p-4">
                            <div className="mb-3 text-[10px] font-extrabold uppercase tracking-widest text-fg-subtle">
                                {isEn ? 'On This Page' : 'Nesta Página'}
                            </div>
                            <ul className="space-y-1.5 text-xs">
                                {sections.map((sec) => (
                                    <li key={sec.id}>
                                        <a
                                            href={`#${sec.id}`}
                                            className="block rounded-lg px-2.5 py-1.5 text-fg-muted transition-colors hover:bg-white/5 hover:text-accent-fg"
                                        >
                                            {sec.label}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </aside>
                )}
            </div>
        </SolutionPublicLayout>
    );
};
