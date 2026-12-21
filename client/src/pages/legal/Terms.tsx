import { Link } from 'react-router-dom';
import { useLocale } from '../../context/LocaleContext';
import { usePageSeo } from '../../lib/seo';
import { LegalPageLayout } from './LegalPageLayout';

export const Terms = () => {
    const { locale } = useLocale();
    const isEn = locale === 'en';

    usePageSeo({
        title: isEn
            ? 'Terms & Conditions of Use — Torex Journal'
            : 'Termos e Condições de Uso — Torex Journal',
        description: isEn
            ? 'Terms of Service governing access to Torex Journal SaaS analytics, Market Replay backtesting, MT5/Deriv API sync, and recurring billing.'
            : 'Termos e Condições de Uso aplicáveis ao software SaaS Torex Journal, Backtesting Replay, sincronização MT5/Deriv e assinaturas.',
        keywords: 'torex journal terms, termos de uso, saas trading journal agreement',
        lang: isEn ? 'en' : 'pt',
        canonicalPath: '/terms',
        ptPath: '/terms',
        enPath: '/terms',
    });

    const sections = isEn
        ? [
              { id: 'acceptance', label: '1. Acceptance & Eligibility' },
              { id: 'scope', label: '2. Analytical Software Scope' },
              { id: 'liability', label: '3. Limitation of Liability' },
              { id: 'ip-conduct', label: '4. IP & Acceptable Use' },
              { id: 'billing', label: '5. Subscriptions & Broker APIs' },
              { id: 'law', label: '6. Governing Law & Arbitration' },
          ]
        : [
              { id: 'acceptance', label: '1. Aceitação & Elegibilidade' },
              { id: 'scope', label: '2. Natureza Não Consultiva' },
              { id: 'liability', label: '3. Limitação de Responsabilidade' },
              { id: 'ip-conduct', label: '4. Propriedade & Uso Proibido' },
              { id: 'billing', label: '5. Assinaturas & APIs' },
              { id: 'law', label: '6. Lei Aplicável & Arbitragem' },
          ];

    return (
        <LegalPageLayout
            category={isEn ? 'SaaS Service Agreement' : 'Contrato de Uso SaaS'}
            title={isEn ? 'Terms & Conditions of Use' : 'Termos e Condições de Uso'}
            subtitle={
                isEn
                    ? 'By creating a workspace or subscribing to Torex Journal, you agree to the service scope, acceptable use, and billing rules set out below.'
                    : 'Ao acessar ou assinar o Torex Journal, você concorda com o escopo tecnológico do serviço, regras de conduta e faturamento descritos abaixo.'
            }
            lastUpdated={isEn ? 'Last Updated: December 15, 2026' : 'Última Atualização: 15 de Dezembro de 2026'}
            jurisdiction={isEn ? 'Global Commercial Terms' : 'Termos Comerciais Globais'}
            sections={sections}
        >
            {isEn ? (
                <>
                    <section id="acceptance" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">1. Acceptance &amp; Eligibility</h2>
                        <p>
                            By using <strong>Torex Journal</strong>, you agree to be bound by these Terms of Service. Access is strictly restricted to individuals aged 18 or older and duly organized business entities legally authorized to enter binding contracts.
                        </p>
                    </section>

                    <section id="scope" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">2. Service Description &amp; Non-Advisory Scope</h2>
                        <p>
                            Torex Journal is a cloud-based software workspace for execution journaling, historical Market Replay backtesting, and quantitative behavioral telemetry. Torex Journal does <strong>NOT</strong> provide investment, tax, or legal advice, and does not execute live market orders. You retain sole responsibility for all capital allocation and trading decisions.
                        </p>
                    </section>

                    <section id="liability" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">3. Limitation of Liability</h2>
                        <p>
                            Torex Journal&apos;s aggregate liability arising under this agreement shall not exceed the total subscription fees paid by the customer during the twelve (12) months immediately preceding the claim event. We are not liable for trading losses, external broker API downtime, or third-party data feed discrepancies.
                        </p>
                    </section>

                    <section id="ip-conduct" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">4. Intellectual Property &amp; Prohibited Conduct</h2>
                        <p>
                            All platform software, interface systems, and AI engines remain the exclusive property of Torex Journal. Users may not reverse engineer, scrape, automate unauthorized access, or share individual workspace credentials across unapproved parties.
                        </p>
                    </section>

                    <section id="billing" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">5. Billing, Renewals &amp; Broker APIs</h2>
                        <p>
                            Subscriptions bill according to your chosen cycle (Weekly 7 days, Biweekly 14 days, Monthly, Quarterly, or Yearly) and are governed by our{' '}
                            <Link to="/refund-policy" className="font-semibold text-emerald-400 hover:underline">
                                Refund Policy
                            </Link>. You warrant legal authorization to import trade executions from connected brokers or prop firms.
                        </p>
                    </section>

                    <section id="law" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">6. Governing Law &amp; Arbitration</h2>
                        <p>
                            These Terms are governed by commercial principles applicable to our operating jurisdiction. Any dispute unresolved by good-faith support negotiation shall be settled through binding commercial arbitration.
                        </p>
                    </section>

                    <div className="pt-4 border-t border-line flex flex-wrap gap-3">
                        <Link
                            to="/register"
                            className="inline-flex items-center rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 transition-colors"
                        >
                            Accept &amp; Create Account
                        </Link>
                    </div>
                </>
            ) : (
                <>
                    <section id="acceptance" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">1. Aceitação e Elegibilidade</h2>
                        <p>
                            Ao utilizar o <strong>Torex Journal</strong>, você concorda integralmente com estes Termos de Uso. O serviço destina-se exclusivamente a maiores de 18 anos ou pessoas jurídicas com plena capacidade legal para contratar.
                        </p>
                    </section>

                    <section id="scope" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">2. Descrição do Serviço e Natureza Não Consultiva</h2>
                        <p>
                            O Torex Journal é um software em nuvem para diário de operações, backtesting com replay de mercado e telemetria comportamental por IA. A plataforma <strong>NÃO</strong> fornece consultoria de investimentos, sinais de compra/venda ou execução de ordens reais. Toda decisão financeira pertence exclusivamente ao Usuário.
                        </p>
                    </section>

                    <section id="liability" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">3. Limitação de Responsabilidade</h2>
                        <p>
                            A responsabilidade agregada do Torex Journal relacionada ao serviço limita-se ao montante total pago pelo cliente nos 12 (doze) meses anteriores ao evento. Não nos responsabilizamos por perdas financeiras de mercado, quedas de servidores de corretoras ou inconsistências de dados importados de terceiros.
                        </p>
                    </section>

                    <section id="ip-conduct" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">4. Propriedade Intelectual e Uso Proibido</h2>
                        <p>
                            Todo o código, arquitetura analítica, design e marca Torex Journal pertencem exclusivamente à plataforma. É proibido realizar engenharia reversa, extração automatizada (scraping), uso fraudulento ou compartilhamento comercial não autorizado de credenciais.
                        </p>
                    </section>

                    <section id="billing" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">5. Assinaturas Recorrentes e APIs de Corretoras</h2>
                        <p>
                            Os planos são cobrados conforme o ciclo selecionado (Semanal 7 dias, Bissemanal 14 dias, Mensal, Trimestral ou Anual) e seguem nossa{' '}
                            <Link to="/refund-policy" className="font-semibold text-emerald-400 hover:underline">
                                Política de Reembolso
                            </Link>. O Usuário garante possuir autorização legítima para importar dados das contas conectadas.
                        </p>
                    </section>

                    <section id="law" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">6. Lei Aplicável e Arbitragem</h2>
                        <p>
                            Estes Termos são interpretados segundo princípios comerciais aplicáveis à nossa jurisdição operacional. Divergências não resolvidas amigavelmente serão dirimidas por arbitragem comercial vinculativa.
                        </p>
                    </section>

                    <div className="pt-4 border-t border-line flex flex-wrap gap-3">
                        <Link
                            to="/register"
                            className="inline-flex items-center rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 transition-colors"
                        >
                            Aceitar e Criar Conta
                        </Link>
                    </div>
                </>
            )}
        </LegalPageLayout>
    );
};
