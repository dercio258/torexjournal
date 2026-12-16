import { useMemo, useState } from 'react';
import { ArrowRight, Calculator, ShieldAlert, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePageSeo } from '../../lib/seo';
import { buttonVariants } from '../../components/ui/Button';
import { SolutionPublicLayout } from './SolutionPublicLayout';
import { cn } from '../../lib/cn';

export const FreeToolsPage = ({ locale = 'pt' }: { locale?: 'pt' | 'en' }) => {
    const isEn = locale === 'en';

    // 1. Position Size Calculator
    const [accountBalance, setAccountBalance] = useState(10000);
    const [riskPercent, setRiskPercent] = useState(1);
    const [stopLossPips, setStopLossPips] = useState(20);
    const [pipValuePerLot, setPipValuePerLot] = useState(10);

    // 2. Expectancy & Profit Factor Calculator
    const [winRate, setWinRate] = useState(48);
    const [avgWinR, setAvgWinR] = useState(2.2);
    const [avgLossR, setAvgLossR] = useState(1);
    const [tradesPerMonth, setTradesPerMonth] = useState(30);

    // 3. Drawdown Recovery Calculator
    const [drawdownPct, setDrawdownPct] = useState(10);

    const posCalc = useMemo(() => {
        const balance = Math.max(0, Number(accountBalance) || 0);
        const risk = Math.max(0, Math.min(100, Number(riskPercent) || 0));
        const sl = Math.max(0.1, Number(stopLossPips) || 0.1);
        const pipVal = Math.max(0.01, Number(pipValuePerLot) || 10);

        const dollarRisk = (balance * risk) / 100;
        const standardLots = dollarRisk / (sl * pipVal);
        const miniLots = standardLots * 10;
        const microLots = standardLots * 100;

        return {
            dollarRisk,
            standardLots,
            miniLots,
            microLots,
        };
    }, [accountBalance, riskPercent, stopLossPips, pipValuePerLot]);

    const expCalc = useMemo(() => {
        const wr = Math.max(0, Math.min(100, Number(winRate) || 0)) / 100;
        const lr = 1 - wr;
        const winR = Math.max(0, Number(avgWinR) || 0);
        const lossR = Math.max(0.1, Number(avgLossR) || 0.1);
        const n = Math.max(1, Number(tradesPerMonth) || 1);

        const expectancyR = wr * winR - lr * lossR;
        const profitFactor = lr * lossR > 0 ? (wr * winR) / (lr * lossR) : 0;
        const breakevenWinRate = (lossR / (winR + lossR)) * 100;
        const projectedMonthlyR = expectancyR * n;

        return {
            expectancyR,
            profitFactor,
            breakevenWinRate,
            projectedMonthlyR,
        };
    }, [winRate, avgWinR, avgLossR, tradesPerMonth]);

    const ddCalc = useMemo(() => {
        const dd = Math.max(0, Math.min(99, Number(drawdownPct) || 0));
        const requiredGainPct = dd > 0 ? (dd / (100 - dd)) * 100 : 0;
        return { dd, requiredGainPct };
    }, [drawdownPct]);

    usePageSeo({
        title: isEn
            ? 'Free Trading Calculators (Position Size, Risk-Reward & Drawdown) — Torex Journal'
            : 'Calculadoras de Trading Gratuitas (Lote, Risco-Retorno & Drawdown) — Torex Journal',
        description: isEn
            ? 'Instant zero-login trading calculators for Forex & Gold lot sizing, mathematical expectancy, Profit Factor, and drawdown recovery percentage.'
            : 'Calculadoras gratuitas de trading para tamanho de lote Forex/Ouro, expectativa matemática, Profit Factor e recuperação de drawdown — sem necessidade de login.',
        keywords: isEn
            ? 'position size calculator forex, trading risk calculator, expectancy calculator, drawdown recovery calculator, lot size calculator'
            : 'calculadora de lote forex, calculadora position size, calculadora risco retorno trading, calculadora recuperacao drawdown, ferramentas trading gratis',
        lang: locale,
        canonicalPath: isEn ? '/free-trading-calculators' : '/ferramentas',
        ptPath: '/ferramentas',
        enPath: '/free-trading-calculators',
        ogImage: '/assets/seo/torex-backtesting-replay.jpg',
        structuredData: {
            '@context': 'https://schema.org',
            '@type': 'WebApplication',
            name: isEn ? 'Torex Journal Free Trading Calculators' : 'Calculadoras Gratuitas Torex Journal',
            applicationCategory: 'FinanceApplication',
            operatingSystem: 'Web',
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        },
    });

    return (
        <SolutionPublicLayout
            locale={locale}
            breadcrumbs={[{ label: isEn ? 'Free Trading Tools' : 'Calculadoras Gratuitas' }]}
        >
            <header className="max-w-3xl space-y-4 pb-10">
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                    <Calculator size={13} aria-hidden />
                    {isEn ? '100% Free Trader Utilities' : 'Ferramentas 100% Gratuitas'}
                </span>
                <h1 className="text-3xl font-extrabold tracking-tight text-fg sm:text-5xl">
                    {isEn
                        ? 'Position Size, Expectancy & Drawdown Calculators'
                        : 'Calculadoras de Lote, Expectativa & Recuperação de Drawdown'}
                </h1>
                <p className="text-base leading-relaxed text-fg-muted sm:text-lg">
                    {isEn
                        ? 'Calculate exact lot sizing, verify statistical expectancy in R-multiples, and understand prop-firm drawdown recovery math before entering your next trade.'
                        : 'Calcule o lote exato antes de clicar, valide a expectativa matemática do seu operacional e visualize o esforço real necessário para recuperar qualquer drawdown.'}
                </p>
            </header>

            <div className="space-y-8">
                {/* 1. Position Size & Lot Calculator */}
                <section className="rounded-3xl border border-line bg-surface/85 p-6 sm:p-8 shadow-panel">
                    <div className="mb-6 flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                            <Calculator size={20} aria-hidden />
                        </span>
                        <div>
                            <h2 className="text-xl font-bold text-fg">
                                {isEn ? '1. Position Size & Lot Calculator' : '1. Calculadora de Lote & Tamanho de Posição'}
                            </h2>
                            <p className="text-xs text-fg-muted">
                                {isEn
                                    ? 'Forex, XAUUSD Gold, Indices ($10/pip standard EURUSD default)'
                                    : 'Forex, Ouro XAUUSD e Índices (padrão $10/pip por 1.00 lote)'}
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                        <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <label className="space-y-1.5">
                                <span className="text-xs font-semibold text-fg">
                                    {isEn ? 'Account Balance (USD)' : 'Saldo da Conta (USD)'}
                                </span>
                                <input
                                    type="number"
                                    min={1}
                                    value={accountBalance}
                                    onChange={(e) => setAccountBalance(Number(e.target.value))}
                                    className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono text-fg focus:border-emerald-500 focus:outline-none"
                                />
                            </label>

                            <label className="space-y-1.5">
                                <span className="text-xs font-semibold text-fg">
                                    {isEn ? 'Risk per Trade (%)' : 'Risco por Trade (%)'}
                                </span>
                                <input
                                    type="number"
                                    min={0.1}
                                    max={25}
                                    step={0.1}
                                    value={riskPercent}
                                    onChange={(e) => setRiskPercent(Number(e.target.value))}
                                    className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono text-fg focus:border-emerald-500 focus:outline-none"
                                />
                            </label>

                            <label className="space-y-1.5">
                                <span className="text-xs font-semibold text-fg">
                                    {isEn ? 'Stop Loss (Pips / Points)' : 'Stop Loss (Pips / Pontos)'}
                                </span>
                                <input
                                    type="number"
                                    min={0.1}
                                    step={0.5}
                                    value={stopLossPips}
                                    onChange={(e) => setStopLossPips(Number(e.target.value))}
                                    className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono text-fg focus:border-emerald-500 focus:outline-none"
                                />
                            </label>

                            <label className="space-y-1.5">
                                <span className="text-xs font-semibold text-fg">
                                    {isEn ? 'Pip Value ($ per 1.00 lot)' : 'Valor do Pip ($ por 1.00 lote)'}
                                </span>
                                <input
                                    type="number"
                                    min={0.1}
                                    step={0.5}
                                    value={pipValuePerLot}
                                    onChange={(e) => setPipValuePerLot(Number(e.target.value))}
                                    className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono text-fg focus:border-emerald-500 focus:outline-none"
                                />
                            </label>
                        </div>

                        <div className="lg:col-span-5 grid grid-cols-2 gap-3 rounded-2xl border border-emerald-500/25 bg-canvas/85 p-5">
                            <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                                    {isEn ? 'Money at Risk' : 'Risco em Dólares'}
                                </span>
                                <div className="mt-1 text-2xl font-black text-amber-300">
                                    ${posCalc.dollarRisk.toFixed(2)}
                                </div>
                            </div>
                            <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                                    {isEn ? 'Standard Lots' : 'Lote Padrão (1.0)'}
                                </span>
                                <div className="mt-1 text-2xl font-black text-emerald-400">
                                    {posCalc.standardLots.toFixed(2)}
                                </div>
                            </div>
                            <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                                    {isEn ? 'Mini Lots (0.1)' : 'Mini Lotes (0.1)'}
                                </span>
                                <div className="mt-1 text-lg font-bold text-fg">
                                    {posCalc.miniLots.toFixed(2)}
                                </div>
                            </div>
                            <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                                    {isEn ? 'Micro Lots (0.01)' : 'Micro Lotes (0.01)'}
                                </span>
                                <div className="mt-1 text-lg font-bold text-fg">
                                    {posCalc.microLots.toFixed(1)}
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 2. Expectancy & Risk-Reward */}
                <section className="rounded-3xl border border-line bg-surface/85 p-6 sm:p-8 shadow-panel">
                    <div className="mb-6 flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                            <TrendingUp size={20} aria-hidden />
                        </span>
                        <div>
                            <h2 className="text-xl font-bold text-fg">
                                {isEn ? '2. Trading Expectancy & Profit Factor Calculator' : '2. Expectativa Matemática & Profit Factor'}
                            </h2>
                            <p className="text-xs text-fg-muted">
                                {isEn
                                    ? 'Evaluate whether your strategy has a mathematical positive edge over 100 trades'
                                    : 'Verifique se sua taxa de acerto e risco-retorno geram expectativa positiva'}
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                        <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <label className="space-y-1.5">
                                <span className="text-xs font-semibold text-fg">
                                    {isEn ? 'Win Rate (%)' : 'Taxa de Acerto / Win Rate (%)'}
                                </span>
                                <input
                                    type="number"
                                    min={1}
                                    max={99}
                                    value={winRate}
                                    onChange={(e) => setWinRate(Number(e.target.value))}
                                    className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono text-fg focus:border-emerald-500 focus:outline-none"
                                />
                            </label>
                            <label className="space-y-1.5">
                                <span className="text-xs font-semibold text-fg">
                                    {isEn ? 'Average Winner (R)' : 'Ganho Médio (R-Múltiplo)'}
                                </span>
                                <input
                                    type="number"
                                    min={0.1}
                                    step={0.1}
                                    value={avgWinR}
                                    onChange={(e) => setAvgWinR(Number(e.target.value))}
                                    className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono text-fg focus:border-emerald-500 focus:outline-none"
                                />
                            </label>
                            <label className="space-y-1.5">
                                <span className="text-xs font-semibold text-fg">
                                    {isEn ? 'Average Loss (R)' : 'Perda Média (R)'}
                                </span>
                                <input
                                    type="number"
                                    min={0.1}
                                    step={0.1}
                                    value={avgLossR}
                                    onChange={(e) => setAvgLossR(Number(e.target.value))}
                                    className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono text-fg focus:border-emerald-500 focus:outline-none"
                                />
                            </label>
                            <label className="space-y-1.5">
                                <span className="text-xs font-semibold text-fg">
                                    {isEn ? 'Trades per Month' : 'Trades por Mês'}
                                </span>
                                <input
                                    type="number"
                                    min={1}
                                    value={tradesPerMonth}
                                    onChange={(e) => setTradesPerMonth(Number(e.target.value))}
                                    className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono text-fg focus:border-emerald-500 focus:outline-none"
                                />
                            </label>
                        </div>

                        <div className="lg:col-span-5 grid grid-cols-2 gap-3 rounded-2xl border border-sky-500/25 bg-canvas/85 p-5">
                            <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                                    {isEn ? 'Expectancy / Trade' : 'Expectativa / Trade'}
                                </span>
                                <div
                                    className={cn(
                                        'mt-1 text-2xl font-black',
                                        expCalc.expectancyR >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                    )}
                                >
                                    {expCalc.expectancyR >= 0 ? '+' : ''}
                                    {expCalc.expectancyR.toFixed(2)}R
                                </div>
                            </div>
                            <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                                    Profit Factor
                                </span>
                                <div className="mt-1 text-2xl font-black text-fg">
                                    {expCalc.profitFactor.toFixed(2)}
                                </div>
                            </div>
                            <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                                    {isEn ? 'Breakeven Win Rate' : 'Win Rate Empate'}
                                </span>
                                <div className="mt-1 text-lg font-bold text-fg-muted">
                                    {expCalc.breakevenWinRate.toFixed(1)}%
                                </div>
                            </div>
                            <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                                    {isEn ? 'Monthly Projected' : 'Projeção Mensal'}
                                </span>
                                <div
                                    className={cn(
                                        'mt-1 text-lg font-bold',
                                        expCalc.projectedMonthlyR >= 0 ? 'text-emerald-300' : 'text-rose-300'
                                    )}
                                >
                                    {expCalc.projectedMonthlyR >= 0 ? '+' : ''}
                                    {expCalc.projectedMonthlyR.toFixed(1)}R
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 3. Drawdown Recovery */}
                <section className="rounded-3xl border border-line bg-surface/85 p-6 sm:p-8 shadow-panel">
                    <div className="mb-6 flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
                            <ShieldAlert size={20} aria-hidden />
                        </span>
                        <div>
                            <h2 className="text-xl font-bold text-fg">
                                {isEn ? '3. Drawdown Recovery Calculator' : '3. Calculadora de Recuperação de Drawdown'}
                            </h2>
                            <p className="text-xs text-fg-muted">
                                {isEn
                                    ? 'See why strict daily loss limits save Prop Firm & personal accounts'
                                    : 'Veja matematicamente por que travar perdas diárias protege sua conta e Prop Firm'}
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-center">
                        <div className="lg:col-span-6 space-y-3">
                            <div className="flex justify-between text-xs font-bold">
                                <span className="text-fg">
                                    {isEn ? 'Current Account Drawdown' : 'Drawdown Atual da Conta'}
                                </span>
                                <span className="font-mono text-rose-400">-{ddCalc.dd}%</span>
                            </div>
                            <input
                                type="range"
                                min={1}
                                max={85}
                                value={drawdownPct}
                                onChange={(e) => setDrawdownPct(Number(e.target.value))}
                                className="w-full accent-emerald-500 cursor-pointer"
                            />
                            <div className="flex flex-wrap gap-2 pt-1">
                                {[5, 10, 20, 35, 50].map((preset) => (
                                    <button
                                        key={preset}
                                        type="button"
                                        onClick={() => setDrawdownPct(preset)}
                                        className={cn(
                                            'rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer',
                                            drawdownPct === preset
                                                ? 'bg-emerald-500 text-slate-950'
                                                : 'border border-line bg-canvas text-fg-muted'
                                        )}
                                    >
                                        -{preset}%
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="lg:col-span-6 rounded-2xl border border-rose-500/25 bg-canvas/85 p-5 space-y-2">
                            <div className="text-xs font-bold uppercase tracking-wider text-fg-subtle">
                                {isEn ? 'Return Required to Break Even' : 'Retorno Necessário para Empatar'}
                            </div>
                            <div className="text-3xl font-black text-emerald-400">
                                +{ddCalc.requiredGainPct.toFixed(1)}%
                            </div>
                            <p className="text-xs text-fg-muted leading-relaxed">
                                {isEn
                                    ? `A ${ddCalc.dd}% loss requires +${ddCalc.requiredGainPct.toFixed(1)}% gain on remaining capital just to return to baseline. Keep Torex AI anti-tilt alerts active to cap daily drawdowns.`
                                    : `Uma queda de ${ddCalc.dd}% exige +${ddCalc.requiredGainPct.toFixed(1)}% de ganho apenas para voltar ao zero a zero. Mantenha os alertas do Torex AI ativos.`}
                            </p>
                        </div>
                    </div>
                </section>
            </div>

            {/* Footer CTA */}
            <div className="mt-12 rounded-3xl border border-emerald-500/25 bg-gradient-to-r from-[#091815] to-[#0B1424] p-7 sm:p-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                    <h2 className="text-xl font-bold text-fg">
                        {isEn
                            ? 'Track all R-multiples and drawdowns automatically'
                            : 'Acompanhe seu R-Múltiplo e Drawdown automaticamente'}
                    </h2>
                    <p className="text-xs sm:text-sm text-fg-muted">
                        {isEn
                            ? 'Connect MT5, Deriv, or CSV files and let Torex Journal compute real expectancy per setup.'
                            : 'Conecte MT5, Deriv ou arquivos CSV para o Torex Journal calcular sua expectativa por setup automaticamente.'}
                    </p>
                </div>
                <Link
                    to="/register"
                    className={buttonVariants({ variant: 'brand', size: 'lg', pill: true })}
                >
                    {isEn ? 'Start Free Account' : 'Criar Conta Gratuita'}
                    <ArrowRight size={15} aria-hidden />
                </Link>
            </div>
        </SolutionPublicLayout>
    );
};
