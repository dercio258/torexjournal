import { Fragment, useEffect, useMemo, useState } from 'react';
import {
    ArrowRight,
    Check,
    ChevronDown,
    Minus,
    ShieldCheck,
    Sparkles,
    Star,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useLocale } from '../context/LocaleContext';
import {
    FALLBACK_WORKSPACE_PLANS,
    WORKSPACE_BILLING_CYCLES,
    calculatePlanCyclePricing,
    getCycleDisplayLabel,
    getCycleUnitLabel,
    getMaxDiscountForCycle,
    normalizeWorkspacePlansCatalog,
    type WorkspaceBillingCycle,
    type WorkspacePlanConfig,
    type WorkspacePlanTier,
} from '../lib/pricingPlans';
import { usePageSeo } from '../lib/seo';
import { buttonVariants } from '../components/ui/Button';
import { SolutionPublicLayout } from './solutions/SolutionPublicLayout';
import { cn } from '../lib/cn';

type MatrixCellValue = boolean | string;

interface MatrixRow {
    feature: string;
    basic: MatrixCellValue;
    pro: MatrixCellValue;
    premium: MatrixCellValue;
}

interface MatrixCategory {
    title: string;
    rows: MatrixRow[];
}

export const Pricing = ({ locale: propLocale }: { locale?: 'pt' | 'en' }) => {
    const { locale: ctxLocale } = useLocale();
    const { isAuthenticated, user } = useAuth();
    const locale = propLocale || ctxLocale;
    const isEn = locale === 'en';

    const [billingCycle, setBillingCycle] = useState<WorkspaceBillingCycle>('MONTHLY');
    const [plans, setPlans] = useState<WorkspacePlanConfig[]>(() =>
        normalizeWorkspacePlansCatalog(FALLBACK_WORKSPACE_PLANS, isEn)
    );
    const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

    useEffect(() => {
        setPlans(normalizeWorkspacePlansCatalog(FALLBACK_WORKSPACE_PLANS, isEn));
        let active = true;
        api.get('/payment/plans')
            .then((res) => {
                if (!active) return;
                const payload = Array.isArray(res.data) ? res.data : res.data?.plans;
                if (Array.isArray(payload) && payload.length > 0) {
                    setPlans(normalizeWorkspacePlansCatalog(payload, isEn));
                }
            })
            .catch(() => {
                // Keep immediate fallback catalog on network error
            });
        return () => {
            active = false;
        };
    }, [isEn]);

    const cyclePricingMap = useMemo(() => {
        const record: Record<WorkspacePlanTier, ReturnType<typeof calculatePlanCyclePricing>> = {
            BASIC: calculatePlanCyclePricing(
                plans.find((p) => p.tier === 'BASIC'),
                billingCycle
            ),
            PRO: calculatePlanCyclePricing(
                plans.find((p) => p.tier === 'PRO'),
                billingCycle
            ),
            PREMIUM: calculatePlanCyclePricing(
                plans.find((p) => p.tier === 'PREMIUM'),
                billingCycle
            ),
        };
        return record;
    }, [plans, billingCycle]);

    const faqs = useMemo(
        () =>
            isEn
                ? [
                      {
                          q: 'What is included in every Torex Journal plan?',
                          a: 'Every paid workspace includes automated trade synchronization (MT5 Cloud, MT5 EA, Deriv API, or CSV/XLSX), equity & drawdown analytics, global filtering, custom tags, MFE/MAE analysis, and encrypted storage.',
                      },
                      {
                          q: 'Can I switch between Monthly and Yearly billing or cancel anytime?',
                          a: 'Yes. You can switch billing cycles, upgrade your tier, or cancel auto-renewal directly inside Settings -> Billing & Plans without contacting support.',
                      },
                      {
                          q: 'Which payment methods do you accept globally?',
                          a: 'We support Visa/Mastercard, Apple/Google Pay, Amazon Pay, PIX (Brazil), MB WAY (Portugal), Satispay (Italy), Bancontact (Belgium), EPS (Austria), PayFast (South Africa), M-Pesa & e-Mola (Mozambique), and Crypto (USDT, BTC, ETH, LTC).',
                      },
                      {
                          q: 'Do you offer a refund guarantee?',
                          a: 'Yes! First-time subscribers benefit from a 7-calendar-day refund policy subject to fair-use terms. Full terms are published in our Refund Policy.',
                      },
                      {
                          q: 'Which brokers and prop firms are supported?',
                          a: 'Torex Journal connects with 500+ MT5 servers (Deriv, Exness, IC Markets, XM, Pepperstone, FTMO, FundedNext, Topstep, and more) plus universal CSV/Excel import.',
                      },
                  ]
                : [
                      {
                          q: 'O que está incluído em todos os planos do Torex Journal?',
                          a: 'Todos os planos pagos oferecem sincronização automática (MT5 Cloud, EA MT5, API Deriv ou CSV/XLSX), métricas avançadas de equity e drawdown, MFE/MAE, tags personalizadas e armazenamento criptografado.',
                      },
                      {
                          q: 'Posso mudar do plano Mensal para Anual ou cancelar a qualquer momento?',
                          a: 'Sim. Você pode fazer upgrade ou cancelar a renovação automática diretamente em Configurações -> Assinatura no seu painel sem precisar abrir ticket.',
                      },
                      {
                          q: 'Quais métodos de pagamento locais e globais são aceitos?',
                          a: 'Aceitamos M-Pesa e e-Mola (Moçambique), Cartões Visa/Mastercard, PIX (Brasil), MB WAY (Portugal), Amazon Pay, Satispay (Itália), Bancontact, EPS, PayFast e Criptomoedas (USDT, BTC, ETH).',
                      },
                      {
                          q: 'Existe garantia de reembolso?',
                          a: 'Sim! Oferecemos garantia de reembolso de 7 dias corridos na primeira compra, sujeita às diretrizes de uso justo detalhadas na nossa Política de Reembolso.',
                      },
                      {
                          q: 'Quais corretoras e Prop Firms funcionam no sistema?',
                          a: 'Conectamos com mais de 500 servidores MT5 (Deriv, Exness, IC Markets, XM, Pepperstone, FTMO, FundedNext e outras) em modo somente leitura, além de importação universal CSV/Excel.',
                      },
                  ],
        [isEn]
    );

    usePageSeo({
        title: isEn
            ? 'Pricing Plans (Basic, Pro & Premium) — Torex Journal'
            : 'Preços e Planos (Basic, Pro e Premium) — Torex Journal',
        description: isEn
            ? 'Transparent Torex Journal pricing for AI trading journaling, Market Replay backtesting, MT5/Deriv auto-sync, and Prop Firm risk analytics. Save up to 49% yearly.'
            : 'Planos transparentes do Torex Journal para diário de trading com IA, backtesting com replay de mercado e sincronização MT5/Deriv. Economize no plano anual.',
        keywords: isEn
            ? 'torex journal pricing, trading journal pricing, ai backtesting plans, mt5 journal cost, deriv analytics pricing'
            : 'precos torex journal, planos diario de trading, assinatura backtesting, preco torex ai, plano pro trading',
        lang: locale,
        canonicalPath: isEn ? '/pricing' : '/precos',
        ptPath: '/precos',
        enPath: '/pricing',
        ogImage: '/assets/seo/torex-ai-spotlight.jpg',
        structuredData: {
            '@context': 'https://schema.org',
            '@graph': [
                {
                    '@type': 'SoftwareApplication',
                    name: 'Torex Journal',
                    applicationCategory: 'FinanceApplication',
                    operatingSystem: 'Web, Windows, macOS, Android, iOS',
                    offers: plans.map((p) => {
                        const tierKey = (p.tier as WorkspacePlanTier) || 'BASIC';
                        const pricing = cyclePricingMap[tierKey];
                        return {
                            '@type': 'Offer',
                            name: `${tierKey} Plan (${getCycleDisplayLabel(billingCycle, true, true)})`,
                            priceCurrency: 'USD',
                            price: pricing.totalUsd.toFixed(2),
                            url: `https://torexjournal.com${isEn ? '/pricing' : '/precos'}`,
                        };
                    }),
                },
                {
                    '@type': 'FAQPage',
                    mainEntity: faqs.map((f) => ({
                        '@type': 'Question',
                        name: f.q,
                        acceptedAnswer: { '@type': 'Answer', text: f.a },
                    })),
                },
            ],
        },
    });

    const trustStats = isEn
        ? [
              { value: '500+', label: 'MT5 & Deriv Servers' },
              { value: '100K+', label: 'Audited Sessions' },
              { value: '4.9 ★', label: 'Trader Rating' },
              { value: '7 Days', label: 'Refund Guarantee' },
          ]
        : [
              { value: '+500', label: 'Servidores MT5 & Deriv' },
              { value: '+100K', label: 'Sessões Auditadas' },
              { value: '4.9 ★', label: 'Avaliação de Traders' },
              { value: '7 Dias', label: 'Garantia de Reembolso' },
          ];

    const planCardSections = useMemo(() => {
        const basicPlan = plans.find((p) => p.tier === 'BASIC');
        const proPlan = plans.find((p) => p.tier === 'PRO');
        const premiumPlan = plans.find((p) => p.tier === 'PREMIUM');

        return [
            {
                tier: 'BASIC' as WorkspacePlanTier,
                title: 'Basic',
                badge: null,
                subtitle: isEn
                    ? 'Best for new traders building consistent logging habits'
                    : 'Ideal para iniciantes estruturarem consistência no diário',
                groups: isEn
                    ? [
                          {
                              label: 'ACCOUNTS',
                              lines: [`Up to ${basicPlan?.maxTradingAccounts ?? 3} active trading accounts`],
                          },
                          {
                              label: 'TOREX AI',
                              lines: [
                                  `${(basicPlan?.aiDailyCredits ?? 100).toLocaleString('en-US')} AI credits / month`,
                                  'Behavioral journal diagnostics',
                              ],
                          },
                          {
                              label: 'BACKTESTING',
                              lines: ['Backtest (1 replay)'],
                          },
                          {
                              label: 'JOURNAL & REPORTS',
                              lines: ['Automated MT5 / Deriv & CSV Sync', 'Full operational analytics'],
                          },
                      ]
                    : [
                          {
                              label: 'CONTAS',
                              lines: [`Até ${basicPlan?.maxTradingAccounts ?? 3} contas de trading ativas`],
                          },
                          {
                              label: 'TOREX AI',
                              lines: [
                                  `${(basicPlan?.aiDailyCredits ?? 100).toLocaleString('pt-BR')} créditos IA / mês`,
                                  'Diagnóstico inicial de disciplina',
                              ],
                          },
                          {
                              label: 'BACKTESTING',
                              lines: ['Backtest (1 replay)'],
                          },
                          {
                              label: 'DIÁRIO & RELATÓRIOS',
                              lines: ['Sync automático MT5 / Deriv & CSV', 'Relatórios operacionais completos'],
                          },
                      ],
            },
            {
                tier: 'PRO' as WorkspacePlanTier,
                title: 'Pro',
                badge: isEn ? '★ Most Popular' : '★ Mais Popular',
                subtitle: isEn
                    ? 'Built for active FX, Gold, Indices & Prop Firm traders'
                    : 'Feito para traders ativos de Forex, Ouro, Índices e Prop Firms',
                groups: isEn
                    ? [
                          {
                              label: 'ACCOUNTS',
                              lines: ['Unlimited active trading accounts'],
                          },
                          {
                              label: 'TOREX AI & COACH',
                              lines: [
                                  `${(proPlan?.aiDailyCredits ?? 1500).toLocaleString('en-US')} AI credits / month`,
                                  'AI Coach & Anti-Tilt alerts included',
                              ],
                          },
                          {
                              label: 'BACKTESTING & REPLAY',
                              lines: [
                                  `${proPlan?.monthlyBacktestsLimit ?? 10} Backtest & Market Replay sessions / mo`,
                                  'Unlimited strategy definitions',
                              ],
                          },
                          {
                              label: 'JOURNAL & MENTORSHIP',
                              lines: ['Automated Journaling & MFE/MAE', 'Mentor Mode & Monthly AI reviews'],
                          },
                      ]
                    : [
                          {
                              label: 'CONTAS',
                              lines: ['Contas de trading ilimitadas'],
                          },
                          {
                              label: 'TOREX AI & COACH',
                              lines: [
                                  `${(proPlan?.aiDailyCredits ?? 1500).toLocaleString('pt-BR')} créditos IA / mês`,
                                  'AI Coach & Alertas Anti-Tilt incluídos',
                              ],
                          },
                          {
                              label: 'BACKTESTING & REPLAY',
                              lines: [
                                  `${proPlan?.monthlyBacktestsLimit ?? 10} sessões Backteste & Replay / mês`,
                                  'Teste de estratégias ilimitado',
                              ],
                          },
                          {
                              label: 'DIÁRIO & MENTORIA',
                              lines: ['Diário Automatizado + MFE/MAE', 'Modo Mentor & Revisão IA mensal'],
                          },
                      ],
            },
            {
                tier: 'PREMIUM' as WorkspacePlanTier,
                title: 'Premium',
                badge: isEn ? 'Full Power' : 'Performance Máxima',
                subtitle: isEn
                    ? 'Maximum AI scale, heavy backtesting & priority desk support'
                    : 'Escala máxima de IA, backtesting intensivo e suporte prioritário',
                groups: isEn
                    ? [
                          {
                              label: 'ACCOUNTS',
                              lines: ['Unlimited live, demo & prop accounts'],
                          },
                          {
                              label: 'TOREX AI & COACH',
                              lines: [
                                  `${(premiumPlan?.aiDailyCredits ?? 4000).toLocaleString('en-US')} AI credits / month`,
                                  'Weekly AI deep pattern audits',
                              ],
                          },
                          {
                              label: 'BACKTESTING & REPLAY',
                              lines: [
                                  `${premiumPlan?.monthlyBacktestsLimit ?? 100} Backtest & Market Replay sessions / mo`,
                                  'Multi-timeframe chart execution lab',
                              ],
                          },
                          {
                              label: 'MENTORSHIP & SUPPORT',
                              lines: ['Unlimited Mentor Mode invites', 'Priority desk & full Offline PWA'],
                          },
                      ]
                    : [
                          {
                              label: 'CONTAS',
                              lines: ['Contas reais, demo & prop ilimitadas'],
                          },
                          {
                              label: 'TOREX AI & COACH',
                              lines: [
                                  `${(premiumPlan?.aiDailyCredits ?? 4000).toLocaleString('pt-BR')} créditos IA / mês`,
                                  'Auditorias semanais profundas por IA',
                              ],
                          },
                          {
                              label: 'BACKTESTING & REPLAY',
                              lines: [
                                  `${premiumPlan?.monthlyBacktestsLimit ?? 100} sessões Backteste & Replay / mês`,
                                  'Laboratório multi-timeframe completo',
                              ],
                          },
                          {
                              label: 'MENTORIA & SUPORTE',
                              lines: ['Convites ilimitados no Modo Mentor', 'Suporte Prioritário & Offline PWA'],
                          },
                      ],
            },
        ];
    }, [plans, isEn]);

    const comparisonMatrix: MatrixCategory[] = useMemo(
        () =>
            isEn
                ? [
                      {
                          title: 'ACCOUNTS & BROKER SYNC',
                          rows: [
                              { feature: 'Active trading accounts', basic: 'Up to 3', pro: 'Unlimited', premium: 'Unlimited' },
                              { feature: 'MT5 Cloud Sync + Expert Advisor', basic: true, pro: true, premium: true },
                              { feature: 'Deriv API & Synthetic Indices Sync', basic: true, pro: true, premium: true },
                              { feature: 'CSV / XLSX / HTML Statement Imports', basic: true, pro: true, premium: true },
                              { feature: 'Commissions, Swaps & Multi-Currency', basic: true, pro: true, premium: true },
                          ],
                      },
                      {
                          title: 'TOREX AI & BEHAVIORAL AGENTS',
                          rows: [
                              { feature: 'Monthly AI Copilot credits', basic: '100', pro: '1,500', premium: '4,000' },
                              { feature: 'Real-time Anti-Tilt & Overtrading Guard', basic: false, pro: true, premium: true },
                              { feature: 'Session Post-Mortem AI Coach', basic: false, pro: 'Monthly', premium: 'Weekly' },
                              { feature: 'Contextual Trade Chat Assistant', basic: true, pro: true, premium: true },
                          ],
                      },
                      {
                          title: 'BACKTESTING & MARKET REPLAY',
                          rows: [
                              { feature: 'Monthly Backtesting & Replay sessions', basic: '1 replay', pro: '10 / mo', premium: '100 / mo' },
                              { feature: 'Forex, XAUUSD Gold, Indices & Crypto', basic: false, pro: true, premium: true },
                              { feature: 'Candle-by-candle speed control & S/R drawing', basic: false, pro: true, premium: true },
                              { feature: 'Integrated strategy hypothesis logging', basic: true, pro: true, premium: true },
                          ],
                      },
                      {
                          title: 'JOURNALING, RISK & REPORTING',
                          rows: [
                              { feature: 'Equity Curve, Drawdown & Profit Factor', basic: true, pro: true, premium: true },
                              { feature: 'MFE / MAE & R-Multiple Analytics', basic: true, pro: true, premium: true },
                              { feature: 'Setup Tags, Screenshots & Emotion Logs', basic: true, pro: true, premium: true },
                              { feature: 'Mentor Mode & Shared Reviews', basic: false, pro: true, premium: 'Unlimited invites' },
                              { feature: 'Offline PWA Terminal Mode', basic: false, pro: true, premium: true },
                              { feature: 'Priority Onboarding & Support', basic: 'Standard', pro: 'Standard', premium: 'Priority' },
                          ],
                      },
                  ]
                : [
                      {
                          title: 'CONTAS & SINCRONIZAÇÃO DE CORRETORA',
                          rows: [
                              { feature: 'Contas de trading ativas', basic: 'Até 3', pro: 'Ilimitadas', premium: 'Ilimitadas' },
                              { feature: 'MT5 Cloud Sync + Expert Advisor', basic: true, pro: true, premium: true },
                              { feature: 'API Deriv & Índices Sintéticos', basic: true, pro: true, premium: true },
                              { feature: 'Importação CSV / XLSX / HTML', basic: true, pro: true, premium: true },
                              { feature: 'Comissões, Swaps e Multi-Moeda', basic: true, pro: true, premium: true },
                          ],
                      },
                      {
                          title: 'TOREX AI & PSICOLOGIA COMPORTAMENTAL',
                          rows: [
                              { feature: 'Créditos mensais de IA', basic: '100', pro: '1.500', premium: '4.000' },
                              { feature: 'Guardrail Anti-Tilt & Overtrading', basic: false, pro: true, premium: true },
                              { feature: 'Revisão Automática AI Coach', basic: false, pro: 'Mensal', premium: 'Semanal' },
                              { feature: 'Chat IA Contextual sobre Operações', basic: true, pro: true, premium: true },
                          ],
                      },
                      {
                          title: 'BACKTESTING & MARKET REPLAY',
                          rows: [
                              { feature: 'Sessões mensais de Backteste / Replay', basic: '1 replay', pro: '10 / mês', premium: '100 / mês' },
                              { feature: 'Forex, Ouro XAUUSD, Índices & Cripto', basic: false, pro: true, premium: true },
                              { feature: 'Controlo vela a vela & ferramentas de gráfico', basic: false, pro: true, premium: true },
                              { feature: 'Caderno integrado de hipóteses & Playbook', basic: true, pro: true, premium: true },
                          ],
                      },
                      {
                          title: 'DIÁRIO, GESTÃO DE RISCO & SUPORTE',
                          rows: [
                              { feature: 'Curva de Capital, Drawdown & Profit Factor', basic: true, pro: true, premium: true },
                              { feature: 'Métricas MFE / MAE & Múltiplos de Risco (R)', basic: true, pro: true, premium: true },
                              { feature: 'Tags de Setup, Screenshots & Estado Emocional', basic: true, pro: true, premium: true },
                              { feature: 'Modo Mentor & Revisão Compartilhada', basic: false, pro: true, premium: 'Convites Ilimitados' },
                              { feature: 'Modo Terminal PWA Offline', basic: false, pro: true, premium: true },
                              { feature: 'Suporte Técnico & Onboarding', basic: 'Padrão', pro: 'Padrão', premium: 'Prioritário' },
                          ],
                      },
                  ],
        [isEn]
    );

    const testimonials = isEn
        ? [
              {
                  quote: 'Auto-syncing my Deriv and FTMO MT5 accounts exposed how much profit I gave back in the final two hours of New York. Torex AI fixed my sizing discipline in three weeks.',
                  author: 'Matheus R.',
                  role: 'FX & XAUUSD Trader · Pro Plan',
              },
              {
                  quote: 'Having Market Replay backtesting inside the exact same journal workspace saves me from juggling three expensive tools.',
                  author: 'Daniel K.',
                  role: 'Prop Firm Trader · Premium Plan',
              },
              {
                  quote: 'Cleanest journal telemetry I have ever used, with local M-Pesa and card checkout working effortlessly.',
                  author: 'Edson C.',
                  role: 'Synthetics & Indices · Pro Plan',
              },
          ]
        : [
              {
                  quote: 'Sincronizar minhas contas Deriv e FTMO revelou quanto lucro eu devolvia nas últimas duas horas de Nova Iorque. O Torex AI corrigiu minha disciplina em semanas.',
                  author: 'Matheus R.',
                  role: 'Trader Forex & Ouro · Plano Pro',
              },
              {
                  quote: 'Ter Backtesting com Replay de Mercado dentro do mesmo diário onde audito minha conta real elimina assinar três plataformas caras separadas.',
                  author: 'Daniel K.',
                  role: 'Trader de Prop Firm · Plano Premium',
              },
              {
                  quote: 'A melhor leitura de MFE/MAE e gestão emocional que já utilizei — com pagamento instantâneo em M-Pesa e Cartão.',
                  author: 'Edson C.',
                  role: 'Sintéticos & Índices · Plano Pro',
              },
          ];

    const getPlanActionHref = (tier: WorkspacePlanTier) => {
        if (isAuthenticated && user) {
            return `/checkout?tier=${tier}&cycle=${billingCycle}`;
        }
        return `/register?plan=${tier}&cycle=${billingCycle}`;
    };

    const renderMatrixValue = (val: MatrixCellValue) => {
        if (val === true) {
            return (
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                    <Check size={14} strokeWidth={2.5} aria-label="Included" />
                </span>
            );
        }
        if (val === false || val === '—') {
            return <Minus size={15} className="mx-auto text-slate-600" aria-label="Not included" />;
        }
        return <span className="text-xs font-bold text-fg">{val}</span>;
    };

    return (
        <SolutionPublicLayout
            locale={locale}
            breadcrumbs={[{ label: isEn ? 'Pricing' : 'Preços e Planos' }]}
        >
            {/* Hero */}
            <header className="mx-auto max-w-3xl text-center space-y-5 pb-10">
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                    <Sparkles size={13} aria-hidden />
                    {isEn ? 'Torex Journal Pricing' : 'Preços Torex Journal'}
                </span>
                <h1 className="text-3xl font-extrabold tracking-tight text-fg sm:text-5xl">
                    {isEn
                        ? 'One AI trading partner that journals, backtests, and reviews every session'
                        : 'Um parceiro de IA que registra, testa e audita cada sessão operacional'}
                </h1>
                <p className="text-base leading-relaxed text-fg-muted sm:text-lg">
                    {isEn
                        ? 'Scale consistency faster without guesswork. Transparent USD pricing with local settlement via Stripe, M-Pesa, e-Mola, PIX, MB WAY & Crypto.'
                        : 'Construa consistência com dados concretos e disciplina. Planos transparentes em USD com pagamento flexível via M-Pesa, e-Mola, Cartão, PIX, MB WAY e Cripto.'}
                </p>

                {/* Trust Bar */}
                <div className="grid grid-cols-2 gap-3 pt-4 sm:grid-cols-4">
                    {trustStats.map((stat) => (
                        <div
                            key={stat.label}
                            className="rounded-2xl border border-line bg-surface/75 px-4 py-3 text-center"
                        >
                            <div className="text-xl font-black text-emerald-400">{stat.value}</div>
                            <div className="mt-0.5 text-[11px] font-semibold text-fg-muted">
                                {stat.label}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Billing Duration Selector (7d, 14d, Monthly ★ featured/preselected, Quarterly, Yearly) */}
                <div className="pt-4 flex justify-center">
                    <div
                        role="group"
                        aria-label={isEn ? 'Select billing duration' : 'Selecionar duração do plano'}
                        className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface p-1.5 max-w-full"
                    >
                        {WORKSPACE_BILLING_CYCLES.map((cycleId) => {
                            const active = billingCycle === cycleId;
                            const isFeatured = cycleId === 'MONTHLY';
                            const discMeta = getMaxDiscountForCycle(plans, cycleId);
                            const badgeLabel =
                                cycleId === 'BIWEEKLY'
                                    ? '-2%'
                                    : cycleId === 'MONTHLY'
                                      ? discMeta.max > 0
                                          ? `-${discMeta.max}%`
                                          : null
                                      : discMeta.max > 0
                                        ? discMeta.uniform
                                            ? `-${discMeta.max}%`
                                            : isEn
                                              ? `up to -${discMeta.max}%`
                                              : `até -${discMeta.max}%`
                                        : null;
                            return (
                                <button
                                    key={cycleId}
                                    type="button"
                                    onClick={() => setBillingCycle(cycleId)}
                                    className={cn(
                                        'relative inline-flex items-center gap-1.5 rounded-xl px-3.5 sm:px-4 py-2.5 text-xs font-extrabold transition-all cursor-pointer',
                                        active
                                            ? isFeatured
                                                ? 'bg-emerald-500 text-slate-950 shadow-[0_0_24px_-6px_rgba(16,185,129,0.75)]'
                                                : 'bg-white/15 text-white shadow'
                                            : isFeatured
                                              ? 'border border-emerald-500/45 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                                              : 'text-fg-muted hover:text-fg hover:bg-white/5'
                                    )}
                                >
                                    {isFeatured && (
                                        <Star
                                            size={11}
                                            fill="currentColor"
                                            className={active ? 'text-slate-950' : 'text-emerald-400'}
                                            aria-hidden
                                        />
                                    )}
                                    <span>{getCycleDisplayLabel(cycleId, isEn, true)}</span>
                                    {badgeLabel && (
                                        <span
                                            className={cn(
                                                'rounded-full px-1.5 py-0.5 text-[10px] font-black leading-none',
                                                active && isFeatured
                                                    ? 'bg-slate-950 text-emerald-300'
                                                    : cycleId === 'BIWEEKLY'
                                                      ? 'bg-white/10 text-fg-muted'
                                                      : 'bg-emerald-500/20 text-emerald-300'
                                            )}
                                        >
                                            {badgeLabel}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>
                {billingCycle === 'MONTHLY' && (
                    <p className="text-[11px] font-semibold text-emerald-300/90">
                        {isEn
                            ? '★ Most flexible choice — 19% launch reduction already applied'
                            : '★ Duração mais escolhida — 19% de desconto já aplicado no preço'}
                    </p>
                )}
            </header>

            {/* 3 Plan Cards */}
            <section aria-label={isEn ? 'Subscription plans' : 'Planos de assinatura'} className="grid grid-cols-1 gap-6 pb-16 lg:grid-cols-3">
                {planCardSections.map((card) => {
                    const pricing = cyclePricingMap[card.tier];
                    const isPopular = card.tier === 'PRO';
                    return (
                        <article
                            key={card.tier}
                            className={cn(
                                'relative flex flex-col justify-between rounded-3xl border p-7 transition-all',
                                isPopular
                                    ? 'border-emerald-500/60 bg-gradient-to-b from-[#0E1A1F] to-[#080E16] shadow-[0_0_50px_-15px_rgba(16,185,129,0.45)]'
                                    : 'border-line bg-surface/85'
                            )}
                        >
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-black uppercase tracking-widest text-emerald-400">
                                        {card.title}
                                    </span>
                                    {card.badge && (
                                        <span className="rounded-full bg-emerald-500 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-950">
                                            {card.badge}
                                        </span>
                                    )}
                                </div>

                                <p className="mt-2 min-h-[2.5rem] text-xs leading-relaxed text-fg-muted">
                                    {card.subtitle}
                                </p>

                                <div className="mt-5 flex flex-wrap items-baseline gap-2 border-b border-line pb-5">
                                    {pricing.discountPercent > 0 && pricing.subtotalUsd > pricing.totalUsd && (
                                        <span className="w-full text-xs font-semibold text-fg-subtle line-through font-mono tabular-nums">
                                            {isEn
                                                ? `From $${pricing.subtotalUsd.toFixed(2)}`
                                                : `De $${pricing.subtotalUsd.toFixed(2)}`}
                                        </span>
                                    )}
                                    <span className="text-4xl font-black tracking-tight text-fg font-mono tabular-nums">
                                        ${pricing.totalUsd.toFixed(2)}
                                    </span>
                                    <span className="text-xs font-semibold text-fg-subtle">
                                        {getCycleUnitLabel(billingCycle, isEn)}
                                    </span>
                                    {pricing.discountPercent > 0 && (
                                        <span
                                            className={cn(
                                                'ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-black',
                                                billingCycle === 'BIWEEKLY'
                                                    ? 'bg-white/10 text-fg-muted'
                                                    : 'bg-emerald-500/20 text-emerald-300'
                                            )}
                                        >
                                            -{pricing.discountPercent}%
                                        </span>
                                    )}
                                </div>

                                <div className="mt-2 min-h-[1.25rem] text-[11px] font-medium text-fg-subtle">
                                    {billingCycle === 'YEARLY'
                                        ? isEn
                                            ? `Eq. $${pricing.effectiveMonthlyUsd.toFixed(2)}/mo · Save $${pricing.discountUsd.toFixed(2)} (was $${pricing.subtotalUsd.toFixed(2)})`
                                            : `Eq. $${pricing.effectiveMonthlyUsd.toFixed(2)}/mês · Economize $${pricing.discountUsd.toFixed(2)} (de $${pricing.subtotalUsd.toFixed(2)})`
                                        : billingCycle === 'QUARTERLY'
                                          ? isEn
                                              ? `Eq. $${pricing.effectiveMonthlyUsd.toFixed(2)}/mo · Save $${pricing.discountUsd.toFixed(2)} (was $${pricing.subtotalUsd.toFixed(2)})`
                                              : `Eq. $${pricing.effectiveMonthlyUsd.toFixed(2)}/mês · Economize $${pricing.discountUsd.toFixed(2)} (de $${pricing.subtotalUsd.toFixed(2)})`
                                          : billingCycle === 'MONTHLY'
                                            ? isEn
                                                ? `Save $${pricing.discountUsd.toFixed(2)} vs $${pricing.subtotalUsd.toFixed(2)} · Cancel anytime`
                                                : `Economize $${pricing.discountUsd.toFixed(2)} sobre $${pricing.subtotalUsd.toFixed(2)} · 30 dias`
                                            : billingCycle === 'BIWEEKLY'
                                              ? isEn
                                                  ? `14-day full access · Save $${pricing.discountUsd.toFixed(2)} vs $${pricing.subtotalUsd.toFixed(2)}`
                                                  : `Acesso completo por 14 dias · De $${pricing.subtotalUsd.toFixed(2)}`
                                              : isEn
                                                ? '7-day full access · One-time payment'
                                                : 'Acesso completo por 7 dias · Sem fidelidade'}
                                </div>

                                <Link
                                    to={getPlanActionHref(card.tier)}
                                    className={cn(
                                        buttonVariants({
                                            variant: isPopular ? 'brand' : 'outline',
                                            size: 'lg',
                                            pill: true,
                                            fullWidth: true,
                                        }),
                                        'mt-5 font-extrabold'
                                    )}
                                >
                                    <span>
                                        {isAuthenticated
                                            ? isEn
                                                ? `Select ${card.title}`
                                                : `Escolher ${card.title}`
                                            : isEn
                                              ? 'Get Started'
                                              : 'Começar Agora'}
                                    </span>
                                    <ArrowRight size={15} aria-hidden />
                                </Link>

                                {/* Structured Capability Groups */}
                                <div className="mt-6 space-y-4">
                                    {card.groups.map((grp) => (
                                        <div key={grp.label} className="space-y-1.5">
                                            <div className="text-[10px] font-black uppercase tracking-widest text-fg-subtle">
                                                {grp.label}
                                            </div>
                                            <ul className="space-y-1">
                                                {grp.lines.map((line) => (
                                                    <li
                                                        key={line}
                                                        className="flex items-start gap-2 text-xs text-fg/90"
                                                    >
                                                        <Check
                                                            size={14}
                                                            className="mt-0.5 shrink-0 text-emerald-400"
                                                            aria-hidden
                                                        />
                                                        <span>{line}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </article>
                    );
                })}
            </section>

            {/* Full Feature Comparison Matrix */}
            <section className="space-y-6 pb-16">
                <div className="text-center space-y-2">
                    <h2 className="text-2xl font-extrabold text-fg sm:text-3xl">
                        {isEn
                            ? 'Compare every feature across plans'
                            : 'Compare cada funcionalidade entre os planos'}
                    </h2>
                    <p className="text-sm text-fg-muted">
                        {isEn
                            ? 'From automated MT5/Deriv synchronization to Torex AI coaching and 1-candle Market Replay.'
                            : 'Da sincronização automática MT5/Deriv ao Torex AI Coach e Replay de Mercado.'}
                    </p>
                </div>

                <div className="overflow-x-auto rounded-3xl border border-line bg-surface/75">
                    <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                        <thead>
                            <tr className="border-b border-line bg-canvas/80">
                                <th className="px-6 py-4 text-xs font-extrabold uppercase tracking-wider text-fg-subtle">
                                    {isEn ? 'Feature' : 'Funcionalidade'}
                                </th>
                                <th className="px-4 py-4 text-center text-xs font-extrabold text-fg">
                                    Basic (${cyclePricingMap.BASIC.totalUsd.toFixed(2)} {getCycleUnitLabel(billingCycle, isEn)})
                                </th>
                                <th className="px-4 py-4 text-center text-xs font-extrabold text-emerald-300">
                                    Pro (${cyclePricingMap.PRO.totalUsd.toFixed(2)} {getCycleUnitLabel(billingCycle, isEn)})
                                </th>
                                <th className="px-4 py-4 text-center text-xs font-extrabold text-fg">
                                    Premium (${cyclePricingMap.PREMIUM.totalUsd.toFixed(2)} {getCycleUnitLabel(billingCycle, isEn)})
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {comparisonMatrix.map((cat) => (
                                <Fragment key={cat.title}>
                                    <tr className="bg-white/[0.03]">
                                        <td
                                            colSpan={4}
                                            className="px-6 py-3 text-[11px] font-black uppercase tracking-widest text-emerald-400"
                                        >
                                            {cat.title}
                                        </td>
                                    </tr>
                                    {cat.rows.map((row) => (
                                        <tr
                                            key={row.feature}
                                            className="border-t border-line/70 hover:bg-white/[0.02]"
                                        >
                                            <td className="px-6 py-3.5 text-xs font-medium text-fg/90 sm:text-sm">
                                                {row.feature}
                                            </td>
                                            <td className="px-4 py-3.5 text-center">
                                                {renderMatrixValue(row.basic)}
                                            </td>
                                            <td className="px-4 py-3.5 text-center bg-emerald-500/[0.03]">
                                                {renderMatrixValue(row.pro)}
                                            </td>
                                            <td className="px-4 py-3.5 text-center">
                                                {renderMatrixValue(row.premium)}
                                            </td>
                                        </tr>
                                    ))}
                                </Fragment>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* Testimonials */}
            <section className="space-y-6 pb-16">
                <div className="text-center space-y-2">
                    <h2 className="text-2xl font-extrabold text-fg sm:text-3xl">
                        {isEn
                            ? 'Why disciplined traders choose Torex Journal'
                            : 'Por que traders disciplinados migram para o Torex Journal'}
                    </h2>
                </div>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                    {testimonials.map((t) => (
                        <blockquote
                            key={t.author}
                            className="flex flex-col justify-between rounded-3xl border border-line bg-surface/80 p-6 space-y-4"
                        >
                            <div className="space-y-3">
                                <div className="flex gap-1 text-emerald-400">
                                    {[1, 2, 3, 4, 5].map((i) => (
                                        <Star key={i} size={14} fill="currentColor" aria-hidden />
                                    ))}
                                </div>
                                <p className="text-xs sm:text-sm leading-relaxed text-fg/85">
                                    &ldquo;{t.quote}&rdquo;
                                </p>
                            </div>
                            <footer className="border-t border-line pt-3">
                                <div className="text-xs font-bold text-fg">{t.author}</div>
                                <div className="text-[11px] text-fg-subtle">{t.role}</div>
                            </footer>
                        </blockquote>
                    ))}
                </div>
            </section>

            {/* FAQ Accordion */}
            <section className="mx-auto max-w-3xl space-y-6 pb-16">
                <div className="text-center space-y-2">
                    <h2 className="text-2xl font-extrabold text-fg sm:text-3xl">
                        {isEn ? 'Frequently Asked Questions' : 'Perguntas Frequentes sobre Planos'}
                    </h2>
                    <p className="text-xs text-fg-muted">
                        {isEn ? 'Need custom team billing? ' : 'Precisa de plano institucional ou apoio? '}
                        <Link
                            to={isEn ? '/contact' : '/contato'}
                            className="font-bold text-emerald-400 hover:underline"
                        >
                            {isEn ? 'Contact our Support Desk' : 'Fale com o nosso Suporte'}
                        </Link>
                    </p>
                </div>

                <div className="space-y-3">
                    {faqs.map((item, idx) => {
                        const open = openFaqIndex === idx;
                        return (
                            <div
                                key={item.q}
                                className="rounded-2xl border border-line bg-surface/80 overflow-hidden"
                            >
                                <button
                                    type="button"
                                    onClick={() => setOpenFaqIndex(open ? null : idx)}
                                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-fg cursor-pointer"
                                >
                                    <span>{item.q}</span>
                                    <ChevronDown
                                        size={16}
                                        className={cn(
                                            'shrink-0 text-emerald-400 transition-transform',
                                            open && 'rotate-180'
                                        )}
                                    />
                                </button>
                                {open && (
                                    <div className="border-t border-line px-5 py-4 text-xs sm:text-sm leading-relaxed text-fg-muted">
                                        {item.a}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* Final CTA Banner */}
            <section className="rounded-3xl border border-emerald-500/30 bg-gradient-to-r from-[#091815] via-[#0B1424] to-[#080F18] p-8 sm:p-12 text-center space-y-4">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-400">
                    <ShieldCheck size={15} aria-hidden />
                    <span>{isEn ? '7-Day Refund Protection' : 'Garantia de 7 Dias · Compra Segura'}</span>
                </div>
                <h2 className="text-2xl font-extrabold text-fg sm:text-4xl">
                    {isEn
                        ? 'Ready to trade with measurable data and discipline?'
                        : 'Pronto para operar com estatísticas reais e disciplina?'}
                </h2>
                <p className="mx-auto max-w-xl text-sm text-fg-muted">
                    {isEn
                        ? 'Sync your MT5, Deriv, or Prop Firm account in under 60 seconds and let Torex AI guard your capital.'
                        : 'Conecte a sua conta MT5, Deriv ou Prop Firm em menos de 1 minuto e tenha o Torex AI auditando cada operação.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <Link
                        to="/register"
                        className={buttonVariants({ variant: 'brand', size: 'lg', pill: true })}
                    >
                        {isEn ? 'Get Started Today' : 'Começar Hoje Mesmo'}
                        <ArrowRight size={16} aria-hidden />
                    </Link>
                    <Link
                        to="/refund-policy"
                        className={buttonVariants({ variant: 'outline', size: 'lg', pill: true })}
                    >
                        {isEn ? 'View Refund Policy' : 'Ver Política de Reembolso'}
                    </Link>
                </div>
            </section>
        </SolutionPublicLayout>
    );
};

export default Pricing;
