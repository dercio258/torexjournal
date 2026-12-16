import React from 'react';
import { ChevronRight, Home } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LandingNavbar } from '../../components/landing/LandingNavbar';
import { LandingFooter } from '../../components/landing/LandingFooter';
import { LandingEnNavbar } from '../../components/landing-en/LandingEnNavbar';
import { LandingEnFooter } from '../../components/landing-en/LandingEnFooter';
import { CookieConsentBanner } from '../../components/legal/CookieConsentBanner';
import type { LandingLocale } from '../../components/landing/content';

interface BreadcrumbItem {
    label: string;
    href?: string;
}

interface SolutionPublicLayoutProps {
    locale: LandingLocale;
    breadcrumbs: BreadcrumbItem[];
    children: React.ReactNode;
}

export const SolutionPublicLayout: React.FC<SolutionPublicLayoutProps> = ({
    locale,
    breadcrumbs,
    children,
}) => {
    const isEn = locale === 'en';
    const homeHref = isEn ? '/en' : '/';

    return (
        <div className="theme-dark flex min-h-screen flex-col overflow-x-clip bg-[#02040A] font-sans text-fg selection:bg-accent/25">
            {isEn ? <LandingEnNavbar /> : <LandingNavbar locale="pt" />}

            <main className="flex-1 pt-24 pb-16 sm:pt-28">
                <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                    <nav aria-label="Breadcrumb" className="mb-8">
                        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
                            <li>
                                <Link
                                    to={homeHref}
                                    className="inline-flex items-center gap-1 hover:text-accent-fg transition-colors"
                                >
                                    <Home size={13} aria-hidden />
                                    <span>{isEn ? 'Home' : 'Início'}</span>
                                </Link>
                            </li>
                            {breadcrumbs.map((bc, idx) => (
                                <li key={`${bc.label}-${idx}`} className="inline-flex items-center gap-1.5">
                                    <ChevronRight size={13} aria-hidden className="text-slate-600" />
                                    {bc.href ? (
                                        <Link
                                            to={bc.href}
                                            className="hover:text-accent-fg transition-colors"
                                        >
                                            {bc.label}
                                        </Link>
                                    ) : (
                                        <span className="font-semibold text-fg">{bc.label}</span>
                                    )}
                                </li>
                            ))}
                        </ol>
                    </nav>

                    {children}
                </div>
            </main>

            {isEn ? <LandingEnFooter /> : <LandingFooter locale="pt" />}
            <CookieConsentBanner locale={locale} />
        </div>
    );
};
