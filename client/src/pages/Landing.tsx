import { lazy, Suspense } from 'react';
import {
    ArrowRight,
    CheckCircle2,
    Globe2,
    History,
    Layers,
    Mail,
    MapPin,
    Sparkles,
    GraduationCap,
} from 'lucide-react';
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
    <div aria-hidden="true" className="w-full bg-[#02040A]" style={{ minHeight }} />
);

const SUPPORTED_BROKERS_STRIP = [
    'MetaTrader 5',
    'Deriv API',
    'Exness',
    'FTMO',
    'FundedNext',
    'IC Markets',
    'XM',
    'Pepperstone',
    'HFM',
    'CSV / Excel',
];

const PT_SPOTLIGHT_CARDS = [
    {
        eyebrow: 'TOREX AI · INTELIGÊNCIA COMPORTAMENTAL',
        title: 'Diagnósticos de IA após cada operação importada',
        description:
            'A Torex AI analisa automaticamente o seu histórico e o preenchimento do Diário, identifica tilt, overtrading e aponta onde está o seu melhor edge.',
        bullets: [
            'Insights automáticos no Dashboard pós-importação',
            'Correlação entre disciplina no Diário e Win Rate',
            'Assistente conversacional sobre os seus dados reais',
        ],
        image: '/assets/seo/torex-ai-spotlight.jpg',
        alt: 'Torex AI analisando métricas e comportamento de trading',
        href: '/solucoes/torex-ai',
        cta: 'Explorar Torex AI',
        icon: Sparkles,
        accent: 'text-emerald-400',
    },
    {
        eyebrow: 'BACKTESTING & MARKET REPLAY',
        title: 'Valide estratégias antes de arriscar capital real',
        description:
            'Reproduza velas históricas em múltiplos timeframes, simule ordens Market/Limit/Stop com SL e TP reais e meça a expectativa matemática do seu setup.',
        bullets: [
            'Simulação realista em Forex, Ouro (XAUUSD) e Cripto',
            'Estatísticas completas de Drawdown, R-Múltiplo e Payoff',
            'Sessões salvas na nuvem com registo de hipóteses',
        ],
        image: '/assets/seo/torex-backtesting-replay.jpg',
        alt: 'Estação de Backtesting e Market Replay do Torex Journal',
        href: '/solucoes/backtesting',
        cta: 'Ver Backtesting Lab',
        icon: History,
        accent: 'text-sky-400',
    },
    {
        eyebrow: 'CONECTIVIDADE GLOBAL',
        title: 'Sincronização automática com +500 servidores MT5 e Deriv',
        description:
            'Esqueça planilhas manuais. Ligue a sua conta uma única vez via MT5 Cloud, Expert Advisor ou Deriv API e receba métricas atualizadas automaticamente.',
        bullets: [
            'Suporte nativo a contas Live, Demo e Prop Firms',
            'Telemetria em tempo real e proteção contra duplicados',
            'Visão consolidada para gerir múltiplas contas',
        ],
        image: '/assets/seo/torex-brokers-sync.jpg',
        alt: 'Rede de sincronização automática MT5 e Deriv no Torex Journal',
        href: '/corretoras',
        cta: 'Ver corretoras suportadas',
        icon: Layers,
        accent: 'text-teal-400',
    },
    {
        eyebrow: 'UNIVERSIDADE TOREX & FERRAMENTAS',
        title: 'Formação estruturada e calculadoras gratuitas de risco',
        description:
            'Aprenda do básico ao avançado com playbooks claros, gestão de risco institucional e calculadoras de lote e recuperação de drawdown.',
        bullets: [
            'Trilhas práticas de mercado, psicologia e execução',
            'Calculadora de tamanho de posição e risco/retorno',
            'Comunidade disciplinada de traders em crescimento',
        ],
        image: '/assets/seo/torex-university-academy.jpg',
        alt: 'Universidade Torex Journal e recursos educacionais de trading',
        href: '/universidade',
        cta: 'Aceder à Universidade',
        icon: GraduationCap,
        accent: 'text-amber-400',
    },
];

/**
 * Public marketing entry:
 * - `/` and `/pt` (`locale === 'pt'`) render the upgraded Portuguese landing page.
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
            ? 'Plataforma institucional de diário de trading automatizado, backtesting com replay de mercado, Torex AI anti-tilt e sincronização com MT5, Deriv e +500 servidores no mundo inteiro.'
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
        <div className="theme-dark flex min-h-screen flex-col overflow-x-hidden bg-[#02040A] font-sans text-fg selection:bg-accent/25">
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

                {/* Brokers & Integrations Trust Strip */}
                <section
                    aria-label="Corretoras e integrações suportadas"
                    className="relative z-10 border-y border-white/10 bg-[#060A13]/90 py-6"
                >
                    <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:px-6 lg:flex-row lg:px-8">
                        <div className="text-center lg:text-left">
                            <p className="text-[10.5px] font-bold uppercase tracking-widest text-emerald-400">
                                Integração Direta &amp; Multi-Corretora
                            </p>
                            <p className="mt-0.5 text-xs text-slate-400">
                                Compatível com +500 servidores MT5, Deriv e principais Prop Firms
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                            {SUPPORTED_BROKERS_STRIP.map((broker) => (
                                <span
                                    key={broker}
                                    className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-slate-200"
                                >
                                    {broker}
                                </span>
                            ))}
                            <Link
                                to="/corretoras"
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-500/20"
                            >
                                Ver todas
                                <ArrowRight size={12} aria-hidden />
                            </Link>
                        </div>
                    </div>
                </section>

                {/* Interactive Platform Modules Preview */}
                <div style={{ contentVisibility: 'auto', containIntrinsicSize: '1px 680px' }}>
                    <Suspense fallback={<PtSectionFallback minHeight="540px" />}>
                        <PlatformShowcase locale="pt" />
                    </Suspense>
                </div>

                {/* Visual Spotlight Bento — Real Product Pillars with SEO Assets */}
                <section
                    aria-labelledby="pilares-visuais-heading"
                    className="relative z-10 mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
                    style={{ contentVisibility: 'auto', containIntrinsicSize: '1px 960px' }}
                >
                    <div className="mx-auto mb-12 max-w-3xl text-center">
                        <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
                            Arquitetura Institucional
                        </span>
                        <h2
                            id="pilares-visuais-heading"
                            className="mt-2 text-3xl font-extrabold tracking-tight text-fg sm:text-4xl"
                        >
                            IA, Replay de Mercado e Automação num só painel
                        </h2>
                        <p className="mt-3 text-sm leading-relaxed text-fg-muted sm:text-base">
                            Cada módulo foi desenhado para eliminar decisões impulsivas e transformar o seu histórico em vantagem estatística real.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        {PT_SPOTLIGHT_CARDS.map((card) => {
                            const Icon = card.icon;
                            return (
                                <article
                                    key={card.title}
                                    className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#080D18] transition-all hover:border-emerald-500/35"
                                >
                                    <div className="relative h-52 overflow-hidden border-b border-white/10 bg-[#04070E]">
                                        <img
                                            src={card.image}
                                            alt={card.alt}
                                            loading="lazy"
                                            decoding="async"
                                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                                        />
                                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080D18] via-transparent to-transparent" />
                                    </div>
                                    <div className="flex flex-1 flex-col justify-between p-6">
                                        <div>
                                            <div className={`inline-flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-widest ${card.accent}`}>
                                                <Icon size={13} aria-hidden />
                                                <span>{card.eyebrow}</span>
                                            </div>
                                            <h3 className="mt-2 text-xl font-bold tracking-tight text-white">
                                                {card.title}
                                            </h3>
                                            <p className="mt-2 text-sm leading-relaxed text-slate-400">
                                                {card.description}
                                            </p>
                                            <ul className="mt-4 space-y-2">
                                                {card.bullets.map((b) => (
                                                    <li
                                                        key={b}
                                                        className="flex items-start gap-2 text-xs text-slate-300"
                                                    >
                                                        <CheckCircle2
                                                            size={14}
                                                            className="mt-0.5 shrink-0 text-emerald-400"
                                                            aria-hidden
                                                        />
                                                        <span>{b}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>

                                        <div className="mt-6 border-t border-white/10 pt-4">
                                            <Link
                                                to={card.href}
                                                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 transition-colors hover:text-emerald-300"
                                            >
                                                <span>{card.cta}</span>
                                                <ArrowRight size={14} aria-hidden />
                                            </Link>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </section>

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
                                    <h3 className="text-sm font-bold text-fg transition-colors group-hover:text-accent-fg">
                                        {sol.pt.shortTitle}
                                    </h3>
                                    <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-fg-muted">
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
                            className="font-bold text-fg transition-colors hover:text-accent-fg"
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
