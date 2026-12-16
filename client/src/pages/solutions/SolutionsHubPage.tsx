import { ArrowRight, Globe2, Mail, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePageSeo } from '../../lib/seo';
import { buttonVariants } from '../../components/ui/Button';
import { SolutionPublicLayout } from './SolutionPublicLayout';
import { TOREX_COMPANY_INFO, TOREX_SOLUTIONS } from './solutionsData';

export const SolutionsHubPage = ({ locale = 'pt' }: { locale?: 'pt' | 'en' }) => {
    const isEn = locale === 'en';

    usePageSeo({
        title: isEn
            ? 'Trading Solutions: Backtesting, AI & Automated Journal — Torex Journal'
            : 'Soluções de Trading: Backtesting, IA & Diário Automatizado — Torex Journal',
        description: isEn
            ? 'Explore all Torex Journal institutional modules: Market Replay Backtesting, Torex AI Behavioral Guardrails, Automated Trading Journal, MT5/Deriv Sync & Prop Risk Analytics.'
            : 'Conheça todas as soluções do Torex Journal: Backtesting & Replay de Mercado, Torex AI Anti-Tilt, Diário Automatizado, Sincronização MT5/Deriv e Gestão de Risco.',
        keywords: isEn
            ? 'torex journal solutions, trading journal, market replay backtesting, trading ai, mt5 broker sync, prop firm risk'
            : 'solucoes torex journal, diario de trading, backtesting replay, torex ai, sincronizacao mt5 deriv, gestao de risco',
        lang: locale,
        canonicalPath: isEn ? '/solutions' : '/solucoes',
        ptPath: '/solucoes',
        enPath: '/solutions',
        structuredData: {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: isEn ? 'Torex Journal Trading Solutions' : 'Soluções Torex Journal',
            url: `https://torexjournal.com${isEn ? '/solutions' : '/solucoes'}`,
            description: isEn
                ? 'Complete suite of quantitative trading analytics, AI guardrails, backtesting replay, and multi-broker sync.'
                : 'Conjunto completo de diário automatizado, backtesting com replay, IA comportamental e sincronização multi-corretora.',
            inLanguage: isEn ? 'en' : 'pt',
        },
    });

    return (
        <SolutionPublicLayout
            locale={locale}
            breadcrumbs={[{ label: isEn ? 'Solutions' : 'Soluções' }]}
        >
            {/* Hero */}
            <header className="max-w-3xl space-y-4 pb-12">
                <span className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-accent-fg">
                    {isEn ? 'Institutional Platform Architecture' : 'Arquitetura Completa da Plataforma'}
                </span>
                <h1 className="text-3xl font-extrabold tracking-tight text-fg sm:text-5xl">
                    {isEn
                        ? 'Every tool required to build disciplined trading edge'
                        : 'Todas as soluções para operar com consistência e dados reais'}
                </h1>
                <p className="text-base leading-relaxed text-fg-muted sm:text-lg">
                    {isEn
                        ? 'From historical Market Replay backtesting and MT5/Deriv live sync to PyTorch AI anti-tilt guardrails — engineered for global traders.'
                        : 'Do Backtesting vela a vela e sincronização MT5/Deriv até guardrails comportamentais de IA anti-Tilt — desenvolvido em Moçambique para traders em todo o mundo.'}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Link
                        to="/register"
                        className={buttonVariants({ variant: 'brand', size: 'lg', pill: true })}
                    >
                        {isEn ? 'Start Free Account' : 'Criar Conta Gratuita'}
                        <ArrowRight size={16} aria-hidden />
                    </Link>
                    <Link
                        to={isEn ? '/contact' : '/contato'}
                        className={buttonVariants({ variant: 'outline', size: 'lg', pill: true })}
                    >
                        {isEn ? 'Location & Support' : 'Contacto & Localização'}
                    </Link>
                </div>
            </header>

            {/* Solutions Grid */}
            <section aria-label={isEn ? 'Solutions catalog' : 'Catálogo de soluções'} className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {TOREX_SOLUTIONS.map((item) => {
                    const Icon = item.icon;
                    const copy = isEn ? item.en : item.pt;
                    const href = isEn ? item.enPath : item.ptPath;
                    return (
                        <article
                            key={item.slug}
                            className="group flex flex-col justify-between rounded-2xl border border-line bg-surface/80 p-6 transition-all hover:border-accent/50 hover:bg-surface"
                        >
                            <div className="space-y-4">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-line-strong bg-canvas-subtle">
                                        <Icon className={item.accentColor} size={22} aria-hidden />
                                    </div>
                                    <span className="rounded-full border border-line px-2.5 py-0.5 text-[10.5px] font-semibold text-fg-subtle">
                                        {copy.badge}
                                    </span>
                                </div>
                                <h2 className="text-lg font-bold text-fg group-hover:text-accent-fg transition-colors">
                                    {copy.title}
                                </h2>
                                <p className="text-sm leading-relaxed text-fg-muted">
                                    {copy.subtitle}
                                </p>
                            </div>

                            <div className="mt-6 pt-4 border-t border-line/70 flex items-center justify-between">
                                <Link
                                    to={href}
                                    className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-fg hover:underline"
                                >
                                    {isEn ? 'Explore module details' : 'Explorar solução completa'}
                                    <ArrowRight size={14} aria-hidden />
                                </Link>
                            </div>
                        </article>
                    );
                })}
            </section>

            {/* Global Reach & Location Banner */}
            <section className="mt-14 rounded-3xl border border-line-strong bg-gradient-to-br from-surface via-surface to-accent/10 p-6 sm:p-8">
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    <div className="flex items-start gap-3">
                        <MapPin className="mt-0.5 shrink-0 text-accent-fg" size={20} />
                        <div>
                            <h3 className="text-sm font-bold text-fg">
                                {isEn ? 'Headquarters' : 'Sede & Base Operacional'}
                            </h3>
                            <p className="mt-1 text-xs leading-relaxed text-fg-muted">
                                {isEn ? TOREX_COMPANY_INFO.headquarters.en : TOREX_COMPANY_INFO.headquarters.pt}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-start gap-3">
                        <Globe2 className="mt-0.5 shrink-0 text-sky-400" size={20} />
                        <div>
                            <h3 className="text-sm font-bold text-fg">
                                {isEn ? 'Global Coverage' : 'Alcance Mundial'}
                            </h3>
                            <p className="mt-1 text-xs leading-relaxed text-fg-muted">
                                {isEn ? TOREX_COMPANY_INFO.regions.en : TOREX_COMPANY_INFO.regions.pt}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-start gap-3">
                        <Mail className="mt-0.5 shrink-0 text-emerald-400" size={20} />
                        <div>
                            <h3 className="text-sm font-bold text-fg">
                                {isEn ? 'Direct Support' : 'Contacto Oficial'}
                            </h3>
                            <a
                                href={`mailto:${TOREX_COMPANY_INFO.email}`}
                                className="mt-1 block text-xs font-semibold text-accent-fg hover:underline"
                            >
                                {TOREX_COMPANY_INFO.email}
                            </a>
                            <p className="mt-0.5 text-[11px] text-fg-subtle">
                                {isEn ? TOREX_COMPANY_INFO.supportHours.en : TOREX_COMPANY_INFO.supportHours.pt}
                            </p>
                        </div>
                    </div>
                </div>
            </section>
        </SolutionPublicLayout>
    );
};
