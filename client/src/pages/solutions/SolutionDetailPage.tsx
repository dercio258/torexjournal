import { ArrowRight, CheckCircle2, HelpCircle } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { usePageSeo } from '../../lib/seo';
import { buttonVariants } from '../../components/ui/Button';
import { SolutionPublicLayout } from './SolutionPublicLayout';
import { TOREX_SOLUTIONS, resolveSolutionSlug } from './solutionsData';

export const SolutionDetailPage = ({ locale = 'pt' }: { locale?: 'pt' | 'en' }) => {
    const isEn = locale === 'en';
    const { slug } = useParams<{ slug: string }>();
    const canonicalSlug = resolveSolutionSlug(slug);
    const solution = TOREX_SOLUTIONS.find((s) => s.slug === canonicalSlug);

    if (!solution) {
        return <Navigate to={isEn ? '/solutions' : '/solucoes'} replace />;
    }

    const copy = isEn ? solution.en : solution.pt;
    const hubPath = isEn ? '/solutions' : '/solucoes';
    const canonicalPath = isEn ? solution.enPath : solution.ptPath;
    const Icon = solution.icon;
    const siblingSolutions = TOREX_SOLUTIONS.filter((s) => s.slug !== solution.slug);

    const heroImageBySlug: Record<string, string> = {
        backtesting: '/assets/seo/torex-backtesting-replay.jpg',
        'torex-ai': '/assets/seo/torex-ai-spotlight.jpg',
        'diario-de-trading': '/assets/seo/torex-university-academy.jpg',
        'sincronizacao-mt5': '/assets/seo/torex-brokers-sync.jpg',
        'gestao-de-risco': '/assets/seo/torex-backtesting-replay.jpg',
    };
    const heroImage = heroImageBySlug[solution.slug] || '/assets/seo/torex-ai-spotlight.jpg';

    usePageSeo({
        title: copy.seoTitle,
        description: copy.seoDescription,
        keywords: copy.keywords,
        lang: locale,
        canonicalPath,
        ptPath: solution.ptPath,
        enPath: solution.enPath,
        ogImage: heroImage,
        structuredData: {
            '@context': 'https://schema.org',
            '@graph': [
                {
                    '@type': 'BreadcrumbList',
                    itemListElement: [
                        {
                            '@type': 'ListItem',
                            position: 1,
                            name: isEn ? 'Home' : 'Início',
                            item: `https://torexjournal.com${isEn ? '/en' : '/'}`,
                        },
                        {
                            '@type': 'ListItem',
                            position: 2,
                            name: isEn ? 'Solutions' : 'Soluções',
                            item: `https://torexjournal.com${hubPath}`,
                        },
                        {
                            '@type': 'ListItem',
                            position: 3,
                            name: copy.shortTitle,
                            item: `https://torexjournal.com${canonicalPath}`,
                        },
                    ],
                },
                {
                    '@type': 'SoftwareApplication',
                    name: `Torex Journal — ${copy.shortTitle}`,
                    applicationCategory: 'FinanceApplication',
                    operatingSystem: 'Web, Android, iOS, Windows, macOS',
                    description: copy.seoDescription,
                    url: `https://torexjournal.com${canonicalPath}`,
                },
                {
                    '@type': 'FAQPage',
                    mainEntity: copy.faqs.map((faq) => ({
                        '@type': 'Question',
                        name: faq.question,
                        acceptedAnswer: {
                            '@type': 'Answer',
                            text: faq.answer,
                        },
                    })),
                },
            ],
        },
    });

    return (
        <SolutionPublicLayout
            locale={locale}
            breadcrumbs={[
                { label: isEn ? 'Solutions' : 'Soluções', href: hubPath },
                { label: copy.shortTitle },
            ]}
        >
            {/* Header */}
            <header className="grid grid-cols-1 gap-8 pb-12 lg:grid-cols-12 lg:items-center">
                <div className="space-y-5 lg:col-span-8">
                    <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-accent-fg">
                        <Icon size={14} aria-hidden />
                        <span>{copy.badge}</span>
                    </div>
                    <h1 className="text-3xl font-extrabold tracking-tight text-fg sm:text-5xl">
                        {copy.title}
                    </h1>
                    <p className="max-w-2xl text-base leading-relaxed text-fg-muted sm:text-lg">
                        {copy.subtitle}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                        <Link
                            to="/register"
                            className={buttonVariants({ variant: 'brand', size: 'lg', pill: true })}
                        >
                            {isEn ? 'Start Free Trial' : 'Começar Grátis Agora'}
                            <ArrowRight size={16} aria-hidden />
                        </Link>
                        <Link
                            to={isEn ? '/pricing' : '/precos'}
                            className={buttonVariants({ variant: 'outline', size: 'lg', pill: true })}
                        >
                            {isEn ? 'View Plans' : 'Ver Planos & Preços'}
                        </Link>
                    </div>
                </div>

                {/* Stats + Generated Solution Preview */}
                <div className="space-y-3 lg:col-span-4">
                    <div className="overflow-hidden rounded-2xl border border-emerald-500/25 bg-[#080E1A] p-1.5 shadow-xl">
                        <img
                            src={heroImage}
                            alt={copy.shortTitle}
                            className="w-full rounded-xl object-cover aspect-video"
                        />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
                        {copy.stats.map((st) => (
                            <div
                                key={st.label}
                                className="rounded-2xl border border-line bg-surface/90 p-4"
                            >
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                                    {st.label}
                                </div>
                                <div className="mt-1 text-xl font-black text-fg">{st.value}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </header>

            {/* Capabilities Grid */}
            <section aria-labelledby="cap-heading" className="space-y-6 border-t border-line/70 py-12">
                <h2 id="cap-heading" className="text-2xl font-bold text-fg">
                    {isEn ? 'Key Capabilities' : 'Funcionalidades Principais'}
                </h2>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {copy.capabilities.map((cap) => (
                        <article
                            key={cap.title}
                            className="rounded-2xl border border-line bg-surface/70 p-5 space-y-2"
                        >
                            <div className="flex items-start gap-2.5">
                                <CheckCircle2
                                    size={18}
                                    className="mt-0.5 shrink-0 text-accent-fg"
                                    aria-hidden
                                />
                                <h3 className="text-base font-bold text-fg">{cap.title}</h3>
                            </div>
                            <p className="pl-7 text-sm leading-relaxed text-fg-muted">
                                {cap.description}
                            </p>
                        </article>
                    ))}
                </div>
            </section>

            {/* Workflow */}
            <section aria-labelledby="wf-heading" className="space-y-6 border-t border-line/70 py-12">
                <h2 id="wf-heading" className="text-2xl font-bold text-fg">
                    {copy.workflowTitle}
                </h2>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                    {copy.workflowSteps.map((step) => (
                        <div
                            key={step.step}
                            className="rounded-2xl border border-line bg-canvas-subtle p-6 space-y-2"
                        >
                            <span className="inline-block font-mono text-xs font-bold text-accent-fg">
                                STEP {step.step}
                            </span>
                            <h3 className="text-base font-bold text-fg">{step.title}</h3>
                            <p className="text-sm leading-relaxed text-fg-muted">
                                {step.description}
                            </p>
                        </div>
                    ))}
                </div>
            </section>

            {/* FAQ */}
            <section aria-labelledby="faq-heading" className="space-y-6 border-t border-line/70 py-12">
                <h2 id="faq-heading" className="flex items-center gap-2 text-2xl font-bold text-fg">
                    <HelpCircle size={22} className="text-accent-fg" aria-hidden />
                    {isEn ? 'Frequently Asked Questions' : 'Perguntas Frequentes'}
                </h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {copy.faqs.map((faq) => (
                        <article
                            key={faq.question}
                            className="rounded-2xl border border-line bg-surface/70 p-5 space-y-2"
                        >
                            <h3 className="text-sm font-bold text-fg">{faq.question}</h3>
                            <p className="text-sm leading-relaxed text-fg-muted">{faq.answer}</p>
                        </article>
                    ))}
                </div>
            </section>

            {/* Cross-links to sibling solutions */}
            <section aria-label={isEn ? 'Explore more solutions' : 'Outras soluções'} className="border-t border-line/70 pt-12">
                <h2 className="mb-5 text-lg font-bold text-fg">
                    {isEn ? 'Explore Other Modules' : 'Outras Soluções Torex Journal'}
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {siblingSolutions.map((sib) => {
                        const SibIcon = sib.icon;
                        const sibCopy = isEn ? sib.en : sib.pt;
                        return (
                            <Link
                                key={sib.slug}
                                to={isEn ? sib.enPath : sib.ptPath}
                                className="flex items-center gap-3 rounded-2xl border border-line bg-surface/70 p-4 transition-all hover:border-accent/50 hover:bg-surface"
                            >
                                <SibIcon size={18} className={sib.accentColor} aria-hidden />
                                <div className="min-w-0">
                                    <div className="truncate text-xs font-bold text-fg">
                                        {sibCopy.shortTitle}
                                    </div>
                                    <div className="truncate text-[11px] text-fg-subtle">
                                        {sibCopy.badge}
                                    </div>
                                </div>
                            </Link>
                        );
                    })}
                </div>
            </section>
        </SolutionPublicLayout>
    );
};
