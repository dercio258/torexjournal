import { useMemo, useState } from 'react';
import {
    ArrowRight,
    BarChart3,
    BookOpen,
    BrainCircuit,
    Calculator,
    Clock,
    GraduationCap,
    History,
    ShieldCheck,
    Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePageSeo } from '../../lib/seo';
import { buttonVariants } from '../../components/ui/Button';
import { SolutionPublicLayout } from './SolutionPublicLayout';
import { cn } from '../../lib/cn';

type TrackFilter = 'ALL' | 'FOUNDATIONS' | 'RISK' | 'PSYCHOLOGY' | 'BACKTESTING';

interface CourseModule {
    id: string;
    track: Exclude<TrackFilter, 'ALL'>;
    level: string;
    duration: string;
    lessonsCount: number;
    title: string;
    description: string;
    to: string;
    icon: typeof BookOpen;
    featured?: boolean;
}

export const UniversityPage = ({ locale = 'pt' }: { locale?: 'pt' | 'en' }) => {
    const isEn = locale === 'en';
    const [track, setTrack] = useState<TrackFilter>('ALL');

    const basicsHref = isEn ? '/learning-items/trading-basic' : '/aprender/trading-basico';
    const toolsHref = isEn ? '/free-trading-calculators' : '/ferramentas';

    const modules: CourseModule[] = useMemo(
        () =>
            isEn
                ? [
                      {
                          id: 'trading-basics',
                          track: 'FOUNDATIONS',
                          level: 'Beginner -> Pro',
                          duration: '18 min read',
                          lessonsCount: 7,
                          title: 'Trading Basics: From First Trade to Consistent Edge',
                          description:
                              'Complete foundational playbook covering Forex, Gold (XAUUSD), Indices, liquidity participants, technical vs. fundamental analysis, and your first 30-day execution checklist.',
                          to: basicsHref,
                          icon: BookOpen,
                          featured: true,
                      },
                      {
                          id: 'position-sizing',
                          track: 'RISK',
                          level: 'Core Risk',
                          duration: '12 min + Lab',
                          lessonsCount: 4,
                          title: 'Position Sizing, Lot Math & Expectancy',
                          description:
                              'Learn the 1% risk model, pip value normalization, R-Multiples, Profit Factor, and drawdown recovery math — with interactive zero-login calculators.',
                          to: toolsHref,
                          icon: Calculator,
                      },
                      {
                          id: 'anti-tilt-psychology',
                          track: 'PSYCHOLOGY',
                          level: 'Behavioral Edge',
                          duration: '14 min guide',
                          lessonsCount: 5,
                          title: 'Eliminating Tilt, FOMO & Revenge Trading with AI',
                          description:
                              'How structured session journaling and Torex AI guardrails catch emotional lot escalation before wiping out weekly profits.',
                          to: '/solutions/torex-ai',
                          icon: BrainCircuit,
                      },
                      {
                          id: 'market-replay-lab',
                          track: 'BACKTESTING',
                          level: 'Strategy Testing',
                          duration: '15 min lab',
                          lessonsCount: 6,
                          title: 'Historical Backtesting & Candle-by-Candle Replay',
                          description:
                              'Validate entry rules over 100+ historical setups before allocating live capital or prop firm challenge fees.',
                          to: '/solutions/backtesting',
                          icon: History,
                      },
                      {
                          id: 'prop-firm-sync',
                          track: 'RISK',
                          level: 'Funded Accounts',
                          duration: '10 min guide',
                          lessonsCount: 4,
                          title: 'Passing Prop Firm Evaluations Without Breaching Drawdown',
                          description:
                              'Track daily drawdown thresholds, MFE/MAE excursions, and broker session overlaps across MT5 and Deriv.',
                          to: '/solutions/risk-management',
                          icon: ShieldCheck,
                      },
                      {
                          id: 'automated-journaling',
                          track: 'FOUNDATIONS',
                          level: 'Workflow',
                          duration: '8 min setup',
                          lessonsCount: 3,
                          title: 'Automated MT5 & Deriv Trade Journaling Architecture',
                          description:
                              'Connect read-only Investor credentials or Expert Advisor to automate PnL logs, screenshots, and post-session reviews.',
                          to: '/solutions/trading-journal',
                          icon: BarChart3,
                      },
                  ]
                : [
                      {
                          id: 'trading-basics',
                          track: 'FOUNDATIONS',
                          level: 'Iniciante -> Pro',
                          duration: '18 min de leitura',
                          lessonsCount: 7,
                          title: 'Fundamentos do Trading: Do Primeiro Trade à Consistência',
                          description:
                              'Guia completo sobre como funcionam Forex, Ouro (XAUUSD), Índices e Sintéticos, participantes de liquidez, análise técnica vs. fundamentalista e plano prático de 30 dias.',
                          to: basicsHref,
                          icon: BookOpen,
                          featured: true,
                      },
                      {
                          id: 'position-sizing',
                          track: 'RISK',
                          level: 'Gestão de Risco',
                          duration: '12 min + Calculadora',
                          lessonsCount: 4,
                          title: 'Cálculo de Lote, Risco-Retorno & Expectativa Matemática',
                          description:
                              'Domine a regra de 1% por operação, conversão de pips, R-Múltiplo, Profit Factor e recuperação de drawdown usando nossas calculadoras gratuitas.',
                          to: toolsHref,
                          icon: Calculator,
                      },
                      {
                          id: 'anti-tilt-psychology',
                          track: 'PSYCHOLOGY',
                          level: 'Psicologia & IA',
                          duration: '14 min guia',
                          lessonsCount: 5,
                          title: 'Como Eliminar Tilt, FOMO e Revenge Trading com Dados',
                          description:
                              'Aprenda a identificar padrões emocionais destrutivos e configurar alertas inteligentes do Torex AI antes de devolver lucros da semana.',
                          to: '/solucoes/torex-ai',
                          icon: BrainCircuit,
                      },
                      {
                          id: 'market-replay-lab',
                          track: 'BACKTESTING',
                          level: 'Simulação Prática',
                          duration: '15 min guia',
                          lessonsCount: 6,
                          title: 'Backtesting Histórico & Market Replay Vela a Vela',
                          description:
                              'Teste hipóteses em 100+ ocorrências históricas para comprovar sua vantagem estatística antes de arriscar capital real ou desafios de Prop Firm.',
                          to: '/solucoes/backtesting',
                          icon: History,
                      },
                      {
                          id: 'prop-firm-sync',
                          track: 'RISK',
                          level: 'Mesas Proprietárias',
                          duration: '10 min guia',
                          lessonsCount: 4,
                          title: 'Gestão de Drawdown para Aprovar em Prop Firms',
                          description:
                              'Controle limites diários, analise MFE/MAE e identifique os melhores horários de liquidez entre sessões de Londres e Nova Iorque.',
                          to: '/solucoes/gestao-de-risco',
                          icon: ShieldCheck,
                      },
                      {
                          id: 'automated-journaling',
                          track: 'FOUNDATIONS',
                          level: 'Automação',
                          duration: '8 min setup',
                          lessonsCount: 3,
                          title: 'Arquitetura de Diário Automatizado para MT5 e Deriv',
                          description:
                              'Conecte credenciais somente leitura ou Expert Advisor para registrar cada operação com zero digitação manual.',
                          to: '/solucoes/diario-de-trading',
                          icon: BarChart3,
                      },
                  ],
        [isEn, basicsHref, toolsHref]
    );

    const filteredModules = useMemo(
        () => (track === 'ALL' ? modules : modules.filter((m) => m.track === track)),
        [modules, track]
    );

    const filterTabs: Array<{ id: TrackFilter; label: string }> = isEn
        ? [
              { id: 'ALL', label: 'All Tracks' },
              { id: 'FOUNDATIONS', label: 'Foundations' },
              { id: 'RISK', label: 'Risk & Prop Firms' },
              { id: 'PSYCHOLOGY', label: 'AI & Psychology' },
              { id: 'BACKTESTING', label: 'Backtesting' },
          ]
        : [
              { id: 'ALL', label: 'Todas as Trilhas' },
              { id: 'FOUNDATIONS', label: 'Fundamentos' },
              { id: 'RISK', label: 'Risco & Prop Firms' },
              { id: 'PSYCHOLOGY', label: 'IA & Psicologia' },
              { id: 'BACKTESTING', label: 'Backtesting' },
          ];

    usePageSeo({
        title: isEn
            ? 'Torex University — Structured Trading Courses, Guides & Playbooks'
            : 'Universidade Torex — Cursos Estruturados, Fundamentos de Trading & Playbooks',
        description: isEn
            ? 'Free structured trading education at Torex University: master market fundamentals, position sizing, risk management, Market Replay backtesting, and trading psychology.'
            : 'Educação estruturada e gratuita na Universidade Torex: domine fundamentos de mercado, cálculo de lote, gestão de risco, backtesting e psicologia do trader.',
        keywords: isEn
            ? 'torex university, trading education, trading basics course, forex risk management guide, trading psychology playbook'
            : 'universidade torex, curso fundamentos trading gratis, aprender trading forex, gestao de risco, psicologia do trader',
        lang: locale,
        canonicalPath: isEn ? '/university' : '/universidade',
        ptPath: '/universidade',
        enPath: '/university',
        ogImage: '/assets/seo/torex-university-academy.jpg',
        structuredData: {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: isEn ? 'Torex University Trading Academy' : 'Universidade Torex Journal',
            url: `https://torexjournal.com${isEn ? '/university' : '/universidade'}`,
            hasPart: modules.map((m) => ({
                '@type': 'Course',
                name: m.title,
                description: m.description,
                provider: {
                    '@type': 'Organization',
                    name: 'Torex Journal',
                },
            })),
        },
    });

    return (
        <SolutionPublicLayout
            locale={locale}
            breadcrumbs={[{ label: isEn ? 'Torex University' : 'Universidade Torex' }]}
        >
            {/* Hero */}
            <header className="grid grid-cols-1 items-center gap-8 pb-12 lg:grid-cols-12">
                <div className="lg:col-span-7 space-y-4">
                    <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                        <GraduationCap size={14} aria-hidden />
                        {isEn ? 'Torex Academy & Playbooks' : 'Academia & Playbooks Torex'}
                    </span>
                    <h1 className="text-3xl font-extrabold tracking-tight text-fg sm:text-5xl">
                        {isEn
                            ? 'Structured trading education built around real execution math'
                            : 'Educação estruturada em trading guiada por matemática e disciplina'}
                    </h1>
                    <p className="text-base leading-relaxed text-fg-muted sm:text-lg">
                        {isEn
                            ? 'Learn market structure, risk sizing, backtesting validation, and emotional control through actionable playbooks — free for every trader worldwide.'
                            : 'Domine estrutura de mercado, cálculo de risco, validação em backtesting e controle emocional com guias objetivos — acesso gratuito aberto para todos os traders.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                        <Link
                            to={basicsHref}
                            className={buttonVariants({ variant: 'brand', size: 'lg', pill: true })}
                        >
                            {isEn ? 'Start Trading Basics Guide' : 'Ler Guia: Fundamentos de Trading'}
                            <ArrowRight size={16} aria-hidden />
                        </Link>
                        <Link
                            to={toolsHref}
                            className={buttonVariants({ variant: 'outline', size: 'lg', pill: true })}
                        >
                            {isEn ? 'Open Free Calculators' : 'Calculadoras Gratuitas'}
                        </Link>
                    </div>
                </div>

                <div className="lg:col-span-5">
                    <div className="overflow-hidden rounded-3xl border border-emerald-500/25 bg-[#080E1A] p-2 shadow-2xl">
                        <img
                            src="/assets/seo/torex-university-academy.jpg"
                            alt={
                                isEn
                                    ? 'Torex University Structured Trading Curriculum'
                                    : 'Currículo Estruturado Universidade Torex'
                            }
                            className="w-full rounded-2xl object-cover aspect-video"
                        />
                    </div>
                </div>
            </header>

            {/* Filter Pills */}
            <section className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
                    <h2 className="text-xl font-bold text-fg sm:text-2xl">
                        {isEn ? 'Explore Learning Tracks' : 'Trilhas de Aprendizado'}
                    </h2>
                    <div className="flex flex-wrap gap-2">
                        {filterTabs.map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setTrack(tab.id)}
                                className={cn(
                                    'rounded-full px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer',
                                    track === tab.id
                                        ? 'bg-emerald-500 text-slate-950'
                                        : 'border border-line bg-surface text-fg-muted hover:text-fg'
                                )}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {filteredModules.map((mod) => {
                        const Icon = mod.icon;
                        return (
                            <Link
                                key={mod.id}
                                to={mod.to}
                                className={cn(
                                    'group flex flex-col justify-between rounded-3xl border p-6 transition-all hover:-translate-y-0.5',
                                    mod.featured
                                        ? 'border-emerald-500/50 bg-gradient-to-b from-[#0E1B18] to-[#080E16]'
                                        : 'border-line bg-surface/80 hover:border-emerald-500/40'
                                )}
                            >
                                <div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
                                            <Icon size={18} aria-hidden />
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            {mod.featured && (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-black uppercase text-slate-950">
                                                    <Sparkles size={10} />
                                                    {isEn ? 'Start Here' : 'Comece Aqui'}
                                                </span>
                                            )}
                                            <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[10px] font-bold text-fg-muted">
                                                {mod.level}
                                            </span>
                                        </div>
                                    </div>

                                    <h3 className="mt-4 text-lg font-bold text-fg group-hover:text-emerald-300 transition-colors">
                                        {mod.title}
                                    </h3>
                                    <p className="mt-2 text-xs sm:text-sm leading-relaxed text-fg-muted">
                                        {mod.description}
                                    </p>
                                </div>

                                <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-xs">
                                    <span className="inline-flex items-center gap-1.5 text-fg-subtle font-semibold">
                                        <Clock size={13} aria-hidden />
                                        {mod.duration} · {mod.lessonsCount}{' '}
                                        {isEn ? 'chapters' : 'tópicos'}
                                    </span>
                                    <span className="inline-flex items-center gap-1 font-bold text-emerald-400">
                                        <span>{isEn ? 'Open' : 'Acessar'}</span>
                                        <ArrowRight size={13} aria-hidden />
                                    </span>
                                </div>
                            </Link>
                        );
                    })}
                </div>
            </section>
        </SolutionPublicLayout>
    );
};
