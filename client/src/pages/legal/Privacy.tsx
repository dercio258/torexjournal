import { Link } from 'react-router-dom';
import { useLocale } from '../../context/LocaleContext';
import { usePageSeo } from '../../lib/seo';
import { LegalPageLayout } from './LegalPageLayout';

export const Privacy = () => {
    const { locale } = useLocale();
    const isEn = locale === 'en';

    usePageSeo({
        title: isEn ? 'Privacy Policy — Torex Journal' : 'Política de Privacidade — Torex Journal',
        description: isEn
            ? 'How Torex Journal collects, processes, encrypts, and protects user accounts, payment data, AI telemetry, and imported trading executions.'
            : 'Como o Torex Journal coleta, processa com criptografia e protege contas de usuários, pagamentos, telemetria de IA e histórico de trades.',
        keywords: 'torex journal privacy policy, politica de privacidade, gdpr, lgpd, protecao dados trading',
        lang: isEn ? 'en' : 'pt',
        canonicalPath: '/privacy',
        ptPath: '/privacy',
        enPath: '/privacy',
    });

    const sections = isEn
        ? [
              { id: 'scope', label: '1. Scope & Standards' },
              { id: 'collection', label: '2. Information We Collect' },
              { id: 'trading-ownership', label: '3. Trading Data Ownership' },
              { id: 'ai-processing', label: '4. Torex AI Processing' },
              { id: 'payments', label: '5. Payment Processors' },
              { id: 'security', label: '6. Encryption & Retention' },
              { id: 'rights', label: '7. Your Privacy Rights' },
          ]
        : [
              { id: 'scope', label: '1. Escopo & Conformidade' },
              { id: 'collection', label: '2. Dados Coletados' },
              { id: 'trading-ownership', label: '3. Propriedade dos Trades' },
              { id: 'ai-processing', label: '4. Processamento Torex AI' },
              { id: 'payments', label: '5. Parceiros de Pagamento' },
              { id: 'security', label: '6. Segurança & Retenção' },
              { id: 'rights', label: '7. Seus Direitos (GDPR/LGPD)' },
          ];

    return (
        <LegalPageLayout
            category={isEn ? 'Privacy & Data Protection' : 'Privacidade & Proteção de Dados'}
            title={isEn ? 'Privacy Policy' : 'Política de Privacidade'}
            subtitle={
                isEn
                    ? 'Torex Journal processes your execution history strictly to build private analytics and behavioral guardrails. We never sell user data or trading edges.'
                    : 'O Torex Journal processa o seu histórico de negociações estritamente para gerar estatísticas privadas e guardrails de IA. Nunca vendemos dados ou estratégias.'
            }
            lastUpdated={isEn ? 'Last Updated: December 15, 2026' : 'Última Atualização: 15 de Dezembro de 2026'}
            jurisdiction={isEn ? 'GDPR · LGPD · Mozambique & Global' : 'GDPR · LGPD · Moçambique & Global'}
            sections={sections}
        >
            {isEn ? (
                <>
                    <section id="scope" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">1. Scope & Regulatory Alignment</h2>
                        <p>
                            This Privacy Policy explains how <strong>Torex Journal</strong> (&quot;we&quot;, &quot;platform&quot;) collects, stores, and safeguards personal and execution telemetry across our web application, desktop PWA, MetaTrader 5 Expert Advisor, and APIs in compliance with the EU General Data Protection Regulation (GDPR), Brazil&apos;s LGPD, and international privacy frameworks.
                        </p>
                    </section>

                    <section id="collection" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">2. Information We Collect</h2>
                        <ul className="list-disc pl-5 space-y-1.5">
                            <li><strong>Account & Profile Data:</strong> Name, email address, hashed credentials, language preference, and security 2FA metadata.</li>
                            <li><strong>Trading Execution Data:</strong> Symbol, entry/exit timestamps, volume/lots, stop-loss, take-profit, commissions, swaps, MFE/MAE, and optional journal notes or chart screenshots uploaded by you.</li>
                            <li><strong>Billing Metadata:</strong> Plan tier, invoice references, currency, and payment status events (we never store raw full credit card PANs or CVVs).</li>
                            <li><strong>Security & Telemetry:</strong> IP address, session timestamps, push notification subscriptions (when enabled), and essential consent records.</li>
                        </ul>
                    </section>

                    <section id="trading-ownership" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">3. Trading Data Ownership & Read-Only Sync</h2>
                        <p>
                            All trading logs imported via MetaTrader 5 Investor access, Expert Advisor, Deriv API, or CSV/Excel uploads remain <strong>100% your intellectual property</strong>. Torex Journal acts solely as a Data Processor. We do not sell, lease, front-run, or distribute your strategies, trade flow, or performance to third parties or liquidity providers.
                        </p>
                    </section>

                    <section id="ai-processing" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">4. Torex AI & Behavioral Analytics Processing</h2>
                        <p>
                            When you invoke Torex AI session reviews or chat queries, your workspace metrics are evaluated to detect tilt, revenge trading, or execution leakage strictly inside your isolated user scope. Your individual trade logs are never exposed to other Torex Journal users.
                        </p>
                    </section>

                    <section id="payments" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">5. Payment Processors & Infrastructure Partners</h2>
                        <p>Limited operational data is shared strictly with certified processors to fulfill your subscription:</p>
                        <ul className="list-disc pl-5 space-y-1.5">
                            <li><strong>Stripe:</strong> Global cards, Apple/Google Pay, PIX, MB WAY, Satispay, Bancontact, EPS, and Amazon Pay.</li>
                            <li><strong>ePay (Mozambique):</strong> Local M-Pesa and e-Mola C2B mobile wallet settlements.</li>
                            <li><strong>NOWPayments &amp; PayFast:</strong> Multi-chain cryptocurrency invoices and South African EFT settlements.</li>
                        </ul>
                        <p>
                            For full details on cookies and storage keys, inspect our{' '}
                            <Link to="/cookies" className="font-semibold text-emerald-400 hover:underline">
                                Cookie &amp; Storage Policy
                            </Link>.
                        </p>
                    </section>

                    <section id="security" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">6. Encryption, Security & Retention</h2>
                        <p>
                            Data is transmitted over TLS encryption and stored with strict role-based isolation, JWT rotation, and hashed credentials. We retain active workspace data while your subscription or account remains open, or as required by accounting and tax obligations.
                        </p>
                    </section>

                    <section id="rights" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">7. Your Privacy Rights & Contact</h2>
                        <p>
                            You may request <strong>access</strong>, <strong>rectification</strong>, <strong>data portability</strong>, or <strong>permanent account erasure</strong> at any time via your account settings or by writing to{' '}
                            <a href="mailto:info@torexjournal.com" className="font-semibold text-emerald-400 hover:underline">
                                info@torexjournal.com
                            </a>.
                        </p>
                    </section>
                </>
            ) : (
                <>
                    <section id="scope" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">1. Escopo e Conformidade Regulatória</h2>
                        <p>
                            Esta Política de Privacidade descreve como o <strong>Torex Journal</strong> (&quot;nós&quot;, &quot;plataforma&quot;) coleta, processa, armazena e protege dados cadastrais e telemetria operacional na nossa plataforma web, PWA, Expert Advisor MT5 e APIs, em conformidade com o GDPR europeu, a LGPD do Brasil e padrões internacionais de proteção de dados.
                        </p>
                    </section>

                    <section id="collection" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">2. Informações que Coletamos</h2>
                        <ul className="list-disc pl-5 space-y-1.5">
                            <li><strong>Dados de Conta e Perfil:</strong> Nome completo, e-mail, senha criptografada, preferência de idioma e configuração de 2FA.</li>
                            <li><strong>Dados de Execução (Trading):</strong> Ativo/par, horários de abertura e fecho, lotes, Stop Loss, Take Profit, comissões, swaps, MFE/MAE, anotações e imagens anexadas no diário.</li>
                            <li><strong>Metadados de Faturamento:</strong> Plano contratado, ciclo, moeda de referência e confirmações de gateway (nunca armazenamos números completos de cartão ou CVV nos nossos servidores).</li>
                            <li><strong>Segurança e Telemetria:</strong> Endereço IP, registros de sessão, tokens de notificação push (quando autorizados) e preferências de cookies.</li>
                        </ul>
                    </section>

                    <section id="trading-ownership" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">3. Propriedade dos Dados de Trading &amp; Sync Somente Leitura</h2>
                        <p>
                            Todo histórico importado via senha de investidor MT5, Expert Advisor, API Deriv ou arquivos CSV/Excel pertence <strong>100% ao Trader</strong>. O Torex Journal atua exclusivamente como Processador de Dados para gerar os seus gráficos e relatórios privados. Jamais vendemos, compartilhamos ou exploramos o seu fluxo de ordens ou estratégias.
                        </p>
                    </section>

                    <section id="ai-processing" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">4. Processamento no Torex AI</h2>
                        <p>
                            Quando você utiliza o Torex AI para revisar sessões ou identificar padrões comportamentais (Tilt, overtrading, fuga de plano), a análise ocorre de forma isolada dentro do contexto da sua própria conta. Os seus dados individuais nunca são expostos a outros usuários da plataforma.
                        </p>
                    </section>

                    <section id="payments" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">5. Parceiros de Pagamento e Infraestrutura</h2>
                        <p>Compartilhamos dados estritamente necessários com processadores certificados para faturamento:</p>
                        <ul className="list-disc pl-5 space-y-1.5">
                            <li><strong>Stripe:</strong> Cartões internacionais, Apple/Google Pay, PIX, MB WAY, Satispay, Bancontact, EPS e Amazon Pay.</li>
                            <li><strong>ePay (Moçambique):</strong> Pagamentos móveis locais via M-Pesa e e-Mola C2B.</li>
                            <li><strong>NOWPayments &amp; PayFast:</strong> Criptomoedas (USDT, BTC, ETH, LTC) e transferências na África do Sul.</li>
                        </ul>
                        <p>
                            Para conhecer cada chave gravada no seu navegador e gerir consentimentos, acesse nossa{' '}
                            <Link to="/cookies" className="font-semibold text-emerald-400 hover:underline">
                                Política de Cookies
                            </Link>.
                        </p>
                    </section>

                    <section id="security" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">6. Criptografia, Segurança e Retenção</h2>
                        <p>
                            Toda comunicação utiliza tráfego encriptado TLS, autenticação JWT isolada e controles rígidos de acesso administrativo com auditoria. Mantemos os seus registros enquanto a sua conta permanecer ativa ou pelo prazo legal tributário aplicável.
                        </p>
                    </section>

                    <section id="rights" className="scroll-mt-28 space-y-2">
                        <h2 className="text-lg font-bold text-fg">7. Direitos do Titular e Contacto DPO</h2>
                        <p>
                            Você pode exercer os seus direitos de <strong>acesso</strong>, <strong>correção</strong>, <strong>portabilidade</strong> ou <strong>exclusão definitiva</strong> da conta diretamente pelo suporte em{' '}
                            <a href="mailto:info@torexjournal.com" className="font-semibold text-emerald-400 hover:underline">
                                info@torexjournal.com
                            </a>.
                        </p>
                    </section>
                </>
            )}
        </LegalPageLayout>
    );
};
