import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { usePageSeo } from '../../lib/seo';
import { LegalPageLayout } from './LegalPageLayout';

export const RefundPolicy = () => {
    const { locale } = useLocale();
    const isEn = locale === 'en';

    usePageSeo({
        title: isEn
            ? 'Refund & Cancellation Policy — Torex Journal'
            : 'Política de Reembolso e Cancelamento — Torex Journal',
        description: isEn
            ? 'Torex Journal 7-day initial purchase refund guarantee, subscription cancellation rules, and processing times for Stripe, M-Pesa, e-Mola, and Crypto.'
            : 'Garantia de reembolso de 7 dias na primeira compra do Torex Journal, regras de cancelamento de assinatura e prazos por método de pagamento.',
        keywords: 'torex journal refund policy, politica de reembolso, cancelamento assinatura, m-pesa, stripe',
        lang: isEn ? 'en' : 'pt',
        canonicalPath: '/refund-policy',
        ptPath: '/refund-policy',
        enPath: '/refund-policy',
    });

    const sections = isEn
        ? [
              { id: 'guarantee', label: '1. 7-Day Refund Guarantee' },
              { id: 'exceptions', label: '2. Eligibility & Exceptions' },
              { id: 'cancellation', label: '3. Subscription Cancellation' },
              { id: 'timelines', label: '4. Processing Timelines' },
              { id: 'request', label: '5. How to Request a Refund' },
          ]
        : [
              { id: 'guarantee', label: '1. Garantia de 7 Dias' },
              { id: 'exceptions', label: '2. Elegibilidade & Exceções' },
              { id: 'cancellation', label: '3. Cancelamento de Renovação' },
              { id: 'timelines', label: '4. Prazos de Estorno' },
              { id: 'request', label: '5. Como Solicitar Reembolso' },
          ];

    return (
        <LegalPageLayout
            category={isEn ? 'Billing & Consumer Protection' : 'Faturamento & Proteção ao Assinante'}
            title={isEn ? 'Refund & Cancellation Policy' : 'Política de Reembolso e Cancelamento'}
            subtitle={
                isEn
                    ? 'Transparent terms governing our 7-day first-purchase refund guarantee, subscription cancellations, and settlement timelines across global payment methods.'
                    : 'Termos transparentes que regem nossa garantia de 7 dias na primeira assinatura, cancelamentos automáticos e prazos de devolução por método.'
            }
            lastUpdated={isEn ? 'Last Updated: December 15, 2026' : 'Última Atualização: 15 de Dezembro de 2026'}
            jurisdiction={isEn ? 'Applies to All Global Subscriptions' : 'Aplicável a Todas as Assinaturas'}
            sections={sections}
        >
            {isEn ? (
                <>
                    <section id="guarantee" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">1. 7-Day First-Purchase Refund Window</h2>
                        <p>
                            We stand behind the quality of <strong>Torex Journal</strong>. Every new subscriber receives a <strong>7-calendar-day refund guarantee</strong> calculated from the timestamp of the initial paid subscription charge, subject to the fair-use safeguards below.
                        </p>
                    </section>

                    <section id="exceptions" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">2. Fair-Use Eligibility &amp; Exceptions</h2>
                        <p>Refund requests may be declined when objective platform evidence shows:</p>
                        <ul className="list-disc pl-5 space-y-1.5">
                            <li>Bulk historical extraction (importing thousands of trades or running exhaustive backtest exports immediately after purchase) followed by immediate cancellation solely to extract workspace outputs.</li>
                            <li>Recurring renewal cycles (automatic or manual renewals after the initial 7-day window has closed).</li>
                            <li>Accounts suspended for verified breach of our Terms of Service (credential sharing, automated scraping, or payment chargeback abuse).</li>
                        </ul>
                    </section>

                    <section id="cancellation" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">3. Canceling Auto-Renewal</h2>
                        <p>
                            You may cancel recurring billing at any time from your workspace under <strong>Settings → Billing &amp; Subscription</strong>. Cancellation immediately stops future charges while keeping your Pro/Basic/Premium access active until the final day of the current paid cycle.
                        </p>
                    </section>

                    <section id="timelines" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">4. Settlement Timelines by Payment Method</h2>
                        <ul className="list-disc pl-5 space-y-1.5">
                            <li><strong>Stripe (Card / PIX / MB WAY / European Wallets):</strong> Processed back to the original funding instrument within 5–10 business days depending on the issuing bank.</li>
                            <li><strong>ePay Mobile Money (M-Pesa / e-Mola):</strong> Verified mobile-number settlement within 24–72 business hours.</li>
                            <li><strong>Cryptocurrency (NOWPayments):</strong> Settled in equivalent USDT/asset after deducting standard on-chain network fees.</li>
                        </ul>
                    </section>

                    <section id="request" className="scroll-mt-28 space-y-3">
                        <h2 className="text-lg font-bold text-fg">5. How to Request a Refund</h2>
                        <p>
                            Email <a href="mailto:info@torexjournal.com" className="font-semibold text-emerald-400 hover:underline">info@torexjournal.com</a> or open a billing request on our Contact page with your registered account email and payment reference within 7 days of purchase.
                        </p>
                        <Link
                            to="/contact"
                            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 transition-colors"
                        >
                            <span>Submit Billing Request</span>
                            <ArrowRight size={14} aria-hidden />
                        </Link>
                    </section>
                </>
            ) : (
                <>
                    <section id="guarantee" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">1. Garantia de Reembolso de 7 Dias na Primeira Compra</h2>
                        <p>
                            Confiamos na entrega do <strong>Torex Journal</strong>. Todo novo assinante dispõe de um prazo de <strong>7 dias corridos de garantia de reembolso</strong> a partir da data da primeira assinatura paga, alinhado às normas de proteção ao consumidor e às diretrizes de uso justo abaixo.
                        </p>
                    </section>

                    <section id="exceptions" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">2. Critérios de Elegibilidade e Exceções</h2>
                        <p>Um pedido de reembolso poderá ser recusado caso seja constatado:</p>
                        <ul className="list-disc pl-5 space-y-1.5">
                            <li>Uso intensivo para extração massiva (importação em lote de milhares de trades ou geração exaustiva de relatórios logo após o pagamento) com cancelamento imediato visando apenas extrair resultados.</li>
                            <li>Cobranças referentes a ciclos de renovação recorrente posteriores à janela inicial de 7 dias da primeira assinatura.</li>
                            <li>Suspensão da conta por violação confirmada dos Termos de Uso (compartilhamento de login, scraping automatizado ou fraude).</li>
                        </ul>
                    </section>

                    <section id="cancellation" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">3. Cancelamento da Renovação Automática</h2>
                        <p>
                            Você pode cancelar a renovação a qualquer momento no seu painel em <strong>Configurações → Assinatura e Faturamento</strong>. O cancelamento interrompe cobranças futuras sem cancelar o seu acesso imediato — o seu plano permanece ativo até o último dia do período já pago.
                        </p>
                    </section>

                    <section id="timelines" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">4. Prazos de Estorno por Método de Pagamento</h2>
                        <ul className="list-disc pl-5 space-y-1.5">
                            <li><strong>Stripe (Cartão / PIX / MB WAY / Métodos Europeus):</strong> Estorno automático para o mesmo instrumento em 5 a 10 dias úteis conforme o banco emissor.</li>
                            <li><strong>ePay Mobile Money (M-Pesa / e-Mola):</strong> Devolução verificada para o mesmo número móvel em 24 a 72 horas úteis.</li>
                            <li><strong>Criptomoedas (NOWPayments):</strong> Estorno em USDT/ativo equivalente descontada apenas a taxa padrão da rede blockchain.</li>
                        </ul>
                    </section>

                    <section id="request" className="scroll-mt-28 space-y-3">
                        <h2 className="text-lg font-bold text-fg">5. Como Solicitar Reembolso</h2>
                        <p>
                            Envie uma mensagem para <a href="mailto:info@torexjournal.com" className="font-semibold text-emerald-400 hover:underline">info@torexjournal.com</a> ou utilize nosso formulário de contacto informando o e-mail da conta e a referência da transação dentro de 7 dias após a compra.
                        </p>
                        <Link
                            to="/contato"
                            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 transition-colors"
                        >
                            <span>Abrir Solicitação de Reembolso</span>
                            <ArrowRight size={14} aria-hidden />
                        </Link>
                    </section>
                </>
            )}
        </LegalPageLayout>
    );
};
