import { Link } from 'react-router-dom';
import {
    AlertTriangle,
    ArrowRight,
    Cookie,
    FileText,
    Globe2,
    Lock,
    RefreshCcw,
    Shield,
} from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { usePageSeo } from '../../lib/seo';
import { LegalPageLayout } from './LegalPageLayout';

export const LegalHub = () => {
    const { locale } = useLocale();
    const isEn = locale === 'en';

    usePageSeo({
        title: isEn
            ? 'Legal & Compliance Center — Privacy, Terms & Refund Policy | Torex Journal'
            : 'Central Legal e Privacidade — Privacidade, Termos & Reembolso | Torex Journal',
        description: isEn
            ? 'Official Torex Journal Legal Center: Privacy Policy, 7-Day Refund Policy, Cookie Controls, Terms of Service, and Financial Market Risk Disclosure.'
            : 'Central Legal oficial do Torex Journal: Política de Privacidade (GDPR/LGPD), Política de Reembolso de 7 dias, Cookies, Termos de Uso e Aviso de Risco.',
        keywords:
            'torex journal legal, privacy policy, refund policy, terms of use, cookie policy, trading platform compliance, lgpd, gdpr',
        lang: isEn ? 'en' : 'pt',
        canonicalPath: '/legal',
        ptPath: '/legal',
        enPath: '/legal',
    });

    const cards = [
        {
            to: '/privacy',
            icon: Shield,
            title: isEn ? 'Privacy Policy' : 'Política de Privacidade',
            badge: 'GDPR · LGPD',
            description: isEn
                ? 'How we collect, process, encrypt, and protect your account profile, payment records, and imported MT5/Deriv trades.'
                : 'Como coletamos, processamos com criptografia e protegemos os seus dados cadastrais, pagamentos e histórico de trades.',
        },
        {
            to: '/refund-policy',
            icon: RefreshCcw,
            title: isEn ? 'Refund & Cancellation Policy' : 'Política de Reembolso e Cancelamento',
            badge: isEn ? '7-Day Guarantee' : 'Garantia 7 Dias',
            description: isEn
                ? 'Clear rules on our 7-day initial refund guarantee, recurring cycle cancellations, and refund timelines by payment method.'
                : 'Regras claras sobre garantia de 7 dias na primeira compra, cancelamento de renovação e prazos de estorno por método.',
        },
        {
            to: '/cookies',
            icon: Cookie,
            title: isEn ? 'Cookie & Local Storage Policy' : 'Política de Cookies e Armazenamento',
            badge: isEn ? 'Interactive Controls' : 'Controlo Interativo',
            description: isEn
                ? 'Complete inventory of cookies/localStorage keys and interactive consent preferences for workspace & attribution.'
                : 'Inventário transparente de cookies e chaves locais com painel interativo para gerir preferências.',
        },
        {
            to: '/terms',
            icon: FileText,
            title: isEn ? 'Terms & Conditions of Use' : 'Termos e Condições de Uso',
            badge: isEn ? 'SaaS Agreement' : 'Contrato SaaS',
            description: isEn
                ? 'Software licensing, broker API terms, recurring billing rules, acceptable use, and dispute arbitration.'
                : 'Regras de licença de software, importação de corretoras, renovação recorrente, uso permitido e arbitragem.',
        },
        {
            to: '/risk-disclosure',
            icon: AlertTriangle,
            title: isEn ? 'Risk Disclosure & Disclaimer' : 'Aviso de Risco e Disclaimer',
            badge: isEn ? 'Non-Advisory' : 'Não Consultoria',
            description: isEn
                ? 'Critical market risk disclosures clarifying that Torex Journal is an analytical workspace and never financial advice.'
                : 'Esclarecimentos essenciais sobre risco de mercado, alavancagem e natureza exclusivamente analítica da plataforma.',
        },
    ];

    return (
        <LegalPageLayout
            category={isEn ? 'Transparency & Governance' : 'Transparência & Conformidade'}
            title={isEn ? 'Legal & Information Center' : 'Central Legal & Privacidade'}
            subtitle={
                isEn
                    ? 'Every policy, privacy safeguard, and billing commitment governing the Torex Journal workspace — written clearly without hidden clauses.'
                    : 'Todos os documentos legais, compromissos de proteção de dados e políticas comerciais que regem o Torex Journal — escritos com total clareza.'
            }
            lastUpdated={isEn ? 'Updated: December 2026' : 'Atualizado em: Dezembro de 2026'}
            jurisdiction={
                isEn ? 'Global Compliance · GDPR & LGPD Aligned' : 'Operação Global · Alinhado GDPR & LGPD'
            }
        >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {cards.map((card) => {
                    const Icon = card.icon;
                    return (
                        <Link
                            key={card.to}
                            to={card.to}
                            className="group flex flex-col justify-between rounded-2xl border border-line bg-canvas/70 p-5 transition-all hover:border-emerald-500/45 hover:bg-surface-2/60"
                        >
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
                                        <Icon size={18} aria-hidden />
                                    </span>
                                    <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                                        {card.badge}
                                    </span>
                                </div>
                                <h2 className="mt-4 text-base font-bold text-fg group-hover:text-emerald-300 transition-colors">
                                    {card.title}
                                </h2>
                                <p className="mt-2 text-xs leading-relaxed text-fg-muted">
                                    {card.description}
                                </p>
                            </div>
                            <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                                <span>{isEn ? 'Read full document' : 'Ler documento completo'}</span>
                                <ArrowRight size={13} aria-hidden />
                            </span>
                        </Link>
                    );
                })}
            </div>

            <section className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5 space-y-3">
                <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-fg">
                    <span className="inline-flex items-center gap-1.5">
                        <Lock size={14} className="text-emerald-400" />
                        {isEn ? 'Zero Strategy Resale Guarantee' : 'Garantia Zero Venda de Estratégias'}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <Globe2 size={14} className="text-sky-400" />
                        {isEn
                            ? 'Read-only Broker Sync Architecture'
                            : 'Sincronização em Modo Somente Leitura'}
                    </span>
                </div>
                <p className="text-xs leading-relaxed text-fg-muted">
                    {isEn
                        ? 'Your MT5 investor passwords, Deriv read-only tokens, and backtest setups are isolated and never sold, shared with proprietary desks, or exposed publicly.'
                        : 'Suas credenciais somente leitura de MT5, tokens Deriv e playbooks de backtesting são isolados por criptografia e nunca são vendidos ou expostos a terceiros.'}
                </p>
            </section>
        </LegalPageLayout>
    );
};
