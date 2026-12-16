import { useEffect, useMemo, useState } from 'react';
import {
    ArrowRight,
    BookOpen,
    Calculator,
    CheckSquare,
    Clock,
    ShieldCheck,
    Square,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePageSeo } from '../../lib/seo';
import { buttonVariants } from '../../components/ui/Button';
import { SolutionPublicLayout } from './SolutionPublicLayout';
import { cn } from '../../lib/cn';

export const TradingBasicsPage = ({ locale = 'pt' }: { locale?: 'pt' | 'en' }) => {
    const isEn = locale === 'en';
    const [activeSectionId, setActiveSectionId] = useState<string>('what-is-trading');
    const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

    const universityHref = isEn ? '/university' : '/universidade';
    const toolsHref = isEn ? '/free-trading-calculators' : '/ferramentas';
    const brokersHref = isEn ? '/brokers' : '/corretoras';

    const chapters = useMemo(
        () =>
            isEn
                ? [
                      { id: 'what-is-trading', title: '1. What Is Financial Trading?' },
                      { id: 'different-markets', title: '2. The Different Markets You Can Trade' },
                      { id: 'market-participants', title: '3. Market Participants & Liquidity' },
                      { id: 'analysis-methods', title: '4. Technical vs. Fundamental Analysis' },
                      { id: 'risk-management', title: '5. Risk Management & Position Sizing' },
                      { id: 'psychology-journal', title: '6. Trading Psychology & Journaling' },
                      { id: 'starter-plan', title: '7. 30-Day Beginner Execution Plan' },
                  ]
                : [
                      { id: 'what-is-trading', title: '1. O Que é Trading Financeiro?' },
                      { id: 'different-markets', title: '2. Os Mercados Que Você Pode Operar' },
                      { id: 'market-participants', title: '3. Participantes do Mercado & Liquidez' },
                      { id: 'analysis-methods', title: '4. Análise Técnica vs. Fundamentalista' },
                      { id: 'risk-management', title: '5. Gestão de Risco & Position Sizing' },
                      { id: 'psychology-journal', title: '6. Psicologia & Diário de Trading' },
                      { id: 'starter-plan', title: '7. Plano Prático de 30 Dias' },
                  ],
        [isEn]
    );

    const checklistItems = useMemo(
        () =>
            isEn
                ? [
                      'Select 1–2 primary instruments (e.g. EURUSD, XAUUSD, or Volatility 75)',
                      'Fix strict risk per trade at 0.5% to 1.0% using the Position Size Calculator',
                      'Backtest your entry rules on at least 50 historical sessions before risking live funds',
                      'Connect read-only MT5 Cloud / Deriv sync inside Torex Journal',
                      'Tag every setup and audit weekly MFE/MAE & emotional state',
                  ]
                : [
                      'Escolher 1 a 2 ativos principais (ex.: EURUSD, Ouro XAUUSD ou Volatility 75)',
                      'Fixar risco máximo de 0,5% a 1,0% por operação na Calculadora de Lote',
                      'Validar seu setup em pelo menos 50 sessões históricas via Backtesting Replay',
                      'Conectar sua conta em modo somente leitura (MT5 Cloud / Deriv) no Torex Journal',
                      'Categorizar cada entrada com tags e revisar MFE/MAE e emoções todo fim de semana',
                  ],
        [isEn]
    );

    useEffect(() => {
        const els = chapters
            .map((ch) => document.getElementById(ch.id))
            .filter((el): el is HTMLElement => Boolean(el));
        if (els.length === 0 || typeof IntersectionObserver === 'undefined') return;

        const observer = new IntersectionObserver(
            (entries) => {
                const visible = entries.find((e) => e.isIntersecting);
                if (visible?.target?.id) {
                    setActiveSectionId(visible.target.id);
                }
            },
            { rootMargin: '-20% 0px -65% 0px', threshold: 0.1 }
        );
        els.forEach((el) => observer.observe(el));
        return () => observer.disconnect();
    }, [chapters]);

    usePageSeo({
        title: isEn
            ? 'Trading Basics: Complete Guide to Markets, Risk & Psychology — Torex University'
            : 'Fundamentos do Trading: Guia Completo de Mercados, Risco & Psicologia — Torex Journal',
        description: isEn
            ? 'Master financial trading from scratch: Forex, Gold, Indices, Market Participants, Technical Analysis, 1% Risk Management, and AI Trading Journaling.'
            : 'Aprenda fundamentos do trading do zero: Forex, Ouro, Índices, Liquidez Institucional, Análise Técnica vs. Fundamentalista, Gestão de Risco de 1% e Diário com IA.',
        keywords: isEn
            ? 'trading basics, learn to trade forex, market participants, risk management trading, technical vs fundamental analysis, trading psychology, torex university'
            : 'fundamentos de trading, curso basico forex, como operar trading, gestao de risco, analise tecnica, psicologia do trader, diario de trading',
        lang: locale,
        canonicalPath: isEn ? '/learning-items/trading-basic' : '/aprender/trading-basico',
        ptPath: '/aprender/trading-basico',
        enPath: '/learning-items/trading-basic',
        ogType: 'article',
        ogImage: '/assets/seo/torex-university-academy.jpg',
        structuredData: {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: isEn
                ? 'Trading Basics: From First Trade to Consistent Edge'
                : 'Fundamentos do Trading: Do Primeiro Trade à Consistência',
            author: { '@type': 'Organization', name: 'Torex Journal' },
            publisher: { '@type': 'Organization', name: 'Torex Journal' },
            inLanguage: locale,
        },
    });

    const toggleStep = (label: string) => {
        setCheckedSteps((prev) => ({ ...prev, [label]: !prev[label] }));
    };

    return (
        <SolutionPublicLayout
            locale={locale}
            breadcrumbs={[
                { label: isEn ? 'Torex University' : 'Universidade Torex', href: universityHref },
                { label: isEn ? 'Trading Basics' : 'Fundamentos do Trading' },
            ]}
        >
            {/* Header */}
            <header className="max-w-4xl space-y-4 pb-10">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-extrabold uppercase tracking-wider text-emerald-300">
                        <BookOpen size={13} aria-hidden />
                        {isEn ? 'Torex University Curriculum' : 'Currículo Universidade Torex'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-fg-subtle font-semibold">
                        <Clock size={13} aria-hidden />
                        {isEn ? '18 min read · Beginner -> Intermediate' : '18 min leitura · Iniciante -> Intermediário'}
                    </span>
                </div>
                <h1 className="text-3xl font-extrabold tracking-tight text-fg sm:text-5xl">
                    {isEn
                        ? 'Trading Basics: Master Markets, Risk & Execution Discipline'
                        : 'Fundamentos do Trading: Domine Mercados, Risco e Disciplina'}
                </h1>
                <p className="text-base leading-relaxed text-fg-muted sm:text-lg">
                    {isEn
                        ? 'Have you ever looked at price charts and wondered where disciplined consistency actually begins? Here is the exact structural foundation professional traders rely on.'
                        : 'Você já abriu um gráfico financeiro e se perguntou onde realmente começa a consistência? Este guia organiza a base técnica, matemática e emocional usada por traders profissionais.'}
                </p>
            </header>

            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
                {/* Main Curriculum Article */}
                <article className="lg:col-span-8 space-y-10 text-sm sm:text-base leading-relaxed text-fg/85">
                    <div className="overflow-hidden rounded-3xl border border-emerald-500/20 bg-[#080E1A] p-2">
                        <img
                            src="/assets/seo/torex-university-academy.jpg"
                            alt={
                                isEn
                                    ? 'Trading Basics Curriculum Diagram'
                                    : 'Diagrama Fundamentos do Trading Torex Journal'
                            }
                            className="w-full rounded-2xl object-cover aspect-video"
                        />
                    </div>

                    <section id="what-is-trading" className="scroll-mt-28 space-y-3 rounded-3xl border border-line bg-surface/65 p-6 sm:p-8">
                        <h2 className="text-2xl font-bold text-fg">
                            {chapters[0].title}
                        </h2>
                        <p>
                            {isEn
                                ? 'Financial trading is the structured buying and selling of liquid assets — currencies, commodities, indices, or crypto — to profit from directional price changes with defined risk.'
                                : 'Trading financeiro é a compra e venda estratégica de ativos líquidos (moedas, ouro, índices ou criptomoedas) com risco previamente definido por stop loss, buscando capturar movimentos de preço com vantagem matemática positiva.'}
                        </p>
                        <p>
                            {isEn
                                ? 'Unlike long-term passive investing, active trading focuses on repeatable setups, liquidity timing, and controlled Risk-to-Reward (R:R) ratios rather than holding blindly through 40% market drawdowns.'
                                : 'Diferente de investimentos passivos de longo prazo, o trader ativo atua sobre setups repetíveis, janelas de liquidez e assimetria de Risco-Retorno (R:R), protegendo o capital contra grandes quedas.'}
                        </p>
                    </section>

                    <section id="different-markets" className="scroll-mt-28 space-y-4 rounded-3xl border border-line bg-surface/65 p-6 sm:p-8">
                        <h2 className="text-2xl font-bold text-fg">
                            {chapters[1].title}
                        </h2>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            {(isEn
                                ? [
                                      {
                                          name: 'Forex (FX Majors & Crosses)',
                                          detail: 'Highest daily liquidity worldwide ($7T+/day). Pairs like EURUSD and GBPUSD respect institutional London & New York sessions.',
                                      },
                                      {
                                          name: 'Commodities (XAUUSD Gold)',
                                          detail: 'High volatility benchmark driven by US dollar yields, inflation releases, and geopolitical safe-haven flows.',
                                      },
                                      {
                                          name: 'Global Indices (US30, NAS100)',
                                          detail: 'Index CFDs and Futures reflecting tech and industrial equity benchmarks during NY cash market open.',
                                      },
                                      {
                                          name: 'Synthetic Indices & Crypto',
                                          detail: '24/7 algorithmic indices (Deriv Volatility/Boom/Crash) and Bitcoin/Altcoin perpetual markets with non-stop liquidity.',
                                      },
                                  ]
                                : [
                                      {
                                          name: 'Forex (Pares Principais)',
                                          detail: 'Maior liquidez global (+$7 trilhões/dia). Pares como EURUSD e GBPUSD respeitam fortemente as sessões de Londres e Nova Iorque.',
                                      },
                                      {
                                          name: 'Commodities (Ouro XAUUSD)',
                                          detail: 'Ativo favorito por amplitude e velocidade, impulsionado por taxas de juros dos EUA, inflação e busca por proteção.',
                                      },
                                      {
                                          name: 'Índices Globais (NAS100, US30)',
                                          detail: 'Movimentos direcionais intensos na abertura americana (09:30 NY), exigindo controle rigoroso de volatilidade.',
                                      },
                                      {
                                          name: 'Índices Sintéticos & Cripto',
                                          detail: 'Mercados 24/7 (Deriv Volatility, Boom/Crash e BTC/ETH) onde o controle de horário e fadiga é ainda mais crítico.',
                                      },
                                  ]
                            ).map((mkt) => (
                                <div key={mkt.name} className="rounded-2xl border border-line bg-canvas/70 p-4">
                                    <h3 className="text-sm font-bold text-emerald-300">{mkt.name}</h3>
                                    <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">{mkt.detail}</p>
                                </div>
                            ))}
                        </div>
                    </section>

                    <section id="market-participants" className="scroll-mt-28 space-y-3 rounded-3xl border border-line bg-surface/65 p-6 sm:p-8">
                        <h2 className="text-2xl font-bold text-fg">
                            {chapters[2].title}
                        </h2>
                        <p>
                            {isEn
                                ? 'Price never moves randomly: central banks, commercial banks, institutional liquidity providers, hedge funds, proprietary trading desks (Prop Firms), and retail traders interact continuously around stop clusters and economic releases.'
                                : 'O preço se move buscando liquidez. Bancos centrais, instituições financeiras, fundos quantitativos, Mesas Proprietárias (Prop Firms) e traders de varejo operam em camadas diferentes de volume e horizonte temporal.'}
                        </p>
                        <p>
                            {isEn
                                ? 'Understanding when institutional order flow peaks — such as the London/New York overlap — prevents entering choppy, low-probability spread traps.'
                                : 'Reconhecer quando a liquidez institucional entra (como a sobreposição Londres–Nova Iorque) evita armadilhas de consolidação e spreads alargados.'}
                        </p>
                    </section>

                    <section id="analysis-methods" className="scroll-mt-28 space-y-3 rounded-3xl border border-line bg-surface/65 p-6 sm:p-8">
                        <h2 className="text-2xl font-bold text-fg">
                            {chapters[3].title}
                        </h2>
                        <ul className="list-disc pl-5 space-y-2 text-fg-muted">
                            <li>
                                <strong className="text-fg">
                                    {isEn ? 'Technical Analysis & Price Action:' : 'Análise Técnica & Price Action:'}
                                </strong>{' '}
                                {isEn
                                    ? 'Reading market structure (Higher Highs / Break of Structure), support & resistance liquidity sweeps, and multi-timeframe alignment.'
                                    : 'Leitura de estrutura de mercado, topos e fundos, zonas de oferta/demanda e alinhamento entre tempos gráficos (HTF vs. LTF).'}
                            </li>
                            <li>
                                <strong className="text-fg">
                                    {isEn ? 'Fundamental & Macro Context:' : 'Análise Fundamentalista & Calendário:'}
                                </strong>{' '}
                                {isEn
                                    ? 'Tracking NFP, CPI inflation, Central Bank rate decisions, and geopolitical catalysts to avoid unplanned news slippage.'
                                    : 'Monitoramento de Payroll (NFP), CPI, decisões de taxa de juros (FED/BCE) para evitar stop-outs inesperados durante notícias.'}
                            </li>
                        </ul>
                    </section>

                    <section id="risk-management" className="scroll-mt-28 space-y-4 rounded-3xl border border-emerald-500/25 bg-emerald-500/5 p-6 sm:p-8">
                        <h2 className="text-2xl font-bold text-fg">
                            {chapters[4].title}
                        </h2>
                        <p>
                            {isEn
                                ? 'Winning traders survive losing streaks through strict math. Risking 1% or less per trade means even 8 consecutive losses leave over 92% of your account intact. Always compute exact lot sizes before clicking Buy or Sell.'
                                : 'Traders consistentes sobrevivem a séries negativas graças à matemática. Arriscar 1% ou menos por trade garante que até 8 perdas seguidas preservem mais de 92% da sua banca. Nunca chute o tamanho do lote.'}
                        </p>
                        <div className="flex flex-wrap gap-3 pt-1">
                            <Link
                                to={toolsHref}
                                className={buttonVariants({ variant: 'brand', size: 'md', pill: true })}
                            >
                                <Calculator size={15} aria-hidden />
                                <span>
                                    {isEn ? 'Use Free Position Size Calculator' : 'Usar Calculadora de Lote Grátis'}
                                </span>
                            </Link>
                        </div>
                    </section>

                    <section id="psychology-journal" className="scroll-mt-28 space-y-3 rounded-3xl border border-line bg-surface/65 p-6 sm:p-8">
                        <h2 className="text-2xl font-bold text-fg">
                            {chapters[5].title}
                        </h2>
                        <p>
                            {isEn
                                ? 'Even a profitable strategy collapses under FOMO (Fear of Missing Out), widening stop-losses mid-trade, or Revenge Trading after a loss. Recording your entries automatically in Torex Journal lets Torex AI expose hidden behavioral leaks you cannot spot alone.'
                                : 'Mesmo uma estratégia validada falha diante de FOMO, mover o Stop Loss contra si ou operar por vingança (Revenge Trading). Ao registrar suas ordens no Torex Journal, o Torex AI revela em segundos quais dias, horários e emoções drenam seu resultado.'}
                        </p>
                        <Link
                            to={brokersHref}
                            className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-400 hover:underline"
                        >
                            <span>
                                {isEn ? 'Check MT5 & Deriv auto-sync compatibility' : 'Ver compatibilidade automática MT5 & Deriv'}
                            </span>
                            <ArrowRight size={14} aria-hidden />
                        </Link>
                    </section>

                    <section id="starter-plan" className="scroll-mt-28 space-y-4 rounded-3xl border border-line bg-surface/80 p-6 sm:p-8">
                        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-emerald-400">
                            <ShieldCheck size={15} aria-hidden />
                            <span>{isEn ? 'Interactive Action Checklist' : 'Checklist Interativo de Ação'}</span>
                        </div>
                        <h2 className="text-2xl font-bold text-fg">
                            {chapters[6].title}
                        </h2>
                        <div className="space-y-2.5">
                            {checklistItems.map((item) => {
                                const done = Boolean(checkedSteps[item]);
                                return (
                                    <button
                                        key={item}
                                        type="button"
                                        onClick={() => toggleStep(item)}
                                        className={cn(
                                            'flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left text-xs sm:text-sm transition-colors cursor-pointer',
                                            done
                                                ? 'border-emerald-500/40 bg-emerald-500/10 text-fg'
                                                : 'border-line bg-canvas/60 text-fg-muted hover:text-fg'
                                        )}
                                    >
                                        {done ? (
                                            <CheckSquare size={18} className="mt-0.5 shrink-0 text-emerald-400" />
                                        ) : (
                                            <Square size={18} className="mt-0.5 shrink-0 text-fg-subtle" />
                                        )}
                                        <span className={done ? 'line-through opacity-80' : ''}>{item}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="pt-3 flex flex-wrap gap-3">
                            <Link
                                to="/register"
                                className={buttonVariants({ variant: 'brand', size: 'lg', pill: true })}
                            >
                                {isEn ? 'Launch Your Torex Journal Workspace' : 'Criar Conta Gratuita no Torex Journal'}
                                <ArrowRight size={15} aria-hidden />
                            </Link>
                        </div>
                    </section>
                </article>

                {/* Right Sticky Table of Contents */}
                <aside className="lg:col-span-4">
                    <div className="lg:sticky lg:top-28 space-y-5">
                        <div className="rounded-3xl border border-line bg-surface/80 p-5">
                            <div className="mb-3 text-[11px] font-extrabold uppercase tracking-widest text-emerald-400">
                                {isEn ? 'Chapters in This Guide' : 'Capítulos deste Guia'}
                            </div>
                            <ul className="space-y-1.5 text-xs">
                                {chapters.map((ch) => (
                                    <li key={ch.id}>
                                        <a
                                            href={`#${ch.id}`}
                                            onClick={() => setActiveSectionId(ch.id)}
                                            className={cn(
                                                'block rounded-xl px-3 py-2 font-semibold transition-colors',
                                                activeSectionId === ch.id
                                                    ? 'border border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                                                    : 'text-fg-muted hover:bg-white/5 hover:text-fg'
                                            )}
                                        >
                                            {ch.title}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="rounded-3xl border border-emerald-500/25 bg-gradient-to-b from-[#0C1816] to-[#080E18] p-5 space-y-3">
                            <div className="text-sm font-bold text-fg">
                                {isEn
                                    ? 'Ready to practice without risking real capital?'
                                    : 'Quer testar estratégias sem arriscar capital real?'}
                            </div>
                            <p className="text-xs leading-relaxed text-fg-muted">
                                {isEn
                                    ? 'Replay historical candles and log your 30-day playbook directly inside Torex Journal.'
                                    : 'Use nosso Market Replay e registre seu plano de 30 dias com estatísticas reais no Torex Journal.'}
                            </p>
                            <Link
                                to="/register"
                                className={buttonVariants({ variant: 'brand', size: 'md', pill: true, fullWidth: true })}
                            >
                                {isEn ? 'Get Started Free' : 'Começar Grátis'}
                            </Link>
                        </div>
                    </div>
                </aside>
            </div>
        </SolutionPublicLayout>
    );
};
