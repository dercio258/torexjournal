import type { LucideIcon } from 'lucide-react';
import {
    Activity,
    BarChart3,
    BellRing,
    BookOpenCheck,
    BrainCircuit,
    CalendarDays,
    History,
    Layers,
    ShieldCheck,
    Users,
} from 'lucide-react';

export interface PlatformOverviewCard {
    id: string;
    icon: LucideIcon;
    accent: string;
    route: string;
    pt: {
        title: string;
        badge: string;
        summary: string;
        whyItMatters: string;
        quickTip: string;
    };
    en: {
        title: string;
        badge: string;
        summary: string;
        whyItMatters: string;
        quickTip: string;
    };
}

export interface GuideChecklistItem {
    id: string;
    route?: string;
    action?: 'enable_push' | 'replay_onboarding';
    pt: {
        step: string;
        title: string;
        description: string;
        cta: string;
    };
    en: {
        step: string;
        title: string;
        description: string;
        cta: string;
    };
}

export interface GlossaryEntry {
    term: string;
    formula?: string;
    pt: string;
    en: string;
}

export const PLATFORM_OVERVIEW_MODULES: PlatformOverviewCard[] = [
    {
        id: 'dashboard',
        icon: BarChart3,
        accent: 'text-emerald-400',
        route: '/dashboard',
        pt: {
            title: 'Painel Quantitativo (Dashboard)',
            badge: 'Visão Geral',
            summary:
                'Consolida o seu P&L líquido, Win Rate, Profit Factor, Expectativa Matemática, curva de capital e drawdown diário em tempo real.',
            whyItMatters:
                'Elimina decisões por intuição: mostra exatamente em que horários e ativos você ganha ou perde capital.',
            quickTip: 'Use os filtros de sessão (Ásia, Londres, NY) no topo para descobrir o seu melhor horário.',
        },
        en: {
            title: 'Quantitative Dashboard',
            badge: 'Overview',
            summary:
                'Aggregates net P&L, Win Rate, Profit Factor, Expectancy, equity curve, and daily drawdown live.',
            whyItMatters:
                'Replaces guesswork with clarity — revealing exact sessions and symbols driving profits or leaks.',
            quickTip: 'Filter by trading session (Asia, London, NY) at the top header anytime.',
        },
    },
    {
        id: 'sync',
        icon: Layers,
        accent: 'text-sky-400',
        route: '/add-trades',
        pt: {
            title: 'Sincronização Automática (MT5 · Deriv · CSV)',
            badge: '+80 Corretoras',
            summary:
                'Ligue contas MetaTrader 5, Deriv API ou carregue extratos CSV/Excel/HTML com deduplicação automática.',
            whyItMatters:
                'Acaba com planilhas manuais: comissões, swaps e preços entram limpos após cada operação.',
            quickTip: 'Se é iniciante, comece carregando um histórico CSV ou ligando a sua conta demo/MT5.',
        },
        en: {
            title: 'Broker & Trade Sync (MT5 · Deriv · CSV)',
            badge: '80+ Brokers',
            summary:
                'Connect MetaTrader 5, Deriv API, or upload CSV/Excel/HTML statements with strict deduplication.',
            whyItMatters:
                'Zero manual spreadsheet entry — commissions, swaps, and fills arrive cleanly.',
            quickTip: 'New traders can start in seconds with a demo MT5 link or CSV import.',
        },
    },
    {
        id: 'journal',
        icon: BookOpenCheck,
        accent: 'text-amber-400',
        route: '/journal',
        pt: {
            title: 'Diário Técnico & Emocional (2 Min)',
            badge: 'Consistência',
            summary:
                'Registe humor pré-sessão, nível de sono/foco, setup usado, tags de erro e lições por trade — incluso offline no App PWA.',
            whyItMatters:
                'Cruza o seu estado emocional com os resultados financeiros para identificar quando a psicologia está a custar dinheiro.',
            quickTip: 'Preencha ao fechar a sessão diária; leva menos de 2 minutos.',
        },
        en: {
            title: 'Technical & Emotional Journal (2 Min)',
            badge: 'Discipline',
            summary:
                'Log sleep/focus check-ins, setup tags, execution ratings, and mistake tags — works offline in the PWA.',
            whyItMatters:
                'Links psychological state directly to P&L to show how mood and fatigue impact returns.',
            quickTip: 'Complete a 2-minute wrap-up right after your session ends.',
        },
    },
    {
        id: 'backtesting',
        icon: History,
        accent: 'text-violet-400',
        route: '/backtesting',
        pt: {
            title: 'Backtesting & Replay Histórico',
            badge: 'Simulação',
            summary:
                'Reproduza velas históricas sem viés de futuro, teste setups novos, registe hipóteses e audite o Profit Factor antes da conta real.',
            whyItMatters:
                'Permite treinar 100 entradas em poucas horas sem arriscar um único dólar.',
            quickTip: 'Valide pelo menos 30–50 trades simuladas antes de levar um setup novo para conta real.',
        },
        en: {
            title: 'Backtesting & Market Replay',
            badge: 'Simulation',
            summary:
                'Replay historical candles step by step, test playbooks, log hypotheses, and audit Profit Factor safely.',
            whyItMatters:
                'Compress months of live screen time into hours without risking real money.',
            quickTip: 'Test 30–50 simulated setups before sizing up live or prop accounts.',
        },
    },
    {
        id: 'torex_ai',
        icon: BrainCircuit,
        accent: 'text-rose-400',
        route: '/torex-ai',
        pt: {
            title: 'Torex AI & Guardrails Anti-Tilt',
            badge: 'IA Comportamental',
            summary:
                'Monitoriza aumento súbito de lote após perdas (Tilt), sequências negativas, euforia pós-vitórias e responde perguntas sobre os seus dados.',
            whyItMatters:
                'Atua como freio de segurança automático antes que um dia emocional destrua semanas de disciplina.',
            quickTip: 'Ative as Notificações Push no navegador para receber alertas anti-Tilt em tempo real.',
        },
        en: {
            title: 'Torex AI & Anti-Tilt Guardrails',
            badge: 'Behavioral AI',
            summary:
                'Monitors lot escalation after losses (Tilt), losing streaks, win euphoria, and answers questions on your real data.',
            whyItMatters:
                'Acts as a preventive circuit breaker before one emotional day erases weeks of discipline.',
            quickTip: 'Enable Web Push alerts to get warned immediately when risk spikes.',
        },
    },
];

export const WORKSPACE_GUIDE_CHECKLIST: GuideChecklistItem[] = [
    {
        id: 'profile_setup',
        action: 'replay_onboarding',
        pt: {
            step: 'Etapa 01',
            title: 'Definir Perfil, Corretora e Limite Diário',
            description:
                'Personalize mercado principal, risco por trade e limite diário de perda para calibrar os seus alertas.',
            cta: 'Editar Perfil Inicial',
        },
        en: {
            step: 'Step 01',
            title: 'Set Trader Profile & Daily Loss Cap',
            description:
                'Configure your primary asset class, risk per trade, and daily guardrail cap.',
            cta: 'Update Setup',
        },
    },
    {
        id: 'connect_broker',
        route: '/add-trades',
        pt: {
            step: 'Etapa 02',
            title: 'Conectar Corretora ou Importar 1.º Relatório',
            description:
                'Vincule a sua conta MetaTrader 5, Deriv ou carregue o primeiro extrato CSV/HTML em Adicionar Operações.',
            cta: 'Adicionar Operações',
        },
        en: {
            step: 'Step 02',
            title: 'Connect Broker or Import First Statement',
            description:
                'Link MetaTrader 5, Deriv, or upload your first CSV/HTML export inside Add Trades.',
            cta: 'Open Add Trades',
        },
    },
    {
        id: 'first_journal',
        route: '/journal',
        pt: {
            step: 'Etapa 03',
            title: 'Preencher o 1.º Diário Técnico e Psicológico',
            description:
                'Registe o estado emocional do dia, setup utilizado e notas pós-sessão (leva menos de 2 minutos).',
            cta: 'Abrir Diário',
        },
        en: {
            step: 'Step 03',
            title: 'Complete Your First 2-Min Journal Log',
            description:
                'Record session focus, setup playbook, and post-session lessons in under 2 minutes.',
            cta: 'Open Journal',
        },
    },
    {
        id: 'first_backtest',
        route: '/backtesting',
        pt: {
            step: 'Etapa 04',
            title: 'Criar uma Sessão de Backtesting / Replay',
            description:
                'Teste a sua estratégia principal em velas históricas para medir Win Rate e Expectativa Matemática.',
            cta: 'Ir ao Backtesting',
        },
        en: {
            step: 'Step 04',
            title: 'Create Your First Backtesting Session',
            description:
                'Test your core strategy in historical replay to verify Win Rate and Expectancy.',
            cta: 'Open Backtesting',
        },
    },
    {
        id: 'ask_torex_ai',
        route: '/torex-ai',
        pt: {
            step: 'Etapa 05',
            title: 'Fazer a 1.ª Pergunta à Torex AI',
            description:
                'Peça um diagnóstico rápido sobre os seus horários mais lucrativos, pares e hábitos de disciplina.',
            cta: 'Abrir Torex AI',
        },
        en: {
            step: 'Step 05',
            title: 'Run Your First Torex AI Analysis',
            description:
                'Ask Torex AI to review your best trading hours, symbols, and discipline habits.',
            cta: 'Open Torex AI',
        },
    },
    {
        id: 'enable_push',
        action: 'enable_push',
        pt: {
            step: 'Etapa 06',
            title: 'Ativar Notificações Push & Instalar App PWA',
            description:
                'Receba lembretes de 2 min ao importar operações, alertas de Tilt e avisos de desconexão MT5.',
            cta: 'Ativar Push Agora',
        },
        en: {
            step: 'Step 06',
            title: 'Enable Push Alerts & Install PWA App',
            description:
                'Receive 2-min journal prompts on new trades, Tilt warnings, and MT5 disconnect alerts.',
            cta: 'Enable Push',
        },
    },
];

export const TRADING_GLOSSARY: GlossaryEntry[] = [
    {
        term: 'Profit Factor (PF)',
        formula: 'Lucro Bruto ÷ Perda Bruta',
        pt: 'Mede quanto você ganha para cada $1 perdido. Acima de 1.50 já indica vantagem matemática consistente; acima de 2.00 é excelente.',
        en: 'Measures gross profit earned per $1 lost. Above 1.50 signals healthy edge; above 2.00 is institutional-grade.',
    },
    {
        term: 'Expectativa Matemática (EV)',
        formula: '(Win% × Ganho Médio) − (Loss% × Perda Média)',
        pt: 'Mostra quanto espera ganhar em média por trade ao repetir o seu setup dezenas de vezes, combinando taxa de acerto com Risco:Retorno.',
        en: 'Average expected profit or loss per execution over a large sample combining Win Rate and Risk:Reward.',
    },
    {
        term: 'MFE & MAE',
        pt: 'MAE (Maximum Adverse Excursion) é o quanto a operação chegou a ficar negativa antes de fechar; MFE é o pico máximo de lucro alcançado durante o trade.',
        en: 'MAE is the deepest floating loss hit during a trade; MFE is the highest unrealized profit reached before exit.',
    },
    {
        term: 'Drawdown Diário vs. Máximo',
        pt: 'Drawdown é a queda do saldo desde o pico. Respeitar um limite diário rígido (ex: 2%–3%) impede que dias ruins destruam contas reais ou Prop Firms.',
        en: 'Equity decline from peak to trough. Respecting a hard daily loss cap keeps live and prop-firm accounts safe.',
    },
    {
        term: 'Tilt & Revenge Trading',
        pt: 'Comportamento emocional após perdas caracterizado por aumentar o tamanho do lote, entrar sem setup ou tentar recuperar o dinheiro na mesma hora.',
        en: 'Emotional reaction to losses shown by oversized lots, impulsive entries, and trying to win losses back immediately.',
    },
];

export const WORKSPACE_MAP_EXTRAS: Array<{
    route: string;
    icon: LucideIcon;
    pt: { title: string; desc: string };
    en: { title: string; desc: string };
}> = [
    {
        route: '/trades',
        icon: Activity,
        pt: { title: 'Operações (Trades)', desc: 'Lista filtrável de cada execução com detalhes de entrada, saída e tags.' },
        en: { title: 'Executions (Trades)', desc: 'Filterable log of every closed position with fees, R-multiples, and tags.' },
    },
    {
        route: '/reports',
        icon: ShieldCheck,
        pt: { title: 'Relatórios Avançados', desc: 'Curvas de desempenho, atribuição por ativo e exportação em PDF/CSV.' },
        en: { title: 'Advanced Reports', desc: 'Performance attribution curves and downloadable PDF/CSV institutional packs.' },
    },
    {
        route: '/economic-calendar',
        icon: CalendarDays,
        pt: { title: 'Calendário Económico', desc: 'Notícias macroeconómicas (CPI, NFP, taxas de juro) integradas ao painel.' },
        en: { title: 'Economic Calendar', desc: 'High-impact macro releases (CPI, FOMC, NFP) inside your workspace.' },
    },
    {
        route: '/network',
        icon: Users,
        pt: { title: 'Comunidade & Ranking', desc: 'Salas temáticas de traders, ideias partilhadas e ranking de consistência.' },
        en: { title: 'Community & Leaderboard', desc: 'Trader chat rooms, verified trade ideas, and consistency rankings.' },
    },
    {
        route: '/notifications',
        icon: BellRing,
        pt: { title: 'Central de Alertas', desc: 'Histórico de avisos de risco, desconexões MT5 e recomendações comportamentais.' },
        en: { title: 'Alert Center', desc: 'Archive of risk warnings, MT5 disconnects, and AI coaching prompts.' },
    },
];
