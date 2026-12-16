import { lazy, Suspense } from 'react';
import { ArrowRight, Globe2, Mail, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LandingNavbar } from '../components/landing/LandingNavbar';
import { HeroSection } from '../components/landing/HeroSection';
import { type LandingLocale } from '../components/landing/content';
import { useLocale } from '../context/LocaleContext';
import { usePageSeo } from '../lib/seo';
import { TOREX_COMPANY_INFO, TOREX_SOLUTIONS } from './solutions/solutionsData';

// Lazy-load below-the-fold sections & English landing so initial / paint & LCP remain ultra-fast
const LandingEn = lazy(() =>
    import('./LandingEn').then((m) => ({ default: m.LandingEn })),
);
const PlatformShowcase = lazy(() =>
    import('../components/landing/PlatformShowcase').then((m) => ({
        default: m.PlatformShowcase,
    })),
);
const FeaturesGrid = lazy(() =>
    import('../components/landing/FeaturesGrid').then((m) => ({
        default: m.FeaturesGrid,
    })),
);
const ChecklistCta = lazy(() =>
    import('../components/landing/ChecklistCta').then((m) => ({
        default: m.ChecklistCta,
    })),
);
const AwardsSection = lazy(() =>
    import('../components/landing/AwardsSection').then((m) => ({
        default: m.AwardsSection,
    })),
);
const LandingFooter = lazy(() =>
    import('../components/landing/LandingFooter').then((m) => ({
        default: m.LandingFooter,
    })),
);
const CookieConsentBanner = lazy(() =>
    import('../components/legal/CookieConsentBanner').then((m) => ({
        default: m.CookieConsentBanner,
    })),
);

const PtSectionFallback = ({ minHeight }: { minHeight: string }) => (
    <div aria-hidden="true" className="w-full bg-canvas" style={{ minHeight }} />
);

/**
 * Public marketing entry:
 * - `/` and `/pt` (`locale === 'pt'`) render the Portuguese landing page.
 * - `/en` (`locale === 'en'` via `LocaleRouter` basename or explicit prop) renders `LandingEn`.
 */
export const Landing = ({ locale: propLocale }: { locale?: LandingLocale }) => {
    const { locale: contextLocale } = useLocale();
    const locale: LandingLocale = propLocale || contextLocale;
    const isPtActive = locale !== 'en';

    usePageSeo({
        title: isPtActive
            ? 'Torex Journal — Diário de Trading com IA, Backtesting & Sincronização MT5/Deriv'
            : 'TOREX JOURNAL — Master Your Trading. Command Your Edge.',
        description: isPtActive
            ? 'Plataforma institucional de diário de trading automatizado, backtesting com replay de mercado, Torex AI anti-tilt e sincronização com MT5, Deriv e +80 corretoras no mundo inteiro.'
            : 'Torex Journal transforms your MT5, Deriv, and Prop Firm trades into actionable AI intelligence, realistic market replay, and autonomous risk guardrails.',
        keywords:
            'torex journal, diario de trading automatico, melhor diario de trading, backtesting forex, market replay trading, sincronizacao mt5, diario deriv, corretoras mt5, gestao de risco prop firm, calculadora de lote forex, torex ai anti-tilt, maputo mocambique',
        lang: isPtActive ? 'pt' : 'en',
        canonicalPath: isPtActive ? '/' : '/en',
        ptPath: '/pt',
        enPath: '/en',
        ogImage: '/assets/seo/torex-ai-spotlight.jpg',
    });

    if (locale === 'en') {
        return (
            <Suspense fallback={<div className="min-h-screen bg-[#02040A]" />}>
                <LandingEn />
            </Suspense>
        );
    }

    return (
        <div className="theme-dark flex min-h-screen flex-col overflow-x-hidden bg-canvas font-sans text-fg selection:bg-accent/25">
            <div
                aria-hidden
                className="pointer-events-none fixed inset-0 z-0 opacity-[0.025]"
                style={{
                    backgroundImage:
                        'radial-gradient(rgba(255, 255, 255, 0.4) 1px, transparent 1px)',
                    backgroundSize: '28px 28px',
                }}
            />
            <LandingNavbar locale="pt" />
            <main className="flex flex-1 flex-col">
                <HeroSection locale="pt" />

                <div style={{ contentVisibility: 'auto', containIntrinsicSize: '1px 680px' }}>
                    <Suspense fallback={<PtSectionFallback minHeight="540px" />}>
                        <PlatformShowcase locale="pt" />
                    </Suspense>
                </div>

                <div style={{ contentVisibility: 'auto', containIntrinsicSize: '1px 760px' }}>
                    <Suspense fallback={<PtSectionFallback minHeight="620px" />}>
                        <FeaturesGrid locale="pt" />
                    </Suspense>
                </div>

                {/* Crawlable Solutions Hub Strip for Global Search Engines & Visitors */}
                <section
                    id="solucoes-torex"
                    aria-labelledby="solucoes-strip-heading"
                    className="relative z-10 mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 lg:px-8"
                    style={{ contentVisibility: 'auto', containIntrinsicSize: '1px 420px' }}
                >
                    <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <span className="text-[11px] font-bold uppercase tracking-widest text-accent-fg">
                                Ecossistema Especializado
                            </span>
                            <h2
                                id="solucoes-strip-heading"
                                className="mt-1 text-2xl font-bold tracking-tight text-fg sm:text-3xl"
                            >
                                Páginas dedicadas para cada solução Torex Journal
                            </h2>
                        </div>
                        <Link
                            to="/solucoes"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-fg hover:underline"
                        >
                            Ver todas as soluções
                            <ArrowRight size={14} aria-hidden />
                        </Link>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                        {TOREX_SOLUTIONS.map((sol) => {
                            const Icon = sol.icon;
                            return (
                                <Link
                                    key={sol.slug}
                                    to={sol.ptPath}
                                    className="group rounded-2xl border border-line bg-surface/80 p-5 transition-all hover:border-accent/50 hover:bg-surface"
                                >
                                    <Icon
                                        size={20}
                                        className={`${sol.accentColor} mb-3`}
                                        aria-hidden
                                    />
                                    <h3 className="text-sm font-bold text-fg group-hover:text-accent-fg transition-colors">
                                        {sol.pt.shortTitle}
                                    </h3>
                                    <p className="mt-1.5 text-xs leading-relaxed text-fg-muted line-clamp-3">
                                        {sol.pt.subtitle}
                                    </p>
                                </Link>
                            );
                        })}
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface/60 px-5 py-3.5 text-xs text-fg-muted">
                        <div className="flex flex-wrap items-center gap-4">
                            <span className="inline-flex items-center gap-1.5">
                                <MapPin size={14} className="text-accent-fg" aria-hidden />
                                {TOREX_COMPANY_INFO.headquarters.pt}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <Globe2 size={14} className="text-sky-400" aria-hidden />
                                Moçambique · Brasil · Portugal · Global
                            </span>
                            <a
                                href={`mailto:${TOREX_COMPANY_INFO.email}`}
                                className="inline-flex items-center gap-1.5 font-semibold text-accent-fg hover:underline"
                            >
                                <Mail size={14} aria-hidden />
                                {TOREX_COMPANY_INFO.email}
                            </a>
                        </div>
                        <Link
                            to="/contato"
                            className="font-bold text-fg hover:text-accent-fg transition-colors"
                        >
                            Contacto &amp; Localização →
                        </Link>
                    </div>
                </section>

                <div style={{ contentVisibility: 'auto', containIntrinsicSize: '1px 520px' }}>
                    <Suspense fallback={<PtSectionFallback minHeight="420px" />}>
                        <ChecklistCta locale="pt" />
                    </Suspense>
                </div>

                <div style={{ contentVisibility: 'auto', containIntrinsicSize: '1px 560px' }}>
                    <Suspense fallback={<PtSectionFallback minHeight="460px" />}>
                        <AwardsSection locale="pt" />
                    </Suspense>
                </div>
            </main>

            <Suspense fallback={<PtSectionFallback minHeight="260px" />}>
                <LandingFooter locale="pt" />
            </Suspense>
            <Suspense fallback={null}>
                <CookieConsentBanner locale="pt" />
            </Suspense>
        </div>
    );
};
