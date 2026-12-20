export type Locale = 'pt' | 'en';

export const SITE_URL = (import.meta.env.PUBLIC_SITE_URL || 'https://torexjournal.com').replace(/\/+$/, '');
export const APP_URL = (import.meta.env.PUBLIC_APP_URL || 'https://app.torexjournal.com').replace(/\/+$/, '');

export const appHref = (path: string, locale: Locale = 'pt'): string => {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (locale === 'en' && !clean.startsWith('/en/')) {
    return `${APP_URL}/en${clean}`;
  }
  return `${APP_URL}${clean}`;
};

export const COMPANY_INFO = {
  brand: 'Torex Journal',
  email: 'info@torexjournal.com',
  headquarters: {
    pt: 'Maputo, Moçambique · Operação Global',
    en: 'Maputo, Mozambique · Global Operations',
  },
  regions: {
    pt: 'Moçambique, Brasil, Portugal, Angola, África do Sul, Europa, América do Norte e Operação Mundial (24/7)',
    en: 'Mozambique, Brazil, Portugal, Angola, South Africa, Europe, North America & Worldwide Coverage (24/7)',
  },
  supportHours: {
    pt: 'Segunda a Sábado · 07:00 – 20:00 (CAT / UTC+2)',
    en: 'Monday to Saturday · 07:00 – 20:00 (CAT / UTC+2)',
  },
} as const;

export const DASHBOARD_PREVIEW_IMG =
  'https://pub-354475384fd04c1e8c075e14e17ed14d.r2.dev/produtos/originals/1790959463602_0d9ff4122d063a3e_img-20260911-wa0012.jpg';

export type SolutionSlug =
  | 'backtesting'
  | 'torex-ai'
  | 'diario-de-trading'
  | 'sincronizacao-mt5'
  | 'gestao-de-risco';

export interface SolutionCopy {
  badge: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string;
  stats: Array<{ label: string; value: string }>;
  capabilities: Array<{ title: string; description: string }>;
  workflowSteps: Array<{ step: string; title: string; description: string }>;
  faqs: Array<{ question: string; answer: string }>;
}

export interface SolutionDefinition {
  slug: SolutionSlug;
  ptPath: string;
  enPath: string;
  image: string;
  pt: SolutionCopy;
  en: SolutionCopy;
}

export const SOLUTIONS: SolutionDefinition[] = [
  {
    slug: 'backtesting',
    ptPath: '/solucoes/backtesting',
    enPath: '/en/solutions/backtesting',
    image: '/assets/seo/torex-backtesting-replay.jpg',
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
            'Avance, pause e execute ordens simuladas com Stop Loss, Take Profit e risco percentual realista nas sessões de Londres, Nova Iorque e Ásia.',
        },
        {
          title: 'Múltiplas Sessões & Playbooks',
          description:
            'Separe backtests por estratégia, ativo ou janela horária e compare performance entre diferentes setups lado a lado.',
        },
        {
          title: 'MFE & MAE nas Simulações',
          description:
            'Visualize a excursão favorável e adversa máxima de cada trade simulado para calibrar stops e alvos com precisão estatística.',
        },
        {
          title: 'Diário de Estratégia Dedicado',
          description:
            'Anexe notas técnicas, tags e regras de entrada diretamente em cada sessão sem poluir os resultados da conta real.',
        },
      ],
      workflowSteps: [
        {
          step: '01',
          title: 'Configure o ativo, saldo inicial e período',
          description: 'Escolha XAUUSD, EURUSD, NAS100 ou cripto e defina o capital virtual e risco padrão por operação.',
        },
        {
          step: '02',
          title: 'Execute no Replay com gestão real',
          description: 'Coloque ordens a mercado, limit ou stop com cálculo automático de lotes e relação risco-retorno.',
        },
        {
          step: '03',
          title: 'Audite a Expectativa Matemática',
          description: 'Revise curva de capital, Profit Factor, Drawdown e tags vencedoras antes de ir para conta financiada ou real.',
        },
      ],
      faqs: [
        {
          question: 'Posso separar sessões de backtest da minha conta real MT5?',
          answer: 'Sim. As sessões de backtesting ficam isoladas por estratégia, sem misturar o P&L com as suas contas MT5 ou Deriv.',
        },
        {
          question: 'Quais ativos são suportados no Market Replay?',
          answer: 'Pares de Forex (EURUSD, GBPUSD, USDJPY), metais (XAUUSD), índices (US30, NAS100) e principais criptoativos.',
        },
      ],
    },
    en: {
      badge: 'Simulation & Market Replay',
      title: 'Backtesting & Historical Market Replay',
      shortTitle: 'Backtesting & Replay',
      subtitle:
        'Replay Forex, Gold (XAUUSD), Indices, and Crypto bar by bar, validate playbooks quantitatively, and verify positive expectancy before risking live capital.',
      seoTitle: 'Trading Backtesting & Market Replay — Torex Journal',
      seoDescription:
        'Run candle-by-candle Forex, Gold, and Indices backtesting sessions with integrated journaling, MFE/MAE stats, and expectancy tracking on Torex Journal.',
      keywords:
        'trading backtesting, forex market replay, xauusd backtest simulator, strategy journal, torex journal backtesting',
      stats: [
        { label: 'Timeframes', value: 'M1 to D1' },
        { label: 'Audited Metrics', value: 'Win Rate · PF · EV' },
        { label: 'Playbook Journal', value: '100% Integrated' },
      ],
      capabilities: [
        {
          title: 'Bar-by-Bar Historical Replay',
          description:
            'Step through London, New York, and Asian sessions with realistic Stop Loss, Take Profit, and percentage risk sizing.',
        },
        {
          title: 'Multi-Session Playbook Testing',
          description:
            'Organize backtests by strategy, symbol, or time window and benchmark setups side by side.',
        },
        {
          title: 'MFE & MAE Excursion Analytics',
          description:
            'Measure Maximum Favorable and Adverse Excursion across simulated trades to optimize stop placement and profit targets.',
        },
        {
          title: 'Isolated Strategy Notes',
          description:
            'Attach screenshots, tags, and rule checks inside each replay session without polluting live account metrics.',
        },
      ],
      workflowSteps: [
        {
          step: '01',
          title: 'Pick symbol, capital & date range',
          description: 'Select XAUUSD, EURUSD, NAS100, or Crypto and configure starting balance and risk rules.',
        },
        {
          step: '02',
          title: 'Execute with real position sizing',
          description: 'Place market, limit, or stop orders with automatic lot calculation and R-multiple tracking.',
        },
        {
          step: '03',
          title: 'Audit statistical edge',
          description: 'Inspect equity curve, Profit Factor, Drawdown, and best-performing tags before trading live.',
        },
      ],
      faqs: [
        {
          question: 'Are backtesting sessions isolated from live MT5 accounts?',
          answer: 'Yes. Every replay session is tracked separately by strategy and never mixes with live broker P&L.',
        },
        {
          question: 'Which markets can I replay?',
          answer: 'Major Forex pairs, Gold (XAUUSD), Indices (NAS100, US30), and top crypto instruments.',
        },
      ],
    },
  },
  {
    slug: 'torex-ai',
    ptPath: '/solucoes/torex-ai',
    enPath: '/en/solutions/torex-ai',
    image: '/assets/seo/torex-ai-spotlight.jpg',
    pt: {
      badge: 'Inteligência Artificial Comportamental',
      title: 'Torex AI — Auditoria Comportamental e Insights em Tempo Real',
      shortTitle: 'Torex AI & Anti-Tilt',
      subtitle:
        'A Torex AI analisa automaticamente as suas operações importadas e o preenchimento do Diário para detetar tilt, revenge trading, overtrading e revelar onde está o seu melhor edge.',
      seoTitle: 'Torex AI — Inteligência Artificial para Traders e Anti-Tilt',
      seoDescription:
        'Descubra erros invisíveis, detete tilt e overtrading automaticamente e receba diagnósticos personalizados de IA no Dashboard do Torex Journal.',
      keywords:
        'inteligencia artificial trading, ai trading journal, detector de tilt trading, psicologia de trading ia, torex ai',
      stats: [
        { label: 'Deteção Comportamental', value: 'Tilt · FOMO · Overtrading' },
        { label: 'Insights no Dashboard', value: 'Pós-Importação' },
        { label: 'Base de Análise', value: 'Os Seus Trades Reais' },
      ],
      capabilities: [
        {
          title: 'Alertas Anti-Tilt & Revenge Trading',
          description:
            'Identifica escalada súbita de lote após sequências negativas e sinaliza padrões emocionais antes de comprometer a conta.',
        },
        {
          title: 'Insights Inteligentes Pós-Importação',
          description:
            'Sempre que importa operações do MT5, Deriv ou CSV, a IA avalia o seu desempenho e o preenchimento do Diário gerando recomendações acionáveis.',
        },
        {
          title: 'Chat Analítico Sobre a Sua Conta',
          description:
            'Faça perguntas diretas sobre o seu histórico — melhor sessão, pior ativo, impacto das notícias ou horários mais lucrativos.',
        },
        {
          title: 'Correlação Psicologia vs. P&L',
          description:
            'Cruza o seu registo emocional (sono, foco, stress, adesão ao plano) com os resultados financeiros reais.',
        },
      ],
      workflowSteps: [
        {
          step: '01',
          title: 'Sincronize ou importe operações',
          description: 'Cada lote de operações sincronizadas aciona automaticamente o motor analítico comportamental.',
        },
        {
          step: '02',
          title: 'Preencha o Diário técnico e mental',
          description: 'Tags de setup e check-ins rápidos alimentam a precisão dos diagnósticos da IA.',
        },
        {
          step: '03',
          title: 'Receba insights claros e objetivos',
          description: 'Acompanhe alertas no Dashboard e converse com a Torex AI para ajustar o seu plano operacional.',
        },
      ],
      faqs: [
        {
          question: 'A Torex AI dá sinais de compra ou venda?',
          answer: 'Não. A Torex AI é uma ferramenta de auditoria quantitativa e comportamental focada nos seus próprios dados, disciplina e gestão de risco.',
        },
        {
          question: 'Os meus dados de trading são privados?',
          answer: 'Sim. A análise é isolada por conta e nunca partilhada com outros utilizadores.',
        },
      ],
    },
    en: {
      badge: 'Behavioral Trading AI',
      title: 'Torex AI — Behavioral Auditing & Post-Import Insights',
      shortTitle: 'Torex AI & Anti-Tilt',
      subtitle:
        'Torex AI automatically analyzes imported trades and journal completion to flag tilt, revenge trading, and overtrading while surfacing your highest-expectancy edge.',
      seoTitle: 'Torex AI — AI Trading Coach & Anti-Tilt Analytics',
      seoDescription:
        'Detect tilt, revenge trading, and overtrading automatically with post-import AI insights grounded in your real trade history on Torex Journal.',
      keywords:
        'ai trading journal, trading tilt detection, behavioral trading analytics, ai trading coach, torex ai',
      stats: [
        { label: 'Pattern Detection', value: 'Tilt · FOMO · Overtrading' },
        { label: 'Dashboard Insights', value: 'Post-Import' },
        { label: 'Grounded In', value: 'Your Real Trades' },
      ],
      capabilities: [
        {
          title: 'Anti-Tilt & Revenge Guardrails',
          description:
            'Detects sudden lot escalation after losing streaks and warns you before discipline breaks turn into blown accounts.',
        },
        {
          title: 'Automatic Post-Import Diagnostics',
          description:
            'Every MT5, Deriv, or CSV sync triggers behavioral scoring and actionable dashboard insights.',
        },
        {
          title: 'Conversational Portfolio Audit',
          description:
            'Ask natural-language questions about your best session, worst symbol, or setup win rate directly over your real data.',
        },
        {
          title: 'Psychology-to-P&L Correlation',
          description:
            'Connects sleep, stress, focus, and plan adherence logs directly to win rate and profit factor.',
        },
      ],
      workflowSteps: [
        {
          step: '01',
          title: 'Sync or upload trades',
          description: 'Imported trades automatically run through the behavioral ML pipeline.',
        },
        {
          step: '02',
          title: 'Log journal tags & mindset',
          description: 'Quick setup tags and mental check-ins sharpen every AI insight.',
        },
        {
          step: '03',
          title: 'Act on clear edge insights',
          description: 'Review prioritized warnings on your Dashboard and iterate your trading plan.',
        },
      ],
      faqs: [
        {
          question: 'Does Torex AI generate trade signals?',
          answer: 'No. Torex AI audits your execution, risk discipline, and statistical edge based strictly on your own history.',
        },
        {
          question: 'Is my trading data private?',
          answer: 'Yes. All analytics are isolated to your account and never shared with third parties.',
        },
      ],
    },
  },
  {
    slug: 'diario-de-trading',
    ptPath: '/solucoes/diario-de-trading',
    enPath: '/en/solutions/diario-de-trading',
    image: '/assets/seo/torex-university-academy.jpg',
    pt: {
      badge: 'Diário Quantitativo & Analytics',
      title: 'Diário de Trading Profissional com Calendário de P&L e MFE/MAE',
      shortTitle: 'Diário de Trading',
      subtitle:
        'Transforme cada operação numa lição mensurável com calendário diário de resultados, tags de setup e erros, notas técnicas, screenshots e mais de 30 métricas institucionais.',
      seoTitle: 'Diário de Trading Profissional — Torex Journal',
      seoDescription:
        'Organize as suas operações de Forex, Ouro, Índices e Cripto com calendário de P&L, MFE/MAE, Profit Factor, Expectativa e notas visuais no Torex Journal.',
      keywords:
        'diario de trading, trading journal portugues, calendario pnl trading, mfe mae trading, relatorios de trading',
      stats: [
        { label: 'Métricas Quantitativas', value: '30+ KPIs' },
        { label: 'Calendário Interativo', value: 'Diário & Mensal' },
        { label: 'Modo Offline PWA', value: 'Desktop & Mobile' },
      ],
      capabilities: [
        {
          title: 'Calendário Visual de P&L',
          description:
            'Veja dias positivos, negativos, número de operações e notas diárias num calendário rápido e limpo.',
        },
        {
          title: 'Tags de Estratégia, Sessão e Erros',
          description:
            'Descubra exatamente quanto custa cada erro (entrada precoce, mover stop, operar fora do plano) em dólares reais.',
        },
        {
          title: 'Relatórios por Ativo, Hora e Dia da Semana',
          description:
            'Elimine horários e pares onde perde dinheiro e concentre risco nas janelas de maior expectativa.',
        },
        {
          title: 'MFE, MAE e Eficiência de Saída',
          description:
            'Avalie se está a fechar vencedores cedo demais ou a segurar perdedores além do ponto ótimo.',
        },
      ],
      workflowSteps: [
        {
          step: '01',
          title: 'Centralize todas as suas contas',
          description: 'Combine contas reais, demo e prop firms num único painel com filtro instantâneo por conta.',
        },
        {
          step: '02',
          title: 'Anote em menos de 2 minutos',
          description: 'Classifique setup, estado emocional e anexe capturas do gráfico logo após o fecho da sessão.',
        },
        {
          step: '03',
          title: 'Revise padrões semanais',
          description: 'Use relatórios comparativos e resumos automáticos para evoluir com consistência.',
        },
      ],
      faqs: [
        {
          question: 'Posso usar o diário no telemóvel e offline?',
          answer: 'Sim. O Torex Journal funciona como App PWA instalável com acesso offline ao seu diário e métricas em cache.',
        },
      ],
    },
    en: {
      badge: 'Quantitative Journal & Analytics',
      title: 'Professional Trading Journal with P&L Calendar & MFE/MAE',
      shortTitle: 'Trading Journal',
      subtitle:
        'Turn every trade into measurable edge with an interactive daily P&L calendar, custom setup/mistake tags, chart screenshots, and 30+ institutional metrics.',
      seoTitle: 'Professional Trading Journal & Analytics — Torex Journal',
      seoDescription:
        'Track Forex, Gold, Indices, and Crypto trades with an interactive P&L calendar, MFE/MAE stats, Profit Factor, and Expectancy on Torex Journal.',
      keywords:
        'trading journal, pnl calendar, forex trading analytics, mfe mae trading stats, best trading journal',
      stats: [
        { label: 'Quantitative KPIs', value: '30+ Metrics' },
        { label: 'Interactive Calendar', value: 'Daily & Monthly' },
        { label: 'Offline PWA App', value: 'Desktop & Mobile' },
      ],
      capabilities: [
        {
          title: 'Visual P&L Calendar',
          description: 'Review green/red days, trade counts, and session notes in a fast, uncluttered calendar view.',
        },
        {
          title: 'Setup & Mistake Cost Tagging',
          description: 'Quantify the exact dollar cost of early entries, moved stops, or off-plan trades.',
        },
        {
          title: 'Time-of-Day & Symbol Breakdowns',
          description: 'Cut unprofitable sessions and focus risk on your highest-expectancy hours and pairs.',
        },
        {
          title: 'MFE, MAE & Exit Efficiency',
          description: 'See whether you cut winners too early or hold drawdowns past statistical limits.',
        },
      ],
      workflowSteps: [
        {
          step: '01',
          title: 'Unify every account',
          description: 'Track live, demo, and funded prop firm accounts in one workspace with instant filtering.',
        },
        {
          step: '02',
          title: 'Journal in under 2 minutes',
          description: 'Tag setups, log mindset, and attach chart screenshots right after market close.',
        },
        {
          step: '03',
          title: 'Audit weekly performance',
          description: 'Spot recurring leaks and compound what actually works.',
        },
      ],
      faqs: [
        {
          question: 'Can I access my trading journal on mobile and offline?',
          answer: 'Yes. Install the Torex Journal PWA to review cached metrics and journal notes on desktop or mobile.',
        },
      ],
    },
  },
  {
    slug: 'sincronizacao-mt5',
    ptPath: '/solucoes/sincronizacao-mt5',
    enPath: '/en/solutions/sincronizacao-mt5',
    image: '/assets/seo/torex-brokers-sync.jpg',
    pt: {
      badge: 'Auto-Sync MT5 & Deriv',
      title: 'Sincronização Automática MetaTrader 5 (Cloud/EA) & Deriv API',
      shortTitle: 'Auto-Sync MT5 & Deriv',
      subtitle:
        'Esqueça folhas de cálculo manuais. Conecte contas MetaTrader 5 (via Cloud ou Expert Advisor) e Deriv API para importar trades, comissões, swaps e posições abertas em tempo real.',
      seoTitle: 'Sincronização Automática MetaTrader 5 e Deriv — Torex Journal',
      seoDescription:
        'Importe trades do MetaTrader 5 (Exness, FTMO, IC Markets, XM, Pepperstone) e Deriv API automaticamente para o seu Diário de Trading.',
      keywords:
        'sincronizacao metatrader 5, diario trading mt5 automatico, deriv api trading journal, exness ftmo journal, importar trades mt5',
      stats: [
        { label: 'Servidores MT5', value: '+500 Suportados' },
        { label: 'Métodos de Ligação', value: 'Cloud · EA · API · CSV' },
        { label: 'Dados Capturados', value: 'P&L · Swap · Comissão' },
      ],
      capabilities: [
        {
          title: 'Conexão MT5 Cloud & Expert Advisor',
          description:
            'Sincronize via servidor Cloud sem precisar manter o PC ligado ou use o nosso EA leve diretamente no seu terminal MT5.',
        },
        {
          title: 'Integração Nativa Deriv API',
          description:
            'Conecte índices sintéticos (Volatility, Boom/Crash) e Forex na Deriv com token de leitura segura.',
        },
        {
          title: 'Importação Inteligente CSV / HTML',
          description:
            'Carregue relatórios de qualquer corretora ou mesa proprietária com deduplicação automática de tickets.',
        },
        {
          title: 'Múltiplas Contas no Mesmo Painel',
          description:
            'Alterne entre contas Exness, FTMO, FundedNext, IC Markets, XM ou Deriv num único clique.',
        },
      ],
      workflowSteps: [
        {
          step: '01',
          title: 'Escolha a corretora e o método',
          description: 'Selecione MetaTrader 5 (Cloud/EA), Deriv API ou upload de relatório.',
        },
        {
          step: '02',
          title: 'Validação segura com credenciais read-only',
          description: 'Usamos senha de investidor (MT5) ou token read-only (Deriv) encriptados em repouso.',
        },
        {
          step: '03',
          title: 'Atualização automática a cada trade',
          description: 'Assim que uma operação fecha, as métricas e insights da IA atualizam sozinhos.',
        },
      ],
      faqs: [
        {
          question: 'A sincronização consegue abrir ou fechar ordens na minha corretora?',
          answer: 'Não. A ligação MT5 utiliza senha de investidor (somente leitura) e a Deriv usa permissões de leitura para máxima segurança.',
        },
      ],
    },
    en: {
      badge: 'MT5 & Deriv Auto-Sync',
      title: 'Automatic MetaTrader 5 (Cloud/EA) & Deriv API Sync',
      shortTitle: 'MT5 & Deriv Sync',
      subtitle:
        'Eliminate manual spreadsheets. Connect MetaTrader 5 (Cloud or EA) and Deriv API to sync trades, commissions, swaps, and open positions automatically.',
      seoTitle: 'Automatic MetaTrader 5 & Deriv Trading Sync — Torex Journal',
      seoDescription:
        'Auto-sync trades from MetaTrader 5 (Exness, FTMO, IC Markets, XM, Pepperstone) and Deriv API straight into Torex Journal.',
      keywords:
        'metatrader 5 trading journal, mt5 auto sync, deriv api journal, ftmo trading journal, automatic trade import',
      stats: [
        { label: 'MT5 Servers', value: '500+ Supported' },
        { label: 'Sync Methods', value: 'Cloud · EA · API · CSV' },
        { label: 'Captured Fields', value: 'P&L · Swap · Fees' },
      ],
      capabilities: [
        {
          title: 'MT5 Cloud & Expert Advisor Sync',
          description: 'Sync via Cloud without leaving your terminal open, or attach our lightweight MT5 Expert Advisor.',
        },
        {
          title: 'Native Deriv API Integration',
          description: 'Track Synthetic Indices (Volatility, Boom/Crash) and Forex with read-only API tokens.',
        },
        {
          title: 'Smart CSV / HTML Importer',
          description: 'Upload broker statements with automatic ticket deduplication and fee normalization.',
        },
        {
          title: 'Multi-Account Portfolio View',
          description: 'Switch seamlessly between Exness, FTMO, FundedNext, IC Markets, XM, and Deriv accounts.',
        },
      ],
      workflowSteps: [
        {
          step: '01',
          title: 'Choose broker & sync mode',
          description: 'Pick MT5 Cloud, MT5 EA, Deriv API, or statement upload.',
        },
        {
          step: '02',
          title: 'Connect securely (read-only)',
          description: 'Encrypted investor passwords and read-only tokens protect your trading capital.',
        },
        {
          step: '03',
          title: 'Automatic post-trade updates',
          description: 'Every closed trade updates your dashboard KPIs and triggers AI behavioral insights.',
        },
      ],
      faqs: [
        {
          question: 'Can Torex Journal place or close trades on my account?',
          answer: 'Never. Broker connections use read-only investor passwords and read-only tokens strictly for analytics.',
        },
      ],
    },
  },
  {
    slug: 'gestao-de-risco',
    ptPath: '/solucoes/gestao-de-risco',
    enPath: '/en/solutions/gestao-de-risco',
    image: '/assets/seo/torex-backtesting-replay.jpg',
    pt: {
      badge: 'Prop Firms & Controlo de Drawdown',
      title: 'Gestão de Risco & Guardrails para Mesas Proprietárias',
      shortTitle: 'Gestão de Risco & Prop Firms',
      subtitle:
        'Proteja desafios FTMO, FundedNext e capital próprio com alertas de perda diária, controlo de drawdown máximo, cálculo de R-múltiplo e disciplina operacional verificada.',
      seoTitle: 'Gestão de Risco e Controle de Drawdown para Prop Firms — Torex Journal',
      seoDescription:
        'Monitore limite de perda diária, drawdown máximo e regras de Prop Firms (FTMO, FundedNext) em tempo real com alertas automáticos no Torex Journal.',
      keywords:
        'gestao de risco trading, controle drawdown prop firm, ftmo drawdown tracker, calculadora risco trading, torex journal risco',
      stats: [
        { label: 'Regras Monitorizadas', value: 'Daily Loss · Max DD' },
        { label: 'Alertas Críticos', value: 'Web Push · In-App' },
        { label: 'Cálculo de Posição', value: 'Risco % & R-Múltiplo' },
      ],
      capabilities: [
        {
          title: 'Regras de Prop Firm Integradas',
          description:
            'Defina limite de perda diária, drawdown máximo e meta de lucro por conta financiada e acompanhe a margem restante ao cêntimo.',
        },
        {
          title: 'Alertas de Quebra de Disciplina',
          description:
            'Receba avisos imediatos quando se aproxima do limite diário ou aumenta a alavancagem fora do plano.',
        },
        {
          title: 'Análise de R-Múltiplo & Expectativa',
          description:
            'Avalie o desempenho normalizado pelo risco assumido — essencial para escalar capital com estabilidade.',
        },
        {
          title: 'Calendário Económico Integrado',
          description:
            'Evite surpresas em notícias de alto impacto (CPI, NFP, FOMC) diretamente ligadas às regras de mesas proprietárias.',
        },
      ],
      workflowSteps: [
        {
          step: '01',
          title: 'Defina os limites da conta',
          description: 'Informe drawdown diário, drawdown total e meta de aprovação da mesa proprietária ou conta pessoal.',
        },
        {
          step: '02',
          title: 'Acompanhe em tempo real',
          description: 'O painel calcula automaticamente o risco restante e alerta antes de atingir limites críticos.',
        },
        {
          step: '03',
          title: 'Escale com consistência auditável',
          description: 'Exporte relatórios claros e mantenha histórico limpo de aderência às regras de risco.',
        },
      ],
      faqs: [
        {
          question: 'Funciona para qualquer mesa proprietária?',
          answer: 'Sim. Pode configurar regras customizadas para FTMO, FundedNext, Funding Pips, The5ers, E8 e contas pessoais.',
        },
      ],
    },
    en: {
      badge: 'Prop Firms & Drawdown Control',
      title: 'Risk Management & Prop Firm Drawdown Guardrails',
      shortTitle: 'Risk & Prop Firms',
      subtitle:
        'Protect FTMO, FundedNext, and personal accounts with daily loss guardrails, max drawdown tracking, R-multiple analytics, and high-impact news awareness.',
      seoTitle: 'Prop Firm Risk Management & Drawdown Tracker — Torex Journal',
      seoDescription:
        'Track daily loss limits, max drawdown, R-multiples, and Prop Firm rules (FTMO, FundedNext) with real-time alerts on Torex Journal.',
      keywords:
        'prop firm drawdown tracker, trading risk management, ftmo risk calculator, daily loss limit alert, torex journal',
      stats: [
        { label: 'Tracked Rules', value: 'Daily Loss · Max DD' },
        { label: 'Real-Time Alerts', value: 'Web Push · In-App' },
        { label: 'Position Sizing', value: 'Risk % & R-Multiple' },
      ],
      capabilities: [
        {
          title: 'Custom Prop Firm Rules',
          description: 'Set daily loss limits, max drawdown, and profit targets per account with live remaining-buffer tracking.',
        },
        {
          title: 'Discipline Breach Alerts',
          description: 'Get warned before crossing daily risk thresholds or oversizing positions.',
        },
        {
          title: 'R-Multiple & Expectancy Engine',
          description: 'Measure performance normalized by risk unit so you can scale capital predictably.',
        },
        {
          title: 'Integrated Economic Calendar',
          description: 'Stay ahead of high-impact news events (NFP, CPI, FOMC) that affect prop firm compliance.',
        },
      ],
      workflowSteps: [
        {
          step: '01',
          title: 'Set your risk limits',
          description: 'Enter daily loss cap, max drawdown, and profit target per funded or personal account.',
        },
        {
          step: '02',
          title: 'Monitor live buffers',
          description: 'Track remaining drawdown automatically with proactive alerts.',
        },
        {
          step: '03',
          title: 'Scale with auditable consistency',
          description: 'Review rule compliance reports across every evaluation phase.',
        },
      ],
      faqs: [
        {
          question: 'Does this support any prop firm?',
          answer: 'Yes. Configure custom rules for FTMO, FundedNext, Funding Pips, The5ers, E8, or your own live account.',
        },
      ],
    },
  },
];

export const BROKERS_CATALOG = [
  { name: 'MetaTrader 5 (Cloud & EA)', category: 'Platform', sync: 'Auto-Sync + EA', markets: 'Forex, Índices, Ouro, Cripto' },
  { name: 'Deriv API', category: 'Broker', sync: 'API Nativa (Read-Only)', markets: 'Índices Sintéticos, Forex, Cripto' },
  { name: 'Exness', category: 'Broker', sync: 'MT5 Auto-Sync (+65 servidores)', markets: 'Forex, XAUUSD, Índices, Cripto' },
  { name: 'FTMO', category: 'Prop Firm', sync: 'MT5 Sync + Guardrails', markets: 'Forex, Ouro, Índices' },
  { name: 'FundedNext', category: 'Prop Firm', sync: 'MT5 Sync + Guardrails', markets: 'Forex, Ouro, Índices' },
  { name: 'IC Markets', category: 'Broker', sync: 'MT5 Auto-Sync', markets: 'Forex, Índices, Commodities' },
  { name: 'XM', category: 'Broker', sync: 'MT5 Auto-Sync', markets: 'Forex, Metais, Ações, Índices' },
  { name: 'Pepperstone', category: 'Broker', sync: 'MT5 Auto-Sync', markets: 'Forex, CFDs, Índices' },
  { name: 'HFM (HotForex)', category: 'Broker', sync: 'MT5 Auto-Sync', markets: 'Forex, Ouro, Índices' },
  { name: 'The5ers', category: 'Prop Firm', sync: 'MT5 Sync + Guardrails', markets: 'Forex, Ouro, Índices' },
  { name: 'Funding Pips', category: 'Prop Firm', sync: 'MT5 Sync + Guardrails', markets: 'Forex, Metais, Índices' },
  { name: 'CSV / Excel / HTML Universal', category: 'Import', sync: 'Upload Inteligente', markets: 'Qualquer Corretora ou Exchange' },
] as const;

export const PRICING_PLANS = [
  {
    id: 'basic',
    badgePt: 'Essencial',
    badgeEn: 'Essential',
    taglinePt: 'Ideal para traders a estruturar disciplina e métricas.',
    taglineEn: 'Built for traders structuring discipline and core metrics.',
    monthlyUsd: 12,
    yearlyMonthlyUsd: 9,
    popular: false,
    featuresPt: [
      'Até 2 contas de trading ativas',
      'Sincronização MT5 EA, Deriv API e CSV',
      'Diário completo com Calendário P&L e Tags',
      'Métricas quantitativas (Win Rate, PF, MFE/MAE)',
      'Acesso offline via App PWA',
    ],
    featuresEn: [
      'Up to 2 active trading accounts',
      'MT5 EA, Deriv API & CSV trade imports',
      'Full Trading Journal with P&L Calendar & Tags',
      'Quantitative KPIs (Win Rate, PF, MFE/MAE)',
      'Offline-ready PWA App access',
    ],
  },
  {
    id: 'pro',
    badgePt: 'Pro',
    badgeEn: 'Pro',
    taglinePt: 'Para traders ativos e mesas proprietárias que buscam consistência.',
    taglineEn: 'For active & prop firm traders scaling consistency.',
    monthlyUsd: 24,
    yearlyMonthlyUsd: 18,
    popular: true,
    featuresPt: [
      'Até 10 contas ativas (Reais + Prop Firms)',
      'Torex AI Comportamental & Alertas Anti-Tilt',
      'Backtesting & Market Replay ilimitado',
      'Guardrails de Drawdown e perda diária',
      'Sincronização MT5 Cloud & Deriv em tempo real',
      'Torex University & Playbooks completos',
    ],
    featuresEn: [
      'Up to 10 active accounts (Live + Prop Firms)',
      'Torex AI Behavioral Diagnostics & Anti-Tilt Alerts',
      'Unlimited Backtesting & Market Replay sessions',
      'Prop Firm Drawdown & Daily Loss Guardrails',
      'Real-time MT5 Cloud & Deriv API sync',
      'Full Torex University & Playbooks access',
    ],
  },
  {
    id: 'premium',
    badgePt: 'Premium',
    badgeEn: 'Premium',
    taglinePt: 'Infraestrutura máxima para equipas, mentores e alta performance.',
    taglineEn: 'Maximum infrastructure for high-volume traders & mentors.',
    monthlyUsd: 49,
    yearlyMonthlyUsd: 37,
    popular: false,
    featuresPt: [
      'Contas de trading ilimitadas',
      'Prioridade máxima na Torex AI & Insights profundos',
      'Backtesting multi-estratégia + exportação avançada',
      'Espaços de mentoria e comunidade avançada',
      'Suporte prioritário multicanal (PT & EN)',
    ],
    featuresEn: [
      'Unlimited active trading accounts',
      'Priority Torex AI & deep behavioral audits',
      'Multi-strategy backtesting + advanced exports',
      'Mentor spaces & community tools',
      'Priority multilingual support (PT & EN)',
    ],
  },
] as const;
