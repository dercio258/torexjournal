import type { UserEntity } from '../users/user.entity';

export interface SubtleOnboardingProfile {
    onboardingMarketLabel: string;
    onboardingPainHook: string;
    onboardingSolutionHint: string;
}

export function buildSubtleOnboardingProfile(
    user: Partial<UserEntity> | null | undefined,
    locale: 'pt' | 'en' = 'pt',
): SubtleOnboardingProfile {
    const isEn = locale === 'en';
    const answers =
        user?.surveyAnswers && typeof user.surveyAnswers === 'object'
            ? (user.surveyAnswers as Record<string, any>)
            : {};

    const market = String(answers.market || '').trim().toLowerCase();
    const discipline = String(answers.discipline || '').trim().toLowerCase();
    const goal = String(answers.goal || '').trim().toLowerCase();
    const entity = String(answers.entity || '').trim().toLowerCase();
    const experience = String(answers.experience || '').trim().toLowerCase();
    const preferredBroker = String(answers.preferredBroker || '').trim().toLowerCase();

    let onboardingMarketLabel: string;
    switch (market) {
        case 'forex':
            onboardingMarketLabel = isEn ? 'Forex & Gold' : 'Forex e Ouro';
            break;
        case 'synthetic':
            onboardingMarketLabel = isEn ? 'Synthetics' : 'Sintéticos';
            break;
        case 'indices':
            onboardingMarketLabel = isEn ? 'Indices' : 'Índices';
            break;
        case 'crypto':
            onboardingMarketLabel = isEn ? 'Crypto' : 'Criptoativos';
            break;
        default:
            onboardingMarketLabel = isEn ? 'the markets' : 'os mercados financeiros';
            break;
    }

    let onboardingPainHook: string;
    if (discipline === 'struggling') {
        onboardingPainHook = isEn
            ? 'on tough days, what weighs most is rarely reading the chart — it is that quick off-plan sequence that erases an entire week of focus'
            : 'em muitos dias difíceis, o que mais pesa não é a leitura do gráfico — mas aquela sequência rápida fora do plano que apaga o esforço da semana';
    } else if (goal === 'management' || entity === 'company') {
        onboardingPainHook = isEn
            ? 'in prop firm evaluations, the real turning point is rarely catching more entries — it is protecting daily drawdown when a session starts against you'
            : 'em avaliações de Prop Firm, o verdadeiro divisor de águas raramente é acertar mais operações — é proteger o drawdown diário quando a sessão não começa a favor';
    } else if (discipline === 'no_plan' || experience === 'beginner') {
        onboardingPainHook = isEn
            ? 'early on, the most exhausting part is trying to refine a strategy from memory without a clear mirror of what actually works'
            : 'no início, o mais desgastante é tentar ajustar a estratégia de cabeça sem ter um espelho claro do que realmente está a funcionar';
    } else if (goal === 'side_income') {
        onboardingPainHook = isEn
            ? 'when trading alongside other commitments, every mistimed entry costs twice as much in focus and consistency'
            : 'quando se opera conciliando o mercado com outras rotinas, cada entrada fora de hora custa o dobro em foco e resultado';
    } else if (goal === 'full_time' || experience === 'pro' || experience === 'advanced') {
        onboardingPainHook = isEn
            ? 'once you already have a method, the gap between plateauing and scaling usually hides in two or three subtle execution and exit habits'
            : 'quando já existe método, a diferença entre estagnar e escalar costuma estar em dois ou três detalhes subtis de execução e gestão de saída';
    } else {
        onboardingPainHook = isEn
            ? 'most traders learn the hard way that repeating sound decisions under pressure is much harder than finding a good setup on the chart'
            : 'a maioria dos traders sente na pele que repetir boas decisões sob pressão é muito mais difícil do que encontrar um bom setup no gráfico';
    }

    let onboardingSolutionHint: string;
    if (preferredBroker === 'mt5') {
        onboardingSolutionHint = isEn
            ? 'having your executions organized automatically from MT5 removes manual spreadsheet fatigue and makes session patterns obvious'
            : 'ter as execuções organizadas automaticamente a partir do MT5 elimina planilhas manuais e deixa visível onde cada sessão realmente entrega resultado';
    } else if (preferredBroker === 'deriv') {
        onboardingSolutionHint = isEn
            ? 'pairing your Deriv executions with structured session metrics highlights which volatility windows actually suit your style'
            : 'cruzar as suas operações na Deriv com métricas claras por sessão ajuda a enxergar quais janelas de volatilidade realmente combinam consigo';
    } else if (preferredBroker === 'prop_firm' || goal === 'management') {
        onboardingSolutionHint = isEn
            ? 'tracking planned risk and drawdown ceilings alongside your journal keeps evaluation rules calm and predictable'
            : 'acompanhar o risco planeado e o teto de drawdown junto ao diário torna cada avaliação mais calma e previsível';
    } else if (goal === 'learning' || experience === 'beginner') {
        onboardingSolutionHint = isEn
            ? 'testing setups in Backtesting and letting Torex AI point out simple recurring habits builds confidence without rushing live risk'
            : 'validar ideias no Backtesting e usar a Torex AI para rever hábitos simples ajuda a ganhar confiança sem apressar risco real';
    } else {
        onboardingSolutionHint = isEn
            ? 'reviewing a handful of clean weekly numbers alongside Torex AI gives immediate clarity on what to keep and what to drop'
            : 'rever alguns números objetivos por semana com apoio da Torex AI traz clareza imediata sobre o que manter e o que ajustar';
    }

    return {
        onboardingMarketLabel,
        onboardingPainHook,
        onboardingSolutionHint,
    };
}
