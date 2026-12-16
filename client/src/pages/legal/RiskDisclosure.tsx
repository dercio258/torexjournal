import { AlertTriangle } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { usePageSeo } from '../../lib/seo';
import { LegalPageLayout } from './LegalPageLayout';

export const RiskDisclosure = () => {
    const { locale } = useLocale();
    const isEn = locale === 'en';

    usePageSeo({
        title: isEn
            ? 'Risk Disclosure & Disclaimer — Torex Journal'
            : 'Aviso de Risco e Disclaimer — Torex Journal',
        description: isEn
            ? 'Important risk disclosures for Forex, CFD, Crypto, and Futures traders using Torex Journal analytics and backtesting simulation.'
            : 'Aviso legal de risco para operadores de Forex, Ouro, Índices Sintéticos e Cripto que utilizam o Torex Journal.',
        keywords: 'trading risk disclosure, aviso de risco forex, disclaimer trading journal',
        lang: isEn ? 'en' : 'pt',
        canonicalPath: '/risk-disclosure',
        ptPath: '/risk-disclosure',
        enPath: '/risk-disclosure',
    });

    const sections = isEn
        ? [
              { id: 'market-risk', label: '1. Leveraged Market Risk' },
              { id: 'backtesting', label: '2. Hypothetical & Simulated Data' },
              { id: 'disclaimer', label: '3. Professional Non-Advisory Status' },
          ]
        : [
              { id: 'market-risk', label: '1. Risco de Mercado & Alavancagem' },
              { id: 'backtesting', label: '2. Simulações e Resultados Passados' },
              { id: 'disclaimer', label: '3. Natureza Não Consultiva' },
          ];

    return (
        <LegalPageLayout
            category={isEn ? 'Financial Risk Warning' : 'Aviso Legal Financeiro'}
            title={isEn ? 'Risk Disclosure & Disclaimer' : 'Aviso de Risco e Disclaimer Profissional'}
            subtitle={
                isEn
                    ? 'Trading leveraged financial instruments involves substantial risk of loss. Review our non-advisory software disclosures before operating live capital.'
                    : 'Operar instrumentos alavancados envolve risco elevado de perda. Leia atentamente este aviso antes de tomar decisões com capital real.'
            }
            lastUpdated={isEn ? 'Last Updated: December 15, 2026' : 'Última Atualização: 15 de Dezembro de 2026'}
            jurisdiction={isEn ? 'Informational & Educational Scope' : 'Software Educacional & Analítico'}
            sections={sections}
        >
            <div className="flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs font-semibold text-rose-300">
                <AlertTriangle size={18} className="shrink-0 mt-0.5" aria-hidden />
                <span>
                    {isEn
                        ? 'IMPORTANT: Never trade with capital you cannot afford to lose. Past results or historical simulations do not guarantee future profits.'
                        : 'IMPORTANTE: Nunca opere com capital que não possa perder. Resultados passados ou sessões de backtesting não garantem rentabilidade futura.'}
                </span>
            </div>

            {isEn ? (
                <>
                    <section id="market-risk" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">1. High Risk of Financial Loss</h2>
                        <p>
                            Trading Forex, Commodities (XAUUSD), Indices, Synthetic Assets, Futures, and Cryptocurrencies carries substantial financial risk. Leverage magnifies both favorable and adverse price swings and can result in partial or full capital loss.
                        </p>
                    </section>

                    <section id="backtesting" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">2. Hypothetical &amp; Historical Performance</h2>
                        <p>
                            Market replay sessions, backtesting reports, and AI behavioral diagnostics displayed in <strong>Torex Journal</strong> reflect historical or user-submitted data. Simulated testing cannot fully capture live market slippage, spread expansion, or emotional execution pressure.
                        </p>
                    </section>

                    <section id="disclaimer" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">3. Professional Non-Advisory Status</h2>
                        <ul className="list-disc pl-5 space-y-1.5">
                            <li><strong>Not a Broker:</strong> We never hold client funds, intermediate orders, or custody capital.</li>
                            <li><strong>Not Financial Advice:</strong> No metric, AI message, or academy lesson constitutes a buy/sell recommendation.</li>
                            <li><strong>No Live Execution:</strong> Torex Journal operates purely as an analytics, journaling, and backtest replay software tool.</li>
                        </ul>
                    </section>
                </>
            ) : (
                <>
                    <section id="market-risk" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">1. Risco de Mercado e Alavancagem</h2>
                        <p>
                            A negociação de Forex, Ouro (XAUUSD), Índices, Índices Sintéticos, Futuros e Criptomoedas envolve alto grau de risco financeiro. A alavancagem potencializa tanto ganhos quanto perdas e pode levar à perda parcial ou total do capital alocado.
                        </p>
                    </section>

                    <section id="backtesting" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">2. Resultados Simulados e Backtesting Histórico</h2>
                        <p>
                            Sessões de Market Replay, estatísticas de backtesting e diagnósticos do Torex AI baseiam-se em dados históricos ou registros importados. Simulações não garantem liquidez, spreads idênticos nem execução psicológica equivalente em conta real.
                        </p>
                    </section>

                    <section id="disclaimer" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">3. Disclaimer Profissional — Natureza Não Consultiva</h2>
                        <ul className="list-disc pl-5 space-y-1.5">
                            <li><strong>Não somos Corretora:</strong> Não custodiamos fundos, não abrimos contas de corretagem e não intermediamos ordens.</li>
                            <li><strong>Não é Recomendação Financeira:</strong> Nenhuma métrica, resposta da IA ou módulo da Universidade Torex constitui sinal de investimento.</li>
                            <li><strong>Uso Educacional e Analítico:</strong> O Torex Journal atua exclusivamente como diário quantitativo e laboratório de simulação sob soberania total do Usuário.</li>
                        </ul>
                    </section>
                </>
            )}
        </LegalPageLayout>
    );
};
