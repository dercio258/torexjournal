import type { LucideIcon } from 'lucide-react';
import {
    Activity,
    BarChart3,
    BookOpenCheck,
    BrainCircuit,
    History,
    Layers,
    ShieldAlert,
    Sparkles,
    Target,
} from 'lucide-react';

export type SolutionSlug =
    | 'backtesting'
    | 'torex-ai'
    | 'diario-de-trading'
    | 'sincronizacao-mt5'
    | 'gestao-de-risco';

export const SOLUTION_SLUG_ALIASES: Record<string, SolutionSlug> = {
    backtesting: 'backtesting',
    'torex-ai': 'torex-ai',
    ai: 'torex-ai',
    'diario-de-trading': 'diario-de-trading',
    'trading-journal': 'diario-de-trading',
    journal: 'diario-de-trading',
    'sincronizacao-mt5': 'sincronizacao-mt5',
    'broker-sync': 'sincronizacao-mt5',
    sync: 'sincronizacao-mt5',
    'gestao-de-risco': 'gestao-de-risco',
    'risk-management': 'gestao-de-risco',
    risk: 'gestao-de-risco',
};

export function resolveSolutionSlug(rawSlug?: string | null): SolutionSlug | null {
    const clean = String(rawSlug || '').trim().toLowerCase();
    return SOLUTION_SLUG_ALIASES[clean] || null;
}

export const TOREX_COMPANY_INFO = {
    brand: 'Torex Journal',
    domain: 'https://torexjournal.com',
    email: 'info@torexjournal.com',
    headquarters: {
        pt: 'Maputo, Moçambique · Operação Global',
        en: 'Maputo, Mozambique · Global Operations',
    },
    regions: {
        pt: 'Moçambique, Brasil, Portugal, Angola, África do Sul, Europa, América do Norte e Operação Mundial (24/7)',
        en: 'Mozambique, Brazil, Portugal, Angola, South Africa, Europe, North America & Global Coverage (24/7)',
    },
    supportHours: {
        pt: 'Segunda a Sábado · 07:00 – 20:00 (CAT / UTC+2)',
        en: 'Monday to Saturday · 07:00 – 20:00 (CAT / UTC+2)',
    },
    languages: {
        pt: 'Português & Inglês',
        en: 'Portuguese & English',
    },
} as const;

export interface SolutionLocaleCopy {
    badge: string;
    title: string;
    shortTitle: string;
    subtitle: string;
    seoTitle: string;
    seoDescription: string;
    keywords: string;
    stats: Array<{ label: string; value: string }>;
    capabilities: Array<{ title: string; description: string }>;
    workflowTitle: string;
    workflowSteps: Array<{ step: string; title: string; description: string }>;
    faqs: Array<{ question: string; answer: string }>;
}

export interface SolutionItem {
    slug: SolutionSlug;
    ptPath: string;
    enPath: string;
    icon: LucideIcon;
    accentColor: string;
    pt: SolutionLocaleCopy;
    en: SolutionLocaleCopy;
}

export const TOREX_SOLUTIONS: SolutionItem[] = [
    {
        slug: 'backtesting',
        ptPath: '/solucoes/backtesting',
        enPath: '/solutions/backtesting',
        icon: History,
        accentColor: 'text-emerald-400',
        pt: {
            badge: 'Simulação & Market Replay',
            title: 'Backtesting & Replay de Mercado Histórico',
            shortTitle: 'Backtesting & Replay',
            subtitle:
                'Simule entradas vela a vela em Forex, Ouro (XAUUSD), Índices e Cripto, valide hipóteses por estratégia e audite expectativa matemática antes de arriscar capital real.',
            seoTitle: 'Backtesting e Market Replay de Trading — Torex Journal',
            seoDescription:
                'Faça backtesting profissional vela a vela, teste estratégias de Forex, Ouro e Índices em múltiplas sessões e acompanhe Expectativa, Win Rate e Drawdown no Torex Journal.',
            keywords:
                'backtesting trading, replay de mercado forex, simulador backtest xauusd, diario de estrategias, torex journal backtesting',
            stats: [
                { label: 'Velas & Timeframes', value: 'M1 ao D1' },
                { label: 'Métricas Auditadas', value: 'Win Rate · PF · EV' },
                { label: 'Diário por Estratégia', value: '100% Integrado' },
            ],
            capabilities: [
                {
                    title: 'Replay Histórico Vela a Vela',
                    description:
                        'Avance, pause e execute ordens simuladas com Stop Loss, Take Profit e risco percentual realista em sessões de Londres, Nova Iorque e Ásia.',
                },
                {
                    title: 'Múltiplas Sessões & Estratégias',
                    description:
                        'Separe backtests por playbook, paridade ou janela horária e compare performance entre diferentes setups lado a lado.',
                },
                {
                    title: 'Registo de Hipóteses Quantitativas',
                    description:
                        'Documente cada variação de regra, anexe notas técnicas e meça se a alteração aumentou o Profit Factor ou reduziu o Drawdown máximo.',
                },
                {
                    title: 'MFE & MAE nas Simulações',
                    description:
                        'Visualize o calor da operação (Maximum Favorable/Adverse Excursion) para ajustar stops e alvos com base estatística.',
                },
                {
                    title: 'Diário de Estratégia Dedicado',
                    description:
                        'Mantenha capturas, regras de entrada e observações organizadas dentro de cada sessão sem poluir os resultados da conta real.',
                },
                {
                    title: 'Acesso Offline via App PWA',
                    description:
                        'Consulte os resultados das suas sessões de backtest em qualquer dispositivo — desktop ou telemóvel — em qualquer lugar do mundo.',
                },
            ],
            workflowTitle: 'Como validar uma estratégia em 3 passos',
            workflowSteps: [
                {
                    step: '01',
                    title: 'Crie a Sessão & Parâmetros',
                    description:
                        'Defina ativo (XAUUSD, EURUSD, NAS100, Índices Sintéticos), saldo inicial e regras da sua estratégia.',
                },
                {
                    step: '02',
                    title: 'Execute o Replay Sem Viés',
                    description:
                        'Reproduza o mercado barra por barra sem olhar para o futuro e registe cada decisão com R:R real.',
                },
                {
                    step: '03',
                    title: 'Audite a Expectativa Matemática',
                    description:
                        'Compare taxas de acerto por sessão, sequência de perdas e Profit Factor antes de ir para conta real ou Prop Firm.',
                },
            ],
            faqs: [
                {
                    question: 'Para que serve o Backtesting no Torex Journal?',
                    answer:
                        'Permite testar ideias e validar setups em dados históricos realistas sem arriscar capital real, gerando estatísticas sólidas de Expectativa, Win Rate e Drawdown.',
                },
                {
                    question: 'Posso comparar diferentes estratégias ou sessões?',
                    answer:
                        'Sim. Cada estratégia possui o seu próprio painel analítico, histórico de sessões, diário e registo de hipóteses.',
                },
                {
                    question: 'Funciona para Forex, Ouro (XAUUSD), Índices e Prop Firms?',
                    answer:
                        'Sim, o motor foi desenhado para pares de moedas, metais, índices e desafios de Prop Firms com foco em Risco:Retorno e consistência.',
                },
                {
                    question: 'Os resultados do backtest misturam-se com os da conta real?',
                    answer:
                        'Não. As sessões de backtesting ficam isoladas no módulo de Simulação para preservar 100% da integridade das suas contas MT5/Deriv.',
                },
            ],
        },
        en: {
            badge: 'Simulation & Market Replay',
            title: 'Backtesting & Historical Market Replay',
            shortTitle: 'Backtesting & Replay',
            subtitle:
                'Simulate candle-by-candle executions on FX, Gold (XAUUSD), Indices, and Crypto, test strategy hypotheses, and validate positive expectancy before risking real capital.',
            seoTitle: 'Forex & Market Replay Backtesting Software — Torex Journal',
            seoDescription:
                'Run institutional candle-by-candle backtesting, validate trading strategies across sessions, and audit Expectancy, Profit Factor, and Drawdown in Torex Journal.',
            keywords:
                'trading backtesting software, forex market replay, xauusd backtest simulator, strategy journal, torex journal backtesting',
            stats: [
                { label: 'Timeframes', value: 'M1 to D1' },
                { label: 'Audited Edge Metrics', value: 'Win Rate · PF · EV' },
                { label: 'Strategy Isolation', value: '100% Clean' },
            ],
            capabilities: [
                {
                    title: 'Candle-by-Candle Market Replay',
                    description:
                        'Step forward, pause, and place realistic simulated orders with SL/TP and fixed-percentage risk across London, NY, and Asian sessions.',
                },
                {
                    title: 'Multi-Session Strategy Tracking',
                    description:
                        'Organize simulations by playbook, symbol, or market regime and benchmark variant performance side-by-side.',
                },
                {
                    title: 'Quantitative Hypothesis Log',
                    description:
                        'Document rule tweaks, entry filters, and exit changes while verifying whether expectancy actually improved.',
                },
                {
                    title: 'Simulation MFE & MAE Telemetry',
                    description:
                        'Analyze trade excursion to optimize stop-loss sizing and take-profit capture statistically.',
                },
                {
                    title: 'Dedicated Strategy Journal',
                    description:
                        'Store execution rules, screenshots, and review notes per strategy without mixing with live brokerage data.',
                },
                {
                    title: 'Available Worldwide on Web & PWA',
                    description:
                        'Review simulated edge and metrics on any desktop or mobile browser worldwide.',
                },
            ],
            workflowTitle: 'Validate your trading edge in 3 steps',
            workflowSteps: [
                {
                    step: '01',
                    title: 'Configure Your Session',
                    description:
                        'Select your instrument, starting balance, timeframe, and strategy playbook.',
                },
                {
                    step: '02',
                    title: 'Replay Without Hindsight Bias',
                    description:
                        'Execute simulated entries candle by candle under realistic risk-to-reward constraints.',
                },
                {
                    step: '03',
                    title: 'Audit Statistical Expectancy',
                    description:
                        'Inspect drawdown streaks, win rate by session, and Profit Factor before going live or starting a Prop Challenge.',
                },
            ],
            faqs: [
                {
                    question: 'Does backtesting mix with my live broker balance or KPIs?',
                    answer:
                        'Never. Simulation sessions are completely isolated from live MT5/Deriv synced accounts.',
                },
                {
                    question: 'Can I test multiple strategies and hypotheses?',
                    answer:
                        'Yes. You can create unlimited playbooks, attach structured hypotheses, and track comparative metrics across sessions.',
                },
                {
                    question: 'Which markets are supported?',
                    answer:
                        'Forex pairs, Gold (XAUUSD), Indices, Synthetic Indices, and major Crypto assets.',
                },
                {
                    question: 'Is backtesting included in Torex Journal plans?',
                    answer:
                        'Yes — Pro and Premium plans unlock expanded monthly backtesting sessions and full strategy dashboards.',
                },
            ],
        },
    },
    {
        slug: 'torex-ai',
        ptPath: '/solucoes/torex-ai',
        enPath: '/solutions/torex-ai',
        icon: BrainCircuit,
        accentColor: 'text-sky-400',
        pt: {
            badge: 'Inteligência Artificial Aplicada',
            title: 'Torex AI — Guardrails Comportamentais & Analista Quantitativo',
            shortTitle: 'Torex AI & Psicologia',
            subtitle:
                'Motor proprietário de IA que analisa o seu histórico real, identifica Tilt, revenge trading e excesso de confiança em tempo real e responde com diagnósticos claros sobre os seus dados.',
            seoTitle: 'Torex AI — Inteligência Artificial para Traders e Controle de Tilt',
            seoDescription:
                'Descubra onde o seu operacional perde dinheiro com Torex AI: deteção automática de Tilt, overtrading e sequências de perdas via Machine Learning e alertas Push/E-mail.',
            keywords:
                'ia para trading, inteligencia artificial traders, detector de tilt, revenge trading ia, torex ai, coach de trading ia',
            stats: [
                { label: 'Deteção Comportamental', value: 'PyTorch + Regras' },
                { label: 'Alertas Multi-Canal', value: 'In-App · Push · E-mail' },
                { label: 'Privacidade', value: 'Dados Isolados por Conta' },
            ],
            capabilities: [
                {
                    title: 'Detector Automático de Tilt & Revenge Trading',
                    description:
                        'Identifica aumento abrupto de lote após sequências negativas e dispara alertas imediatos antes que uma sessão ruim comprometa o mês.',
                },
                {
                    title: 'Monitor de Euforia & Excesso de Confiança',
                    description:
                        'Após sequências de vitórias seguidas, a IA monitoriza desvios no risco padrão para proteger o lucro conquistado.',
                },
                {
                    title: 'Chat Analítico Sobre as Suas Operações',
                    description:
                        'Pergunte à Torex AI qual o seu melhor horário, par mais lucrativo ou por que o drawdown aumentou numa semana específica.',
                },
                {
                    title: 'Score de Saúde Comportamental',
                    description:
                        'Cada lote sincronizado recebe avaliação de risco e conformidade com o plano operacional, sem achismo.',
                },
                {
                    title: 'Guardrail em Posições Abertas',
                    description:
                        'Quando conectado ao MT5 em tempo real, o sistema avalia posições abertas contra limites diários e padrões históricos.',
                },
                {
                    title: 'Notificação Quando Ficar Pronto',
                    description:
                        'Mesmo que feche a aba durante uma análise profunda, recebe uma notificação Web Push assim que o relatório da IA concluir.',
                },
            ],
            workflowTitle: 'Como a Torex AI protege a sua consistência',
            workflowSteps: [
                {
                    step: '01',
                    title: 'Ingestão Contínua',
                    description:
                        'Cada operação fechada, horário de entrada, volume e nota emocional alimenta o perfil contextual da sua conta.',
                },
                {
                    step: '02',
                    title: 'Análise ML & Regras',
                    description:
                        'O motor avalia desvios de volume, sequências de perda/ganho e falhas de disciplina por sessão.',
                },
                {
                    step: '03',
                    title: 'Intervenção Preventiva',
                    description:
                        'Receba alertas no terminal, Web Push no telemóvel e resumo por e-mail para corrigir desvios a tempo.',
                },
            ],
            faqs: [
                {
                    question: 'A Torex AI dá sinais de compra e venda?',
                    answer:
                        'Não. A Torex AI atua como analista quantitativo e coach comportamental exclusivamente sobre os seus próprios dados, métricas e disciplina — sem sinais ou recomendações financeiras.',
                },
                {
                    question: 'Como funciona o alerta anti-Tilt?',
                    answer:
                        'Quando há sequência de perdas ou aumento incomum de lote em relação à sua média histórica, o sistema envia alertas imediatos no painel, Push e e-mail.',
                },
                {
                    question: 'Os meus dados de trading são partilhados com outros utilizadores?',
                    answer:
                        'Nunca. Toda a telemetria e contexto de IA permanecem estritamente isolados na sua conta.',
                },
                {
                    question: 'Posso usar em Português e Inglês?',
                    answer:
                        'Sim, tanto a interface quanto a Torex AI operam nativamente em Português e Inglês.',
                },
            ],
        },
        en: {
            badge: 'Applied Trading AI',
            title: 'Torex AI — Behavioral Guardrails & Quantitative Analyst',
            shortTitle: 'Torex AI & Psychology',
            subtitle:
                'Proprietary AI engine that analyzes your real execution history, catches Tilt, revenge trading, and euphoria spikes early, and answers deep questions directly from your account telemetry.',
            seoTitle: 'Torex AI — Behavioral Trading AI & Anti-Tilt Guardrails',
            seoDescription:
                'Uncover hidden edge leaks with Torex AI: PyTorch behavioral detection for Tilt, overtrading, and consecutive losses plus real-time Push & Email alerts.',
            keywords:
                'ai trading coach, trading psychology ai, tilt detector trading, quantitative trading assistant, torex ai',
            stats: [
                { label: 'Behavioral Engine', value: 'PyTorch + Rules' },
                { label: 'Multi-Channel Alerts', value: 'In-App · Push · Email' },
                { label: 'Data Isolation', value: 'Strict Per-Account' },
            ],
            capabilities: [
                {
                    title: 'Real-Time Tilt & Revenge Trading Guardrail',
                    description:
                        'Spots sudden lot-size escalation following consecutive losses and warns you immediately across Web Push and workspace alerts.',
                },
                {
                    title: 'Win-Streak Euphoria Protection',
                    description:
                        'Detects overconfidence risk creep after consecutive wins so you protect compounded profits.',
                },
                {
                    title: 'Interactive Quantitative Analyst Chat',
                    description:
                        'Ask Torex AI about your highest-expectancy session, worst drawdown trigger, or symbol-specific performance.',
                },
                {
                    title: 'Per-Trade Anomaly Scoring',
                    description:
                        'Synced trades are scored for rule adherence, timing, and risk deviation objectively.',
                },
                {
                    title: 'Pre-Close Open Position Guardrails',
                    description:
                        'Live MT5 sync monitors open positions against prop-firm rules and behavioral risk thresholds.',
                },
                {
                    title: 'Background Push Readiness',
                    description:
                        'Receive a Web Push ping as soon as complex multi-trade AI analysis finishes.',
                },
            ],
            workflowTitle: 'How Torex AI protects your equity curve',
            workflowSteps: [
                {
                    step: '01',
                    title: 'Telemetry Ingestion',
                    description:
                        'Every synced execution, session timestamp, volume, and journal check-in updates your behavioral baseline.',
                },
                {
                    step: '02',
                    title: 'ML & Rule Evaluation',
                    description:
                        'Detects statistical deviations in lot sizing, consecutive losses, and off-plan timing.',
                },
                {
                    step: '03',
                    title: 'Preventive Intervention',
                    description:
                        'Delivers instant workspace warnings, mobile Web Push, and actionable email summaries.',
                },
            ],
            faqs: [
                {
                    question: 'Does Torex AI provide buy/sell signals?',
                    answer:
                        'No. Torex AI audits your execution telemetry, risk discipline, and psychology for analytical and coaching purposes only.',
                },
                {
                    question: 'Can I ask questions about my specific trading sessions?',
                    answer:
                        'Yes. Torex AI reads your verified trades, symbols, and journal notes to provide concrete data-backed answers.',
                },
                {
                    question: 'Are push alerts sent automatically when Tilt happens?',
                    answer:
                        'Yes, once Web Push is activated on your device, high-severity behavioral triggers alert you automatically.',
                },
                {
                    question: 'Is my trading history private?',
                    answer:
                        'Yes — all trade and AI telemetry is strictly isolated per user account.',
                },
            ],
        },
    },
    {
        slug: 'diario-de-trading',
        ptPath: '/solucoes/diario-de-trading',
        enPath: '/solutions/trading-journal',
        icon: BookOpenCheck,
        accentColor: 'text-amber-400',
        pt: {
            badge: 'Rotina & Disciplina',
            title: 'Diário de Trading Automatizado (Online & Offline)',
            shortTitle: 'Diário de Trading',
            subtitle:
                'Registe contexto técnico, setup, emoção e capturas em menos de 2 minutos por sessão — com cálculo automático de P&L líquido, MFE/MAE, comissões, swaps e sincronização offline no App PWA.',
            seoTitle: 'Diário de Trading Automatizado & Psicologia Operacional — Torex Journal',
            seoDescription:
                'Substitua planilhas manuais por um diário de trading completo com P&L líquido, tags de setup, estado emocional, calendário financeiro e funcionamento offline no PWA.',
            keywords:
                'diario de trading, trading journal portugues, diario trader automatizado, planilha trading vs diario, psicologia do trader',
            stats: [
                { label: 'Tempo por Sessão', value: '< 2 minutos' },
                { label: 'Modo App Offline', value: 'Sync Automática' },
                { label: 'Métricas Auditadas', value: 'P&L · MFE · MAE · R:R' },
            ],
            capabilities: [
                {
                    title: 'Calendário Operacional Diário e Mensal',
                    description:
                        'Visualize dias positivos, dias negativos, número de execuções e consistência diária num mapa visual limpo.',
                },
                {
                    title: 'Check-in Psicológico & Hábitos',
                    description:
                        'Registe foco, sono, energia, estado emocional e regras quebradas para descobrir como o seu estado mental afeta o P&L.',
                },
                {
                    title: 'Notas por Trade com Tags de Erro & Setup',
                    description:
                        'Classifique cada entrada por estratégia, horário e erro operacional para saber exatamente o que repetir e o que cortar.',
                },
                {
                    title: 'Modo Offline Completo no PWA',
                    description:
                        'Sem internet? Escreva as suas notas e revisões técnicas no App Torex Journal; tudo é sincronizado ao reconectar.',
                },
                {
                    title: 'Lembretes Inteligentes Pós-Importação',
                    description:
                        'Assim que novas trades entram na sua conta, o sistema convida-o via notificação para fechar o diário em 2 minutos.',
                },
                {
                    title: 'Relatórios Exportáveis (PDF & CSV)',
                    description:
                        'Gere relatórios detalhados semanais e mensais para análise própria, mentores ou acompanhamento de Prop Firms.',
                },
            ],
            workflowTitle: 'Construa um diário que realmente transforma resultados',
            workflowSteps: [
                {
                    step: '01',
                    title: 'Sincronize ou Importe Execuções',
                    description:
                        'As entradas, preços, horários, swaps e comissões chegam automaticamente ao painel sem digitação manual.',
                },
                {
                    step: '02',
                    title: 'Registe Setup e Emoção em 2 Min',
                    description:
                        'Marque o setup usado, cumpriu ou não o plano e anote lições-chave diretamente no trade ou no diário do dia.',
                },
                {
                    step: '03',
                    title: 'Descubra o Seu Edge Real',
                    description:
                        'Filtre por tag, sessão ou dia da semana para identificar quais setups pagam as suas contas e quais drenam capital.',
                },
            ],
            faqs: [
                {
                    question: 'Qual é a diferença entre o Torex Journal e uma planilha Excel?',
                    answer:
                        'O Torex sincroniza ordens automaticamente, calcula métricas avançadas (Profit Factor, Expectativa, MFE/MAE), cruza psicologia com resultado e envia alertas comportamentais proativos.',
                },
                {
                    question: 'Posso usar o diário de trading sem internet?',
                    answer:
                        'Sim. Instalando o App PWA do Torex Journal no telemóvel ou computador, consegue registar o diário offline com sincronização automática ao voltar online.',
                },
                {
                    question: 'O diário envia resumos semanais?',
                    answer:
                        'Sim, pode receber resumos automáticos semanais e mensais diretamente no seu e-mail e no painel de relatórios.',
                },
                {
                    question: 'Funciona para Day Trade, Swing Trade e Scalping?',
                    answer:
                        'Perfeitamente. Os filtros adaptam-se a qualquer frequência operacional e múltiplas contas em paralelo.',
                },
            ],
        },
        en: {
            badge: 'Discipline & Journaling',
            title: 'Automated Trading Journal (Online & Offline PWA)',
            shortTitle: 'Automated Journal',
            subtitle:
                'Log technical setups, psychology check-ins, and execution lessons in under 2 minutes per session — with automated net P&L, MFE/MAE, swap/commission telemetry, and offline mobile access.',
            seoTitle: 'Automated Trading Journal & Psychology Tracker — Torex Journal',
            seoDescription:
                'Replace spreadsheets with an institutional trading journal: automated net P&L, emotional check-ins, setup tagging, calendar view, and offline PWA support.',
            keywords:
                'automated trading journal, trading log app, forex trading journal, offline trading journal pwa, execution psychology tracker',
            stats: [
                { label: 'Review Time', value: '< 2 minutes' },
                { label: 'Offline PWA Mode', value: 'Auto-Sync' },
                { label: 'Execution Telemetry', value: 'P&L · MFE · MAE' },
            ],
            capabilities: [
                {
                    title: 'Visual P&L Calendar & Session Breakdown',
                    description:
                        'Inspect daily gains, drawdowns, trade density, and rule adherence across calendar views.',
                },
                {
                    title: 'Pre & Post-Session Psychology Logs',
                    description:
                        'Correlate sleep, focus, mood, and rule breaks directly with your real financial returns.',
                },
                {
                    title: 'Setup & Mistake Tagging',
                    description:
                        'Tag every execution with strategy playbooks and operational mistakes to quantify exact cost per error.',
                },
                {
                    title: 'True Offline PWA Journaling',
                    description:
                        'Write daily reflections anywhere even offline — notes synchronize seamlessly once reconnected.',
                },
                {
                    title: 'Smart Post-Sync Prompts',
                    description:
                        'Receive Web Push prompts right after new trades import so journaling stays effortless.',
                },
                {
                    title: 'Institutional PDF & CSV Reports',
                    description:
                        'Export detailed weekly and monthly performance packs for self-audits or mentorship.',
                },
            ],
            workflowTitle: 'A journaling habit engineered for consistency',
            workflowSteps: [
                {
                    step: '01',
                    title: 'Auto-Sync Executions',
                    description:
                        'Trades, commissions, swaps, and timestamps arrive cleanly without manual data entry.',
                },
                {
                    step: '02',
                    title: '2-Minute Context Review',
                    description:
                        'Attach setup tags, execution ratings, and emotional state after market close.',
                },
                {
                    step: '03',
                    title: 'Filter What Actually Pays',
                    description:
                        'Slice your performance by setup, mistake tag, or session window to cut losers fast.',
                },
            ],
            faqs: [
                {
                    question: 'Why choose Torex Journal over manual spreadsheets?',
                    answer:
                        'Spreadsheets break easily and miss behavioral telemetry. Torex automates trade sync, expectancy math, psychology correlations, and real-time risk alerts.',
                },
                {
                    question: 'Can I write journal entries offline?',
                    answer:
                        'Yes — installing the Torex PWA app lets you log offline on mobile or desktop and syncs automatically online.',
                },
                {
                    question: 'Does it include weekly/monthly digest emails?',
                    answer:
                        'Yes, automated performance digests highlight net P&L, win rate, and recurring lessons.',
                },
                {
                    question: 'Does it support multiple trading accounts?',
                    answer:
                        'Yes — track live, demo, and Prop Firm challenge accounts from one unified workspace.',
                },
            ],
        },
    },
    {
        slug: 'sincronizacao-mt5',
        ptPath: '/solucoes/sincronizacao-mt5',
        enPath: '/solutions/broker-sync',
        icon: Layers,
        accentColor: 'text-violet-400',
        pt: {
            badge: '+80 Corretoras & Terminais',
            title: 'Sincronização MetaTrader 5, Deriv & Múltiplas Corretoras',
            shortTitle: 'Sincronização MT5 & Deriv',
            subtitle:
                'Ligue as suas contas reais, demo ou Prop Firm em segundos via MetaTrader 5, Deriv API ou ficheiros CSV/Excel — sem depender de cópias manuais e com alertas automáticos de conexão.',
            seoTitle: 'Sincronização Automática MetaTrader 5 (MT5) e Deriv — Torex Journal',
            seoDescription:
                'Conecte contas MT5, Deriv, Exness, XM, FTMO e +80 corretoras com sincronização segura, histórico completo, posições em tempo real e alertas de desconexão.',
            keywords:
                'sincronizar mt5, diario trading mt5 automatico, conectar deriv torex journal, importar relatorio metatrader 5, prop firm mt5 sync',
            stats: [
                { label: 'Ecossistema Suportado', value: '+80 Corretoras' },
                { label: 'Canais de Ligação', value: 'MT5 · Deriv · Ficheiro' },
                { label: 'Monitorização', value: 'Alertas de Conexão' },
            ],
            capabilities: [
                {
                    title: 'Integração Nativa MetaTrader 5 (MT5)',
                    description:
                        'Importe histórico de ordens, posições abertas em tempo real, saldo, equity, comissão e swap de forma transparente.',
                },
                {
                    title: 'Conexão Direta com Deriv API',
                    description:
                        'Sincronize índices sintéticos (Volatility, Boom & Crash) e contratos Deriv automaticamente com precisão de tick.',
                },
                {
                    title: 'Parser Universal de Relatórios (CSV / XLSX / HTML)',
                    description:
                        'Importe extratos de MT4, MT5, cTrader, TradingView e outras plataformas em poucos cliques com deduplicação garantida.',
                },
                {
                    title: 'Gestão Multi-Conta (Real, Demo & Challenges)',
                    description:
                        'Alterne rapidamente entre múltiplas contas ou consolide a visão global de desempenho no painel principal.',
                },
                {
                    title: 'Alerta Imediato de Desconexão',
                    description:
                        'Caso uma conta MT5 perca ligação, o Torex envia aviso por E-mail, Push e painel para que nunca fique sem registo.',
                },
                {
                    title: 'Ligação Segura e Somente Leitura',
                    description:
                        'O foco do Torex Journal é analítico e de auditoria — máxima transparência com isolamento rigoroso por conta.',
                },
            ],
            workflowTitle: 'Conecte a sua corretora em menos de 1 minuto',
            workflowSteps: [
                {
                    step: '01',
                    title: 'Escolha o Método de Ligação',
                    description:
                        'Selecione MetaTrader 5, Deriv OAuth/Token ou Upload de Extrato no hub Adicionar Operações.',
                },
                {
                    step: '02',
                    title: 'Validação & Deduplicação',
                    description:
                        'O motor normaliza os símbolos, calcula resultados líquidos e evita qualquer duplicação de tickets.',
                },
                {
                    step: '03',
                    title: 'Painel Sempre Atualizado',
                    description:
                        'Acompanhe gráficos, posições, diário e alertas comportamentais automaticamente a cada nova trade.',
                },
            ],
            faqs: [
                {
                    question: 'Quais corretoras funcionam com o Torex Journal?',
                    answer:
                        'Mais de 80 corretoras e Prop Firms compatíveis com MetaTrader 5, além de Deriv API nativa e importação universal via CSV, Excel e HTML.',
                },
                {
                    question: 'O que acontece se a sincronização MT5 cair?',
                    answer:
                        'O monitor de saúde verifica continuamente e envia notificação automática por Push, E-mail e no sistema para restabelecer em segurança.',
                },
                {
                    question: 'Posso conectar múltiplas contas ao mesmo tempo?',
                    answer:
                        'Sim. Os planos Basic (até 3 contas), Pro e Premium (contas ilimitadas) suportam várias corretoras em paralelo.',
                },
                {
                    question: 'Operações duplicadas acontecem se eu importar o mesmo relatório?',
                    answer:
                        'Não. Cada ticket passa por deduplicação estrita por conta para preservar a precisão das suas métricas.',
                },
            ],
        },
        en: {
            badge: '80+ Brokers & Terminals',
            title: 'MetaTrader 5, Deriv & Multi-Broker Sync',
            shortTitle: 'MT5 & Deriv Sync',
            subtitle:
                'Connect live, demo, and Prop Firm accounts in seconds through MT5, Deriv API, or CSV/Excel/HTML reports — with strict deduplication and instant disconnection monitoring.',
            seoTitle: 'Automated MT5 & Deriv Broker Sync — Torex Journal',
            seoDescription:
                'Sync MetaTrader 5, Deriv, FTMO, Exness, and 80+ brokers automatically with live equity telemetry, duplicate-free trade import, and disconnect alerts.',
            keywords:
                'mt5 trade sync, deriv trading journal, automated broker import, prop firm mt5 tracker, torex journal integrations',
            stats: [
                { label: 'Supported Ecosystem', value: '80+ Brokers' },
                { label: 'Sync Channels', value: 'MT5 · Deriv · File' },
                { label: 'Uptime Guard', value: 'Disconnect Alerts' },
            ],
            capabilities: [
                {
                    title: 'Native MetaTrader 5 (MT5) Sync',
                    description:
                        'Import full trade history, open positions, balance/equity updates, commissions, and swaps cleanly.',
                },
                {
                    title: 'Direct Deriv API Integration',
                    description:
                        'Sync Synthetic Indices (Volatility, Boom & Crash) and Deriv contracts seamlessly.',
                },
                {
                    title: 'Universal Statement Parser (CSV / XLSX / HTML)',
                    description:
                        'Upload broker exports from MT4, MT5, cTrader, and TradingView with automatic normalization.',
                },
                {
                    title: 'Unified Multi-Account Workspace',
                    description:
                        'Switch between personal accounts and funded challenges or view aggregate stats effortlessly.',
                },
                {
                    title: 'Real-Time Disconnection Alerts',
                    description:
                        'If your MT5 bridge disconnects, Torex alerts you by Email, Push, and workspace banner immediately.',
                },
                {
                    title: 'Analytics-Only Transparency',
                    description:
                        'Built strictly for auditing and behavioral intelligence with isolated per-user credentials.',
                },
            ],
            workflowTitle: 'Connect your broker in under 60 seconds',
            workflowSteps: [
                {
                    step: '01',
                    title: 'Pick Your Connection Channel',
                    description:
                        'Choose MT5 Sync, Deriv API, or Statement Upload inside Add Trades.',
                },
                {
                    step: '02',
                    title: 'Automatic Normalization',
                    description:
                        'Symbols, fees, swaps, and ticket IDs are deduplicated and normalized automatically.',
                },
                {
                    step: '03',
                    title: 'Continuous Telemetry',
                    description:
                        'Your journal, analytics reports, and behavioral AI guardrails stay up to date automatically.',
                },
            ],
            faqs: [
                {
                    question: 'Which brokers are supported?',
                    answer:
                        '80+ MetaTrader 5 brokers and Prop Firms, native Deriv API accounts, plus universal CSV/Excel/HTML imports.',
                },
                {
                    question: 'How do I know if my MT5 connection drops?',
                    answer:
                        'Torex monitors connection health and dispatches Email, Push, and In-App warnings on disconnect or stale sync.',
                },
                {
                    question: 'Will re-importing a statement create duplicate trades?',
                    answer:
                        'No. Ticket deduplication ensures every execution is counted strictly once per account.',
                },
                {
                    question: 'How many accounts can I link?',
                    answer:
                        'Basic supports up to 3 active accounts, while Pro and Premium offer unlimited trading accounts.',
                },
            ],
        },
    },
    {
        slug: 'gestao-de-risco',
        ptPath: '/solucoes/gestao-de-risco',
        enPath: '/solutions/risk-management',
        icon: ShieldAlert,
        accentColor: 'text-rose-400',
        pt: {
            badge: 'Proteção de Capital & Prop Firms',
            title: 'Gestão de Risco, Drawdown & Auditoria para Prop Firms',
            shortTitle: 'Gestão de Risco',
            subtitle:
                'Monitorize limites diários de perda, drawdown máximo, metas de lucro de mesas proprietárias e risco real por operação antes de violar regras críticas.',
            seoTitle: 'Gestão de Risco para Traders e Prop Firms — Torex Journal',
            seoDescription:
                'Controle limite de perda diária, drawdown máximo e risco por trade para passar em desafios FTMO e mesas proprietárias com alertas proativos no Torex Journal.',
            keywords:
                'gestao de risco trading, controle drawdown prop firm, limite perda diaria mt5, auditoria mesa proprietaria, torex journal risco',
            stats: [
                { label: 'Controlo de Drawdown', value: 'Diário & Máximo' },
                { label: 'Foco Prop Firms', value: 'Limites Auditados' },
                { label: 'Alertas Críticos', value: 'Tempo Real' },
            ],
            capabilities: [
                {
                    title: 'Limites de Perda Diária e Drawdown Máximo',
                    description:
                        'Configure regras exatas por conta (ex: 5% diário / 10% total de mesa proprietária) e veja a margem de segurança restante.',
                },
                {
                    title: 'Análise de Risco Real & Exposição por Ativo',
                    description:
                        'Identifique rapidamente quando o tamanho médio do lote ou alavancagem ultrapassam a sua tolerância estatística.',
                },
                {
                    title: 'Curva de Equity vs. Drawdown Subaquático',
                    description:
                        'Inspecione a duração e profundidade de cada fase negativa para calibrar recuperação sustentável.',
                },
                {
                    title: 'Auditoria por Sessão & Calendário Económico',
                    description:
                        'Cruze operações de alto risco com horários de notícias macroeconómicas (NFP, FOMC, CPI) integrados no terminal.',
                },
                {
                    title: 'Ranking de Consistência & Premiações Torex',
                    description:
                        'Traders com 3 meses consecutivos de consistência auditada desbloqueiam reconhecimento institucional oficial.',
                },
                {
                    title: 'Avisos Multi-Canal de Violação de Plano',
                    description:
                        'Receba alertas por E-mail, Push e Painel sempre que indicadores críticos de risco se aproximam do teto.',
                },
            ],
            workflowTitle: 'Proteja o seu capital em 3 passos',
            workflowSteps: [
                {
                    step: '01',
                    title: 'Defina os Limites da Conta',
                    description:
                        'Informe saldo inicial, limite diário de perda, drawdown máximo e meta de lucro nas definições da conta.',
                },
                {
                    step: '02',
                    title: 'Monitorização Contínua',
                    description:
                        'Cada execução fechada ou aberta recalcula risco utilizado, profit factor e aderência ao plano.',
                },
                {
                    step: '03',
                    title: 'Tome Decisões Frias Baseadas em Dados',
                    description:
                        'Saiba a hora exata de parar o dia para preservar a conta e crescer o capital com longevidade.',
                },
            ],
            faqs: [
                {
                    question: 'O Torex Journal serve para desafios FTMO e outras Prop Firms?',
                    answer:
                        'Sim. Pode configurar limite diário, drawdown máximo e meta de lucro diretamente no perfil de cada conta.',
                },
                {
                    question: 'Como os alertas de risco funcionam?',
                    answer:
                        'Quando uma regra de limite ou padrão comportamental de alto risco é acionado, o sistema cria alerta no painel e notifica via Push e E-mail.',
                },
                {
                    question: 'Inclui calendário económico para evitar notícias voláteis?',
                    answer:
                        'Sim, o painel conta com Calendário Económico integrado para planear janelas operacionais seguras.',
                },
                {
                    question: 'Quais moedas e planos existem?',
                    answer:
                        'Planos em USD com conversão clara e pagamento disponível mundialmente por Cartão, Apple/Google Pay, Amazon Pay, MB WAY, Satispay, Bancontact, EPS, PIX, PayFast, Cripto, M-Pesa e e-Mola.',
                },
            ],
        },
        en: {
            badge: 'Capital Protection & Prop Firms',
            title: 'Risk Management, Drawdown & Prop Firm Auditing',
            shortTitle: 'Risk Management',
            subtitle:
                'Track daily loss limits, maximum drawdown, profit targets, and real risk per position — with proactive alerts before you ever breach a critical prop-firm rule.',
            seoTitle: 'Prop Firm Risk Management & Drawdown Tracker — Torex Journal',
            seoDescription:
                'Monitor daily loss limits, max drawdown, and per-trade risk exposure for live accounts and Prop Firm challenges with real-time alerts in Torex Journal.',
            keywords:
                'prop firm risk tracker, trading drawdown monitor, daily loss limit alert, forex capital protection, torex journal risk',
            stats: [
                { label: 'Drawdown Guard', value: 'Daily & Overall' },
                { label: 'Prop Rules Tracking', value: 'Custom Targets' },
                { label: 'Risk Notifications', value: 'Real-Time Alerts' },
            ],
            capabilities: [
                {
                    title: 'Custom Daily Loss & Max Drawdown Rules',
                    description:
                        'Set exact Prop Firm or personal account limits (e.g., 5% daily / 10% total) and track remaining buffer live.',
                },
                {
                    title: 'Per-Symbol Risk & Lot Exposure Telemetry',
                    description:
                        'Spot position sizing drift immediately before over-leveraging hurts long-term expectancy.',
                },
                {
                    title: 'Equity Curve & Underwater Drawdown',
                    description:
                        'Measure drawdown depth and recovery duration objectively across months.',
                },
                {
                    title: 'Integrated Economic Calendar Awareness',
                    description:
                        'Cross-check high-impact macro releases (CPI, FOMC, NFP) right inside the platform.',
                },
                {
                    title: 'Verified Consistency & Torex Awards',
                    description:
                        'Maintain 3 consecutive months of verified disciplined performance to earn official consistency recognition.',
                },
                {
                    title: 'Multi-Channel Risk Escalation',
                    description:
                        'Receive Email, Web Push, and Workspace warnings whenever risk metrics approach danger zones.',
                },
            ],
            workflowTitle: 'Protect your capital in 3 steps',
            workflowSteps: [
                {
                    step: '01',
                    title: 'Configure Account Risk Rules',
                    description:
                        'Set daily loss cap, max drawdown threshold, and profit target per linked account.',
                },
                {
                    step: '02',
                    title: 'Automated Real-Time Tracking',
                    description:
                        'Every synced execution recalculates buffer, expectancy, and risk compliance automatically.',
                },
                {
                    step: '03',
                    title: 'Stop Early, Compound Long-Term',
                    description:
                        'Use objective telemetry to pause on off days and stay funded for the long run.',
                },
            ],
            faqs: [
                {
                    question: 'Does this help pass and keep Prop Firm funded accounts?',
                    answer:
                        'Yes — tracking daily loss caps, max drawdown, and Tilt spikes prevents the most common causes of challenge breaches.',
                },
                {
                    question: 'Are economic news releases included?',
                    answer:
                        'Yes, Torex Journal includes an integrated Economic Calendar to help plan safe execution windows.',
                },
                {
                    question: 'Can I subscribe from any country?',
                    answer:
                        'Yes. We support global payments via Card, Amazon Pay, MB WAY, Satispay, Bancontact, EPS, PIX, PayFast, Crypto, M-Pesa, and e-Mola.',
                },
                {
                    question: 'Can I combine risk alerts with Web Push notifications?',
                    answer:
                        'Yes — activate Web Push in one click inside the app to get instant mobile/desktop alerts.',
                },
            ],
        },
    },
];

export const SOLUTION_ICON_DEFAULTS = {
    Activity,
    BarChart3,
    Sparkles,
    Target,
};
