import {
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException,
    OnModuleInit,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import {
    CrmSystemTemplateEntity,
    CrmTemplateCategory,
    CrmTriggerUnit,
} from './crm-system-template.entity';
import { UserEntity } from '../users/user.entity';
import { AccountEntity } from '../account/account.entity';
import { TradeEntity } from '../mt5/trade.entity';
import { Subscription, SubscriptionStatus } from '../payment/subscription.entity';
import { EmailProducerService } from '../email/email-producer.service';
import {
    EmailLocale,
    interpolateTemplateVars,
    normalizeEmailLocale,
    renderEmailTemplate,
} from '../email/templates';
import { isUserSuppressedForChannel } from '../email/email-deliverability.util';
import { EmailAccentTone } from '../email/templates/types';
import { AlertsService } from '../alerts/alerts.service';
import { AlertSeverity, AlertType } from '../alerts/alert.entity';
import { NotificationsService } from './notifications.service';
import { NotificationType } from './notification.entity';
import { PushProducerService } from './push/push-producer.service';
import { PushSubscriptionEntity } from './push/push-subscription.entity';
import { PushDeliveryLogEntity } from './push/push-delivery-log.entity';
import { RedisSecurityService } from '../common/security/redis-security.service';

export interface DefaultCrmTemplateSeed {
    key: string;
    name: string;
    description: string;
    category: CrmTemplateCategory;
    triggerUnit: CrmTriggerUnit;
    triggerValue: number;
    cooldownHours: number;
    enabled: boolean;
    sendEmail: boolean;
    sendPush: boolean;
    sendInApp: boolean;
    tone: EmailAccentTone;
    subject: string;
    eyebrow: string;
    headline: string;
    body: string;
    pushTitle: string;
    pushBody: string;
    ctaLabel: string;
    ctaUrl: string;
}

export function formatDayCountLabel(days: number, locale: EmailLocale = 'pt'): string {
    const safe = Math.max(0, Math.floor(Number(days) || 0));
    if (locale === 'en') {
        return safe === 1 ? '1 day' : `${safe} days`;
    }
    return safe === 1 ? '1 dia' : `${safe} dias`;
}

export const CRM_TEMPLATE_VARIABLES: Array<{ token: string; description: string; sample: string }> = [
    { token: '{{userName}}', description: 'Nome do trader', sample: 'Carlos Silva' },
    { token: '{{daysInactive}}', description: 'Dias sem login ou atividade', sample: '7' },
    { token: '{{daysInactiveLabel}}', description: 'Dias sem login com singular/plural', sample: '7 dias' },
    { token: '{{accountAgeDays}}', description: 'Dias exatos desde a criação da conta', sample: '2' },
    { token: '{{accountAgeLabel}}', description: 'Tempo desde a criação da conta', sample: '2 dias' },
    { token: '{{daysExpired}}', description: 'Dias desde a expiração do plano', sample: '3' },
    { token: '{{daysExpiredLabel}}', description: 'Tempo após expiração do plano', sample: '3 dias' },
    { token: '{{expiredPlan}}', description: 'Nome do último plano expirado', sample: 'Pro' },
    { token: '{{discountPercent}}', description: 'Desconto personalizado de retorno', sample: '20%' },
    { token: '{{accountName}}', description: 'Nome ou ID da conta conectada', sample: 'Conta Principal MT5' },
    { token: '{{broker}}', description: 'Corretora associada', sample: 'Deriv / Exness' },
    { token: '{{streakCount}}', description: 'Quantidade de operações em sequência', sample: '3' },
    { token: '{{tradesCount}}', description: 'Número de operações no período', sample: '4' },
    { token: '{{symbol}}', description: 'Ativo principal operado', sample: 'XAUUSD' },
];

export const DEFAULT_CRM_SYSTEM_TEMPLATES: DefaultCrmTemplateSeed[] = [
    {
        key: 'INACTIVE_NO_LOGIN_D1',
        name: 'Boas-vindas e Primeiro Acesso (Dia 1)',
        description:
            'Enviado a contas recém-criadas que ainda não iniciaram sessão ou não registaram operações.',
        category: 'RETENTION_7D',
        triggerUnit: 'days',
        triggerValue: 1,
        cooldownHours: 168,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'blue',
        subject: '{{userName}}, sua conta está pronta — dê o primeiro passo hoje',
        eyebrow: '',
        headline: 'Comece o seu diário em menos de 2 minutos',
        body: 'Você criou sua conta no Torex Journal há {{accountAgeLabel}}, mas ainda não registou a sua primeira operação.\nConectar o seu MetaTrader 5, Deriv ou importar um histórico leva menos de dois minutos e já revela onde você ganha ou perde mais dinheiro.',
        pushTitle: 'Seu diário Torex está pronto',
        pushBody: 'Olá {{userName}}, conecte sua conta ou importe o primeiro trade em 2 min.',
        ctaLabel: 'Conectar minha conta',
        ctaUrl: '/dashboard',
    },
    {
        key: 'INACTIVE_NO_LOGIN_D3',
        name: 'Reativação Leve — Sem Atividade (Dia 3)',
        description:
            'Chamada automática para utilizadores sem login ou atividade registada há 3 dias.',
        category: 'RETENTION_7D',
        triggerUnit: 'days',
        triggerValue: 3,
        cooldownHours: 168,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'blue',
        subject: '{{userName}}, faz {{daysInactiveLabel}} desde a sua última visita',
        eyebrow: '',
        headline: 'Não deixe os seus últimos trades fora do diário',
        body: 'Faz {{daysInactiveLabel}} que você não passa pelo seu painel.\nOs traders mais consistentes revisam cada sessão logo após fechar o gráfico — basta abrir o diário e anotar o essencial.',
        pushTitle: 'Atualize seu diário operacional',
        pushBody: 'Faz {{daysInactiveLabel}} sem acesso. Leva só 2 minutos para ficar em dia.',
        ctaLabel: 'Abrir meu diário',
        ctaUrl: '/journal',
    },
    {
        key: 'INACTIVE_NO_LOGIN_D5',
        name: 'Resumo da Semana — Sem Atividade (Dia 5)',
        description:
            'Disparado no 5.º dia consecutivo sem acesso para incentivar a revisão das métricas.',
        category: 'RETENTION_7D',
        triggerUnit: 'days',
        triggerValue: 5,
        cooldownHours: 168,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'amber',
        subject: 'Seus números da semana estão esperando por você, {{userName}}',
        eyebrow: '',
        headline: 'Vale conferir como está o seu drawdown e acerto',
        body: 'Já se passaram {{daysInactiveLabel}} sem acesso à plataforma.\nMesmo numa semana mais calma, rever as suas métricas de risco ajuda a começar o próximo pregão com cabeça limpa.',
        pushTitle: 'Momento de rever seu diário',
        pushBody: 'Faz {{daysInactiveLabel}} sem registos. Confira seu painel e atualize suas últimas entradas.',
        ctaLabel: 'Ver minhas métricas',
        ctaUrl: '/dashboard',
    },
    {
        key: 'INACTIVE_NO_LOGIN_D7',
        name: 'Retorno ao Diário — 7 Dias Sem Acesso',
        description:
            'Reengajamento amigável após 7 dias completos sem login nem atividade na plataforma.',
        category: 'RETENTION_7D',
        triggerUnit: 'days',
        triggerValue: 7,
        cooldownHours: 336,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'amber',
        subject: '{{userName}}, tudo pronto para você voltar ({{daysInactiveLabel}} sem entrar)',
        eyebrow: '',
        headline: 'Retome o seu diário de onde você parou',
        body: 'Olá {{userName}}, faz {{daysInactiveLabel}} que não vemos você por aqui.\nTodos os seus registos continuam salvos. Entre em 1 clique, sincronize o seu MT5/Deriv ou importe suas últimas operações para receber leituras novas da Torex AI.',
        pushTitle: 'Sentimos sua falta no Torex',
        pushBody: 'Faz {{daysInactiveLabel}} sem entrar. Retome seus relatórios com 1 toque.',
        ctaLabel: 'Voltar para o painel',
        ctaUrl: '/dashboard',
    },
    {
        key: 'REGISTERED_NO_ACCOUNT_48H',
        name: 'Primeiros Passos — Conta sem Corretora Conectada (48h)',
        description:
            'Enviado a utilizadores registados há 48h+ que ainda não ligaram nenhuma conta ou corretora.',
        category: 'ONBOARDING',
        triggerUnit: 'days',
        triggerValue: 2,
        cooldownHours: 168,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'emerald',
        subject: 'Falta só conectar sua corretora ao Torex Journal',
        eyebrow: '',
        headline: 'Ligue sua conta para começar a ver resultados reais',
        body: 'Sua conta no Torex Journal foi criada há {{accountAgeLabel}}, mas ainda não tem nenhuma corretora ou histórico vinculado.\nVocê pode conectar MetaTrader 5, Deriv, cTrader ou subir um ficheiro CSV/Excel em poucos segundos.',
        pushTitle: 'Conecte sua corretora em segundos',
        pushBody: 'Vincule MT5, Deriv ou suba um relatório para liberar suas métricas.',
        ctaLabel: 'Conectar conta agora',
        ctaUrl: '/add-trades',
    },
    {
        key: 'FREE_TRIAL_INVITE_ELIGIBLE',
        name: 'Convite Aberto — Acesso Gratuito a Qualquer Plano',
        description:
            'Enviado a utilizadores sem plano ativo e que nunca ativaram o período gratuito, convidando para escolher qualquer plano.',
        category: 'TRIAL_INVITE',
        triggerUnit: 'days',
        triggerValue: 1,
        cooldownHours: 720,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'emerald',
        subject: '{{userName}}, você já pode testar qualquer plano do Torex gratuitamente',
        eyebrow: '',
        headline: 'Escolha qualquer plano para testar gratuitamente hoje',
        body: 'Notamos que você criou sua conta no Torex Journal há {{accountAgeLabel}}, mas ainda não experimentou nenhum plano nem usou seu acesso gratuito.\nVocê pode escolher entre os planos Básico, Pro ou Premium com custo zero hoje, em 1 clique, para sincronizar seus trades, conversar com a Torex AI e fazer backtesting visual.',
        pushTitle: 'Convite: teste qualquer plano grátis',
        pushBody: 'Escolha Básico, Pro ou Premium em 1 clique e comece hoje sem pagar nada.',
        ctaLabel: 'Escolher meu plano gratuito',
        ctaUrl: '/dashboard?plans=1',
    },
    {
        key: 'EXPIRED_WINBACK_D1',
        name: 'Plano Expirado — Dia 1 (Curiosidade de Performance)',
        description:
            'Enviado 1 dia após o plano expirar, despertando curiosidade sobre os melhores padrões das operações.',
        category: 'WINBACK_EXPIRED',
        triggerUnit: 'days',
        triggerValue: 1,
        cooldownHours: 2160,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'amber',
        subject: '{{userName}}, um detalhe curioso nas suas operações em {{symbol}}',
        eyebrow: '',
        headline: 'Sabe qual horário realmente sustenta o seu resultado?',
        body: 'O seu plano {{expiredPlan}} encerrou ontem, mas todo o seu histórico de trades e anotações continua guardado.\nCuriosidade rápida: em quase 70% das contas analisadas, apenas uma janela de 2 horas concentra a maior parte do lucro líquido — e outra pequena janela costuma devolver o ganho. Volte hoje para conferir onde esse ponto está nos seus números.',
        pushTitle: 'Um detalhe nos seus números em {{symbol}}',
        pushBody: 'Seu plano {{expiredPlan}} encerrou ontem. Reative para continuar acompanhando suas métricas.',
        ctaLabel: 'Ver planos e voltar',
        ctaUrl: '/dashboard?plans=1',
    },
    {
        key: 'EXPIRED_WINBACK_D2',
        name: 'Plano Expirado — Dia 2 (Curiosidade Comportamental)',
        description:
            'Enviado 2 dias após a expiração com uma curiosidade real sobre disciplina após ganhos e perdas.',
        category: 'WINBACK_EXPIRED',
        triggerUnit: 'days',
        triggerValue: 2,
        cooldownHours: 2160,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'blue',
        subject: 'O padrão silencioso que pesa depois de um dia positivo, {{userName}}',
        eyebrow: '',
        headline: 'Por que tantos traders devolvem parte do lucro no pregão seguinte?',
        body: 'Faz {{daysExpiredLabel}} que o seu plano {{expiredPlan}} ficou pausado.\nVocê sabia que o excesso de confiança logo após uma boa sequência faz o trader abrir entradas fora do plano com 2x mais frequência? Manter o seu diário ativo trava esse impulso antes que custe capital.',
        pushTitle: 'Não perca o ritmo do seu diário',
        pushBody: 'Faz {{daysExpiredLabel}} que o plano {{expiredPlan}} encerrou. Retome sua análise hoje.',
        ctaLabel: 'Reativar minha conta',
        ctaUrl: '/dashboard?plans=1',
    },
    {
        key: 'EXPIRED_WINBACK_D3',
        name: 'Plano Expirado — Dia 3 (Curiosidade + 15% de Desconto)',
        description:
            'Terceiro dia após expiração: último contacto antes da pausa de 5 dias, com oferta personalizada de retorno.',
        category: 'WINBACK_EXPIRED',
        triggerUnit: 'days',
        triggerValue: 3,
        cooldownHours: 2160,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'emerald',
        subject: '{{userName}}, separamos {{discountPercent}} de desconto para você continuar',
        eyebrow: '',
        headline: 'Volte ao {{expiredPlan}} com {{discountPercent}} de economia',
        body: 'Já faz {{daysExpiredLabel}} desde que o seu plano {{expiredPlan}} encerrou, e sabemos que acompanhar {{symbol}} sem métricas claras deixa decisões importantes no escuro.\nPara facilitar o seu retorno hoje, deixamos disponível um desconto personalizado de {{discountPercent}} nos planos com ciclo estendido. Os seus registos e a Torex AI continuam prontos esperando por você.',
        pushTitle: '{{discountPercent}} de desconto esperando por você',
        pushBody: 'Reative seu plano {{expiredPlan}} hoje e recupere o controle dos seus trades.',
        ctaLabel: 'Ativar com desconto',
        ctaUrl: '/dashboard?plans=1',
    },
    {
        key: 'EXPIRED_WINBACK_D8',
        name: 'Plano Expirado — Dia 8 (Após Pausa de 5 Dias · 20% Desconto)',
        description:
            'Enviado após a pausa de 5 dias (Dia 8 pós-expiração), combinando curiosidade estatística e 20% de desconto.',
        category: 'WINBACK_EXPIRED',
        triggerUnit: 'days',
        triggerValue: 8,
        cooldownHours: 2160,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'emerald',
        subject: '{{userName}}, ainda falta uma peça nas suas revisões de {{symbol}}',
        eyebrow: '',
        headline: 'Retome seu diário com {{discountPercent}} de vantagem especial',
        body: 'Deixamos passar alguns dias tranquilos desde que o seu plano {{expiredPlan}} venceu há {{daysExpiredLabel}}.\nCuriosidade real de mercado: traders que registam o motivo emocional de cada trade reduzem entradas impulsivas em quase metade após 3 semanas. Liberamos {{discountPercent}} de desconto nos ciclos maiores para você voltar com força total.',
        pushTitle: 'Volte hoje com {{discountPercent}} off',
        pushBody: 'Seu histórico de {{symbol}} segue salvo. Retome o {{expiredPlan}} com desconto.',
        ctaLabel: 'Ver minha oferta',
        ctaUrl: '/dashboard?plans=1',
    },
    {
        key: 'EXPIRED_WINBACK_D14',
        name: 'Plano Expirado — Dia 14 (Duas Semanas · Curiosidade + 25% Desconto)',
        description:
            'Reengajamento aos 14 dias pós-expiração com reflexão de duas semanas e 25% de desconto nos planos anuais.',
        category: 'WINBACK_EXPIRED',
        triggerUnit: 'days',
        triggerValue: 14,
        cooldownHours: 2160,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'amber',
        subject: 'Duas semanas depois, {{userName}} — ainda lembra qual foi seu melhor setup?',
        eyebrow: '',
        headline: 'Seu histórico completo e {{discountPercent}} de desconto aguardam você',
        body: 'Completaram-se {{daysExpiredLabel}} sem o seu painel ativo.\nQuantas operações boas ou ruins passaram nas últimas duas semanas sem ficar documentadas no lugar certo? Ao voltar hoje para o {{expiredPlan}}, você aproveita até {{discountPercent}} de desconto e retoma seus relatórios, backtesting e insights da Torex AI no mesmo ponto.',
        pushTitle: '2 semanas sem seu diário ativo',
        pushBody: 'Volte hoje com {{discountPercent}} de economia e continue sua evolução.',
        ctaLabel: 'Retomar agora',
        ctaUrl: '/dashboard?plans=1',
    },
    {
        key: 'EXPIRED_WINBACK_D21',
        name: 'Plano Expirado — Dia 21 (Curiosidade de Expectancy)',
        description:
            'Acompanhamento leve após 3 semanas com foco em consistência de longo prazo e desconto mantido.',
        category: 'WINBACK_EXPIRED',
        triggerUnit: 'days',
        triggerValue: 21,
        cooldownHours: 2160,
        enabled: true,
        sendEmail: true,
        sendPush: false,
        sendInApp: true,
        tone: 'blue',
        subject: '{{userName}}, o que muda quando você mede seu risco por 21 dias seguidos',
        eyebrow: '',
        headline: 'Tudo o que você já construiu continua salvo por aqui',
        body: 'Passaram-se {{daysExpiredLabel}} desde o fim do seu plano {{expiredPlan}}.\nCuriosidade: a maioria dos traders sabe de cor o valor que ganhou num bom dia, mas subestima em 30% o impacto de pequenas perdas fora do plano ao fim de 21 dias. Quando quiser enxergar seus números com clareza de novo, seu acesso está a um clique.',
        pushTitle: 'Seu histórico segue intacto no Torex',
        pushBody: 'Quando quiser voltar a medir sua consistência, estamos prontos.',
        ctaLabel: 'Escolher um plano',
        ctaUrl: '/dashboard?plans=1',
    },
    {
        key: 'EXPIRED_WINBACK_D30',
        name: 'Plano Expirado — Dia 30 (Retorno Mensal · 30% de Desconto)',
        description:
            'Enviado 30 dias após a expiração do plano com convite mensal e melhor desconto anual.',
        category: 'WINBACK_EXPIRED',
        triggerUnit: 'days',
        triggerValue: 30,
        cooldownHours: 2160,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'emerald',
        subject: 'Um novo mês começa hoje, {{userName}} ({{discountPercent}} de desconto)',
        eyebrow: '',
        headline: 'Comece o próximo ciclo com o diário em dia',
        body: 'Faz {{daysExpiredLabel}} que o seu plano {{expiredPlan}} encerrou.\nSe está pronto para encarar os próximos 30 dias com disciplina de verdade, liberamos a nossa maior condição de retorno: até {{discountPercent}} de economia nos ciclos estendidos para retomar tudo com a Torex AI, sincronização automática e replay de mercado.',
        pushTitle: 'Comece um novo mês no Torex',
        pushBody: 'Até {{discountPercent}} de desconto esperando para você retomar hoje.',
        ctaLabel: 'Voltar com {{discountPercent}} off',
        ctaUrl: '/dashboard?plans=1',
    },
    {
        key: 'SYNC_STALE_72H',
        name: 'Sincronização Parada — Conta Sem Trades Recentes (72h)',
        description:
            'Aviso proativo quando a conta ligada não recebe novas operações há 3+ dias.',
        category: 'SYNC',
        triggerUnit: 'days',
        triggerValue: 3,
        cooldownHours: 120,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'amber',
        subject: 'Sincronização pausada na conta {{accountName}}',
        eyebrow: 'Sincronização em pausa',
        headline: 'Sua conta {{accountName}} não envia trades há {{daysInactiveLabel}}',
        body: 'Notamos que não entram novas operações na conta {{accountName}} ({{broker}}) há {{daysInactiveLabel}}.\nSe operou recentemente, vale conferir a ligação automática ou importar as últimas execuções para manter os gráficos certinhos.',
        pushTitle: 'Sincronização parada em {{accountName}}',
        pushBody: 'Confira a ligação com a corretora {{broker}} ou importe novos trades.',
        ctaLabel: 'Verificar sincronização',
        ctaUrl: '/add-trades',
    },
    {
        key: 'SYNC_DISCONNECTED',
        name: 'Desconexão MT5 / Falha de Sincronização',
        description:
            'Gatilho imediato em tempo real quando uma conta MT5 perde ligação.',
        category: 'SYNC',
        triggerUnit: 'event',
        triggerValue: 1,
        cooldownHours: 12,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'crimson',
        subject: 'Sua conta {{accountName}} desconectou do Torex Journal',
        eyebrow: 'Atenção na conexão',
        headline: 'A ligação com {{accountName}} precisa de atenção',
        body: 'A sincronização da conta {{accountName}} ({{broker}}) foi interrompida.\nReconecte em poucos segundos no painel para não ficar com lacunas no seu histórico.',
        pushTitle: 'Conta {{accountName}} desconectada',
        pushBody: 'Toque para reconectar sua conta da corretora {{broker}}.',
        ctaLabel: 'Reconectar conta',
        ctaUrl: '/add-trades/mt5',
    },
    {
        key: 'BEHAVIOR_LOSS_STREAK',
        name: 'Proteção de Risco — Sequência Negativa / Tilt',
        description:
            'Disparado automaticamente nas operações ao detetar sequência de perdas ou risco excessivo.',
        category: 'BEHAVIORAL',
        triggerUnit: 'trades',
        triggerValue: 3,
        cooldownHours: 24,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'crimson',
        subject: 'Alerta de disciplina em {{symbol}} — respire antes de entrar',
        eyebrow: 'Proteção de risco',
        headline: 'Hora de fazer uma pausa curta antes do próximo clique',
        body: 'Identificamos {{streakCount}} operações seguidas de perda ou aumento brusco de lote recentemente em {{symbol}}.\nProteger o capital hoje é o que garante você no jogo amanhã: reduza o lote, afaste-se da tela por alguns minutos e revise seu diário.',
        pushTitle: 'Proteja seu capital agora',
        pushBody: 'Sequência adversa em {{symbol}}. Faça uma pausa curta antes da próxima entrada.',
        ctaLabel: 'Rever operações',
        ctaUrl: '/trades',
    },
    {
        key: 'BEHAVIOR_WIN_DISCIPLINE',
        name: 'Controle de Euforia — Sequência Positiva',
        description:
            'Alerta preventivo após sequência positiva intensa para proteger ganhos acumulados.',
        category: 'BEHAVIORAL',
        triggerUnit: 'trades',
        triggerValue: 4,
        cooldownHours: 24,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'emerald',
        subject: 'Boa sequência ({{streakCount}} vitórias) — hora de proteger o lucro',
        eyebrow: '',
        headline: 'Parabéns pelo ritmo — mantenha a mesma mão',
        body: 'Você emplacou {{streakCount}} operações positivas seguidas. É justamente depois de uma boa sequência que a euforia costuma tentar dobrar o lote.\nMantenha o risco padrão do seu plano e garanta que o lucro fique no bolso.',
        pushTitle: 'Boa sequência — proteja o lucro',
        pushBody: 'Após {{streakCount}} ganhos seguidos, mantenha o risco fixo do seu plano.',
        ctaLabel: 'Registar no diário',
        ctaUrl: '/journal',
    },
    {
        key: 'BEHAVIOR_JOURNAL_GAP',
        name: 'Lembrete Diário — Operações Encerradas sem Diário Técnico',
        description:
            'Enviado quando o trader encerra operações sem completar a anotação técnica/psicológica.',
        category: 'BEHAVIORAL',
        triggerUnit: 'days',
        triggerValue: 1,
        cooldownHours: 24,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'blue',
        subject: 'Você tem {{tradesCount}} operações aguardando nota no diário',
        eyebrow: '',
        headline: 'Feche o dia anotando seus {{tradesCount}} trades em 2 minutos',
        body: 'Ontem entraram {{tradesCount}} operações encerradas na conta {{accountName}} que ainda estão sem comentário no diário.\nEscrever uma frase rápida sobre o motivo da entrada e como você se sentiu é o hábito mais simples para melhorar sua consistência.',
        pushTitle: 'Diário de ontem pendente',
        pushBody: 'Faltam notas em {{tradesCount}} operações. Leva 2 minutos para completar.',
        ctaLabel: 'Preencher diário',
        ctaUrl: '/journal',
    },
];

export const DEFAULT_CRM_SYSTEM_TEMPLATES_EN: Record<
    string,
    {
        subject: string;
        eyebrow: string;
        headline: string;
        body: string;
        pushTitle: string;
        pushBody: string;
        ctaLabel: string;
    }
> = {
    INACTIVE_NO_LOGIN_D1: {
        subject: '{{userName}}, your workspace is ready — log your first trade today',
        eyebrow: '',
        headline: 'Start your trading journal in under 2 minutes',
        body: 'You created your Torex Journal account {{accountAgeLabel}} ago, and your first trade is still waiting.\nConnecting MT5, Deriv, or uploading a trade history file takes less than two minutes and immediately uncovers where your edge comes from.',
        pushTitle: 'Your Torex journal is ready',
        pushBody: 'Hi {{userName}}, connect your broker or import your first trade in 2 min.',
        ctaLabel: 'Connect my account',
    },
    INACTIVE_NO_LOGIN_D3: {
        subject: '{{userName}}, it has been {{daysInactiveLabel}} since your last visit',
        eyebrow: '',
        headline: "Don't leave your recent trades outside your journal",
        body: 'It has been {{daysInactiveLabel}} since you checked your dashboard.\nConsistent traders review each session right after closing the chart — open your journal and capture the essentials.',
        pushTitle: 'Update your trading journal',
        pushBody: '{{daysInactiveLabel}} without activity. Takes just 2 minutes to catch up.',
        ctaLabel: 'Open my journal',
    },
    INACTIVE_NO_LOGIN_D5: {
        subject: 'Your weekly performance stats are waiting, {{userName}}',
        eyebrow: '',
        headline: 'Check in on your drawdown and win-rate trajectory',
        body: 'It has been {{daysInactiveLabel}} since your last session on Torex Journal.\nEven during a slower week, reviewing your risk metrics keeps your next trading session disciplined and focused.',
        pushTitle: 'Time to check your trading stats',
        pushBody: '{{daysInactiveLabel}} since your last check-in. Keep your latest trades up to date.',
        ctaLabel: 'View my metrics',
    },
    INACTIVE_NO_LOGIN_D7: {
        subject: '{{userName}}, pick up right where you left off ({{daysInactiveLabel}} away)',
        eyebrow: '',
        headline: 'Your journal history is safe and ready',
        body: 'Hi {{userName}}, we noticed it has been {{daysInactiveLabel}} since your last visit.\nAll of your trades and notes are safely preserved. Sign back in, sync your MT5/Deriv account, or import recent executions for fresh Torex AI insights.',
        pushTitle: 'We miss seeing you on Torex',
        pushBody: '{{daysInactiveLabel}} away. Jump back into your reports and AI insights.',
        ctaLabel: 'Back to dashboard',
    },
    REGISTERED_NO_ACCOUNT_48H: {
        subject: 'One step left: connect your broker to Torex Journal',
        eyebrow: '',
        headline: 'Link your account to unlock live performance analytics',
        body: 'Your Torex Journal account was created {{accountAgeLabel}} ago, with no broker or trade history connected yet.\nYou can sync MetaTrader 5, Deriv, cTrader, or upload a CSV/Excel statement in seconds.',
        pushTitle: 'Connect your broker in seconds',
        pushBody: 'Link MT5, Deriv, or upload a report to unlock your metrics.',
        ctaLabel: 'Connect account now',
    },
    FREE_TRIAL_INVITE_ELIGIBLE: {
        subject: '{{userName}}, try any Torex Journal plan for free today',
        eyebrow: '',
        headline: 'Choose any plan to start your free trial today',
        body: 'You registered on Torex Journal {{accountAgeLabel}} ago, and you still haven’t tried a plan or claimed your free trial.\nChoose Basic, Pro, or Premium in one click with $0.00 charged today and start reviewing your real edge immediately.',
        pushTitle: 'Personal invite: try any plan free',
        pushBody: 'Pick Basic, Pro, or Premium in 1 tap with zero cost today.',
        ctaLabel: 'Choose my free plan',
    },
    EXPIRED_WINBACK_D1: {
        subject: '{{userName}}, one detail in your {{symbol}} trades worth checking',
        eyebrow: '',
        headline: 'Do you know which 2-hour window drives your real P&L?',
        body: 'Your {{expiredPlan}} plan ended yesterday, while all of your trade history and notes remain safely stored.\nQuick insight: in nearly 70% of audited accounts, a single 2-hour session drives most of the net profit — while another short window quietly gives it back. Come back to see yours.',
        pushTitle: 'A detail in your {{symbol}} metrics',
        pushBody: 'Your {{expiredPlan}} plan ended yesterday. Reactivate anytime to pick up where you left off.',
        ctaLabel: 'See plans and return',
    },
    EXPIRED_WINBACK_D2: {
        subject: 'The quiet habit that hurts traders right after green days, {{userName}}',
        eyebrow: '',
        headline: 'Why do so many traders give profits back the very next session?',
        body: 'It has been {{daysExpiredLabel}} since your {{expiredPlan}} plan paused.\nResearch insight: overconfidence right after a winning streak makes traders open off-plan entries twice as often. Keeping your journal active spots that drift before it costs capital.',
        pushTitle: 'Keep your trading rhythm sharp',
        pushBody: 'It has been {{daysExpiredLabel}} since {{expiredPlan}} ended. Jump back in today.',
        ctaLabel: 'Reactivate my account',
    },
    EXPIRED_WINBACK_D3: {
        subject: '{{userName}}, here is {{discountPercent}} off to welcome you back',
        eyebrow: '',
        headline: 'Return to {{expiredPlan}} with {{discountPercent}} savings',
        body: 'It has been {{daysExpiredLabel}} since your {{expiredPlan}} plan ended, and trading {{symbol}} without structured metrics leaves key decisions in the dark.\nWe unlocked a personalized {{discountPercent}} discount on longer billing cycles so you can return today with full access to your records and Torex AI.',
        pushTitle: '{{discountPercent}} off waiting for you',
        pushBody: 'Reactivate {{expiredPlan}} today and keep your edge measurable.',
        ctaLabel: 'Claim discount',
    },
    EXPIRED_WINBACK_D8: {
        subject: '{{userName}}, a missing piece in your {{symbol}} reviews',
        eyebrow: '',
        headline: 'Restart your journal with {{discountPercent}} off',
        body: 'We gave you a quiet break since your {{expiredPlan}} plan expired {{daysExpiredLabel}} ago.\nInteresting stat: traders who tag the emotional reason behind entries cut impulsive trades nearly in half after 3 weeks. We prepared {{discountPercent}} off extended plans whenever you are ready.',
        pushTitle: 'Return today with {{discountPercent}} off',
        pushBody: 'Your {{symbol}} history is safe. Resume {{expiredPlan}} with savings.',
        ctaLabel: 'View my offer',
    },
    EXPIRED_WINBACK_D14: {
        subject: 'Two weeks later, {{userName}} — which setup worked best lately?',
        eyebrow: '',
        headline: 'Your complete history and {{discountPercent}} savings await',
        body: 'It has been {{daysExpiredLabel}} since your workspace paused.\nThink of how many winning and losing trades happened in the last two weeks without structured review. Return to {{expiredPlan}} today with up to {{discountPercent}} off and pick up with Torex AI and visual replay right away.',
        pushTitle: 'Two weeks without your journal',
        pushBody: 'Come back today with {{discountPercent}} off and keep evolving.',
        ctaLabel: 'Resume now',
    },
    EXPIRED_WINBACK_D21: {
        subject: '{{userName}}, what changes when you track risk for 21 straight days',
        eyebrow: '',
        headline: 'Everything you built is still right here',
        body: 'It has been {{daysExpiredLabel}} since your {{expiredPlan}} plan ended.\nFun fact: most traders remember their biggest green day by heart, yet underestimate the drag of small off-plan losses over 21 days by 30%. Whenever you want crystal-clear stats again, your account is one click away.',
        pushTitle: 'Your trading history is safe',
        pushBody: 'Whenever you are ready to measure your edge again, we are here.',
        ctaLabel: 'Choose a plan',
    },
    EXPIRED_WINBACK_D30: {
        subject: 'Fresh month ahead, {{userName}} ({{discountPercent}} off inside)',
        eyebrow: '',
        headline: 'Start your next 30 days with full clarity',
        body: 'It has been {{daysExpiredLabel}} since your {{expiredPlan}} plan expired.\nIf you are ready to make the next 30 days your most disciplined month yet, we unlocked up to {{discountPercent}} off annual plans so you can come back with Torex AI, auto-sync, and full market replay.',
        pushTitle: 'Start a fresh month on Torex',
        pushBody: 'Up to {{discountPercent}} off waiting so you can come back today.',
        ctaLabel: 'Return with {{discountPercent}} off',
    },
    SYNC_STALE_72H: {
        subject: 'Trade sync paused on account {{accountName}}',
        eyebrow: 'Sync paused',
        headline: 'Your account {{accountName}} has not sent trades for {{daysInactiveLabel}}',
        body: "We haven't received new trades on {{accountName}} ({{broker}}) for {{daysInactiveLabel}}.\nIf you traded recently, check your auto-sync connection or import your latest executions to keep your stats accurate.",
        pushTitle: 'Sync paused on {{accountName}}',
        pushBody: 'Verify your {{broker}} connection or import new trades.',
        ctaLabel: 'Check sync status',
    },
    SYNC_DISCONNECTED: {
        subject: 'Your account {{accountName}} disconnected from Torex Journal',
        eyebrow: 'Connection alert',
        headline: 'Your connection to {{accountName}} needs attention',
        body: 'Automatic syncing for {{accountName}} ({{broker}}) was interrupted.\nReconnect in a few seconds inside your dashboard to avoid missing trades in your history.',
        pushTitle: 'Account {{accountName}} disconnected',
        pushBody: 'Tap to reconnect your {{broker}} trading account.',
        ctaLabel: 'Reconnect account',
    },
    BEHAVIOR_LOSS_STREAK: {
        subject: 'Discipline alert on {{symbol}} — pause before the next entry',
        eyebrow: 'Risk protection',
        headline: 'Take a short reset before your next click',
        body: 'We detected {{streakCount}} consecutive losses or a sudden position-size spike on {{symbol}}.\nProtecting your capital today keeps you in the game tomorrow: size down, step away for a few minutes, and review your journal.',
        pushTitle: 'Protect your capital now',
        pushBody: 'Loss streak detected on {{symbol}}. Take a brief pause before re-entering.',
        ctaLabel: 'Review trades',
    },
    BEHAVIOR_WIN_DISCIPLINE: {
        subject: 'Strong streak ({{streakCount}} wins) — lock in your discipline',
        eyebrow: '',
        headline: 'Great momentum — keep your position size steady',
        body: 'You just logged {{streakCount}} winning trades in a row. After a strong streak, overconfidence often tempts traders to double risk.\nStick to your predefined sizing rules and keep those profits safe.',
        pushTitle: 'Winning streak — protect profits',
        pushBody: 'After {{streakCount}} straight wins, stay anchored to your plan size.',
        ctaLabel: 'Log in journal',
    },
    BEHAVIOR_JOURNAL_GAP: {
        subject: 'You have {{tradesCount}} trades waiting for journal notes',
        eyebrow: '',
        headline: 'Wrap up your day by reviewing {{tradesCount}} trades in 2 minutes',
        body: 'Yesterday {{tradesCount}} closed trades arrived on {{accountName}} without journal annotations.\nWriting a quick note on setup quality and execution mindset is the simplest habit to build lasting consistency.',
        pushTitle: "Yesterday's journal is pending",
        pushBody: '{{tradesCount}} trades need notes. Takes 2 minutes to complete.',
        ctaLabel: 'Complete journal',
    },
};

@Injectable()
export class LifecycleAutomationService implements OnModuleInit {
    private readonly logger = new Logger(LifecycleAutomationService.name);

    constructor(
        @InjectRepository(CrmSystemTemplateEntity)
        private readonly templateRepo: Repository<CrmSystemTemplateEntity>,
        @InjectRepository(UserEntity)
        private readonly userRepo: Repository<UserEntity>,
        @InjectRepository(AccountEntity)
        private readonly accountRepo: Repository<AccountEntity>,
        @InjectRepository(TradeEntity)
        private readonly tradeRepo: Repository<TradeEntity>,
        private readonly emailProducer: EmailProducerService,
        private readonly alertsService: AlertsService,
        private readonly notificationsService: NotificationsService,
        private readonly redisSecurity: RedisSecurityService,
        @Optional() private readonly pushProducer?: PushProducerService,
        @Optional()
        @InjectRepository(PushSubscriptionEntity)
        private readonly pushSubRepo?: Repository<PushSubscriptionEntity>,
        @Optional()
        @InjectRepository(PushDeliveryLogEntity)
        private readonly pushLogRepo?: Repository<PushDeliveryLogEntity>,
        @Optional()
        @InjectRepository(Subscription)
        private readonly subscriptionRepo?: Repository<Subscription>,
    ) {}

    async onModuleInit(): Promise<void> {
        try {
            await this.templateRepo.manager.query(`
                CREATE TABLE IF NOT EXISTS "crm_system_templates" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "key" character varying(64) NOT NULL,
                    "name" character varying(140) NOT NULL,
                    "description" text,
                    "category" character varying(32) NOT NULL DEFAULT 'RETENTION_7D',
                    "trigger_unit" character varying(16) NOT NULL DEFAULT 'days',
                    "trigger_value" integer NOT NULL DEFAULT 1,
                    "cooldown_hours" integer NOT NULL DEFAULT 168,
                    "enabled" boolean NOT NULL DEFAULT true,
                    "send_email" boolean NOT NULL DEFAULT true,
                    "send_push" boolean NOT NULL DEFAULT true,
                    "send_in_app" boolean NOT NULL DEFAULT true,
                    "tone" character varying(16) NOT NULL DEFAULT 'blue',
                    "subject" character varying(220) NOT NULL,
                    "eyebrow" character varying(80) NOT NULL DEFAULT 'Torex Journal',
                    "headline" character varying(220) NOT NULL,
                    "body" text NOT NULL,
                    "push_title" character varying(120) NOT NULL,
                    "push_body" character varying(220) NOT NULL,
                    "cta_label" character varying(80) NOT NULL DEFAULT 'Abrir Torex Journal',
                    "cta_url" character varying(255) NOT NULL DEFAULT '/dashboard',
                    "sent_count" integer NOT NULL DEFAULT 0,
                    "last_triggered_at" timestamp,
                    "updated_by" character varying(160),
                    "created_at" timestamp NOT NULL DEFAULT now(),
                    "updated_at" timestamp NOT NULL DEFAULT now(),
                    CONSTRAINT "PK_crm_system_templates" PRIMARY KEY ("id"),
                    CONSTRAINT "UQ_crm_system_templates_key" UNIQUE ("key")
                )
            `);
            await this.ensureDefaultTemplatesSeeded();
        } catch (err: any) {
            this.logger.warn(`Could not initialize crm_system_templates table: ${err?.message || err}`);
        }
    }

    async ensureDefaultTemplatesSeeded(): Promise<void> {
        const existing = await this.templateRepo.find();
        const existingByKey = new Map(existing.map((row) => [row.key, row]));
        for (const seed of DEFAULT_CRM_SYSTEM_TEMPLATES) {
            const current = existingByKey.get(seed.key);
            if (!current) {
                const entity = this.templateRepo.create({
                    ...seed,
                    sentCount: 0,
                });
                await this.templateRepo.save(entity);
                continue;
            }
            const hasLegacyCopy =
                !current.updatedBy &&
                (/dia\(s\)/i.test(String(current.body || '')) ||
                    /campanha/i.test(String(current.name || '')) ||
                    /há \{\{daysInactive\}\}/i.test(String(current.body || '')) ||
                    /Guardrail/i.test(String(current.name || '')) ||
                    /utm_campaign=/i.test(String(current.ctaUrl || '')));
            if (hasLegacyCopy) {
                Object.assign(current, seed);
                await this.templateRepo.save(current);
            }
        }
    }

    private sampleVarsForKey(key: string): Record<string, string | number> {
        const seed = DEFAULT_CRM_SYSTEM_TEMPLATES.find((s) => s.key === key);
        const days = seed?.triggerValue || 7;
        return {
            userName: 'Carlos Silva',
            daysInactive: days,
            daysInactiveLabel: formatDayCountLabel(days, 'pt'),
            accountAgeDays: days,
            accountAgeLabel: formatDayCountLabel(days, 'pt'),
            daysExpired: days,
            daysExpiredLabel: formatDayCountLabel(days, 'pt'),
            expiredPlan: 'Pro',
            discountPercent: days >= 30 ? '30%' : days >= 14 ? '25%' : days >= 8 ? '20%' : '15%',
            accountName: 'Conta Principal MT5',
            broker: 'Exness / Deriv',
            streakCount: seed?.key === 'BEHAVIOR_WIN_DISCIPLINE' ? 4 : 3,
            tradesCount: 4,
            symbol: 'XAUUSD',
        };
    }

    async listTemplatesWithTelemetry() {
        await this.ensureDefaultTemplatesSeeded();
        const templates = await this.templateRepo.find({
            order: { category: 'ASC', triggerValue: 'ASC', key: 'ASC' },
        });

        let activePushDevices = 0;
        let activePushUsers = 0;
        let pushClickRate = 0;

        if (this.pushSubRepo) {
            const subs = await this.pushSubRepo.find({
                where: { isActive: true },
                select: ['userId'],
            });
            activePushDevices = subs.length;
            activePushUsers = new Set(subs.map((s) => s.userId)).size;
        }

        if (this.pushLogRepo) {
            const recentLogs = await this.pushLogRepo
                .find({
                    order: { sentAt: 'DESC' },
                    take: 400,
                    select: ['status'],
                })
                .catch(() => [] as PushDeliveryLogEntity[]);
            if (recentLogs.length > 0) {
                const clicked = recentLogs.filter((l) => l.status === 'CLICKED').length;
                pushClickRate = Math.round((clicked / recentLogs.length) * 100);
            }
        }

        const totalSent = templates.reduce((sum, t) => sum + Number(t.sentCount || 0), 0);
        const enabledTemplates = templates.filter((t) => t.enabled).length;

        return {
            templates,
            summary: {
                totalTemplates: templates.length,
                enabledTemplates,
                totalSent,
                activePushDevices,
                activePushUsers,
                pushClickRate,
                availableVariables: CRM_TEMPLATE_VARIABLES,
            },
        };
    }

    async updateTemplate(
        key: string,
        patch: Partial<CrmSystemTemplateEntity>,
        adminEmail?: string,
    ): Promise<CrmSystemTemplateEntity> {
        await this.ensureDefaultTemplatesSeeded();
        const tpl = await this.templateRepo.findOne({ where: { key } });
        if (!tpl) {
            throw new NotFoundException(`Template "${key}" nao encontrado.`);
        }

        if (typeof patch.enabled === 'boolean') tpl.enabled = patch.enabled;
        if (typeof patch.sendEmail === 'boolean') tpl.sendEmail = patch.sendEmail;
        if (typeof patch.sendPush === 'boolean') tpl.sendPush = patch.sendPush;
        if (typeof patch.sendInApp === 'boolean') tpl.sendInApp = patch.sendInApp;

        if (patch.triggerValue !== undefined) {
            const tv = Math.max(1, Math.min(365, Math.round(Number(patch.triggerValue) || 1)));
            tpl.triggerValue = tv;
        }
        if (patch.cooldownHours !== undefined) {
            const ch = Math.max(1, Math.min(8760, Math.round(Number(patch.cooldownHours) || 24)));
            tpl.cooldownHours = ch;
        }

        const allowedTones = ['blue', 'emerald', 'amber', 'crimson', 'slate'];
        if (typeof patch.tone === 'string' && allowedTones.includes(patch.tone.trim())) {
            tpl.tone = patch.tone.trim();
        }

        const assignStr = (
            field:
                | 'name'
                | 'subject'
                | 'eyebrow'
                | 'headline'
                | 'body'
                | 'pushTitle'
                | 'pushBody'
                | 'ctaLabel'
                | 'ctaUrl',
            maxLen: number,
        ) => {
            if (typeof patch[field] === 'string') {
                const cleaned = String(patch[field]).trim().slice(0, maxLen);
                if (!cleaned) {
                    throw new BadRequestException(`Campo "${field}" nao pode ficar vazio.`);
                }
                tpl[field] = cleaned;
            }
        };

        assignStr('name', 140);
        assignStr('subject', 220);
        assignStr('eyebrow', 80);
        assignStr('headline', 220);
        assignStr('body', 4000);
        assignStr('pushTitle', 120);
        assignStr('pushBody', 220);
        assignStr('ctaLabel', 80);
        assignStr('ctaUrl', 255);

        if (typeof patch.description === 'string') {
            tpl.description = patch.description.trim().slice(0, 600) || null;
        }

        tpl.updatedBy = adminEmail || null;
        return this.templateRepo.save(tpl);
    }

    async resetTemplate(key: string, adminEmail?: string): Promise<CrmSystemTemplateEntity> {
        const seed = DEFAULT_CRM_SYSTEM_TEMPLATES.find((s) => s.key === key);
        if (!seed) {
            throw new NotFoundException(`Template padrao "${key}" nao encontrado.`);
        }
        let tpl = await this.templateRepo.findOne({ where: { key } });
        if (!tpl) {
            tpl = this.templateRepo.create({ ...seed, updatedBy: adminEmail || null });
        } else {
            Object.assign(tpl, seed);
            tpl.updatedBy = adminEmail || null;
        }
        return this.templateRepo.save(tpl);
    }

    private enrichVarsForLocale(
        vars: Record<string, string | number | null | undefined>,
        locale: EmailLocale,
    ): Record<string, string | number | null | undefined> {
        const daysInactive = Number(vars.daysInactive ?? 0);
        const accountAgeDays = Number(vars.accountAgeDays ?? vars.daysInactive ?? 0);
        const daysExpired = Number(vars.daysExpired ?? 0);

        return {
            ...vars,
            daysInactiveLabel:
                vars.daysInactiveLabel || formatDayCountLabel(daysInactive, locale),
            accountAgeLabel:
                vars.accountAgeLabel || formatDayCountLabel(accountAgeDays, locale),
            daysExpiredLabel:
                vars.daysExpiredLabel || formatDayCountLabel(daysExpired, locale),
        };
    }

    private buildRenderedEmailForTemplate(
        tpl: CrmSystemTemplateEntity,
        rawVars: Record<string, string | number | null | undefined>,
        locale: EmailLocale = 'pt',
    ) {
        const resolvedLocale = normalizeEmailLocale(locale);
        const vars = this.enrichVarsForLocale(rawVars, resolvedLocale);
        const enCopy =
            resolvedLocale === 'en' ? DEFAULT_CRM_SYSTEM_TEMPLATES_EN[tpl.key] : undefined;

        const subject = interpolateTemplateVars(enCopy?.subject ?? tpl.subject, vars);
        const eyebrow = interpolateTemplateVars(enCopy?.eyebrow ?? tpl.eyebrow, vars);
        const headline = interpolateTemplateVars(enCopy?.headline ?? tpl.headline, vars);
        const message = interpolateTemplateVars(enCopy?.body ?? tpl.body, vars);
        const ctaLabel = interpolateTemplateVars(enCopy?.ctaLabel ?? tpl.ctaLabel, vars);
        const ctaUrl = interpolateTemplateVars(tpl.ctaUrl, vars) || '/dashboard';
        const pushTitle = interpolateTemplateVars(enCopy?.pushTitle ?? tpl.pushTitle, vars);
        const pushBody = interpolateTemplateVars(enCopy?.pushBody ?? tpl.pushBody, vars);
        const tone = (['blue', 'emerald', 'amber', 'crimson', 'slate'].includes(tpl.tone)
            ? tpl.tone
            : 'blue') as EmailAccentTone;

        if (tpl.key === 'FREE_TRIAL_INVITE_ELIGIBLE') {
            const rendered = renderEmailTemplate(
                'FREE_TRIAL_INVITATION',
                {
                    userName: vars.userName ? String(vars.userName) : undefined,
                    pricingUrl: ctaUrl,
                    subject,
                    locale: resolvedLocale,
                },
                { locale: resolvedLocale },
            );
            return {
                templateName: 'FREE_TRIAL_INVITATION' as const,
                tone,
                locale: resolvedLocale,
                subject: rendered.subject,
                preheader: rendered.preheader,
                html: rendered.html,
                text: rendered.text,
                pushTitle,
                pushBody,
                ctaLabel,
                ctaUrl,
                eyebrow,
                headline,
                message,
            };
        }

        const templateName: 'BEHAVIORAL_TRIGGER_EMAIL' | 'LIFECYCLE_REENGAGEMENT' =
            tpl.category === 'BEHAVIORAL' || tpl.category === 'SYNC'
                ? 'BEHAVIORAL_TRIGGER_EMAIL'
                : 'LIFECYCLE_REENGAGEMENT';

        const rendered = renderEmailTemplate(
            templateName,
            {
                userName: vars.userName ? String(vars.userName) : undefined,
                eyebrow,
                headline,
                message,
                subject,
                tone,
                ctaLabel,
                ctaUrl,
                locale: resolvedLocale,
            },
            { locale: resolvedLocale },
        );

        return {
            templateName,
            tone,
            locale: resolvedLocale,
            subject: rendered.subject,
            preheader: rendered.preheader,
            html: rendered.html,
            text: rendered.text,
            pushTitle,
            pushBody,
            ctaLabel,
            ctaUrl,
            eyebrow,
            headline,
            message,
        };
    }

    async previewTemplate(
        key: string,
        customVars?: Record<string, string | number>,
        locale: EmailLocale = 'pt',
    ) {
        await this.ensureDefaultTemplatesSeeded();
        const tpl = await this.templateRepo.findOne({ where: { key } });
        if (!tpl) {
            throw new NotFoundException(`Template "${key}" nao encontrado.`);
        }
        const mergedVars = {
            ...this.sampleVarsForKey(key),
            ...(customVars || {}),
        };
        return this.buildRenderedEmailForTemplate(tpl, mergedVars, locale);
    }

    async sendTestTemplate(
        key: string,
        targetEmail: string,
        adminEmail?: string,
        locale: EmailLocale = 'pt',
    ) {
        const cleanEmail = String(targetEmail || '').trim().toLowerCase();
        if (!cleanEmail || !cleanEmail.includes('@')) {
            throw new BadRequestException('Informe um e-mail valido para o envio de teste.');
        }
        await this.ensureDefaultTemplatesSeeded();
        const tpl = await this.templateRepo.findOne({ where: { key } });
        if (!tpl) {
            throw new NotFoundException(`Template "${key}" nao encontrado.`);
        }

        const resolvedLocale = normalizeEmailLocale(locale);
        const built = this.buildRenderedEmailForTemplate(
            tpl,
            this.sampleVarsForKey(key),
            resolvedLocale,
        );
        const previewPrefix = resolvedLocale === 'en' ? '[Preview]' : '[Prévia]';
        const emailPayload =
            built.templateName === 'FREE_TRIAL_INVITATION'
                ? {
                      userName: resolvedLocale === 'en' ? 'Alex Morgan' : 'Carlos Silva',
                      pricingUrl: built.ctaUrl,
                      subject: `${previewPrefix} ${built.subject}`,
                      locale: resolvedLocale,
                  }
                : {
                      userName: resolvedLocale === 'en' ? 'Alex Morgan' : 'Carlos Silva',
                      eyebrow: built.eyebrow,
                      headline: built.headline,
                      message: built.message,
                      subject: `${previewPrefix} ${built.subject}`,
                      tone: built.tone,
                      ctaLabel: built.ctaLabel,
                      ctaUrl: built.ctaUrl,
                      locale: resolvedLocale,
                  };

        const ok = await this.emailProducer.enqueue(
            cleanEmail,
            built.templateName as any,
            emailPayload as any,
            {
                priority: 2,
                locale: resolvedLocale,
                trackingMeta: {
                    utmCampaign: key.toLowerCase(),
                    utmMedium: adminEmail || 'admin',
                },
            },
        );

        return {
            ok,
            sentTo: cleanEmail,
            key,
            locale: resolvedLocale,
            subject: `${previewPrefix} ${built.subject}`,
        };
    }

    async dispatchTriggerForUser(
        key: string,
        user: Pick<
            UserEntity,
            'id' | 'email' | 'name' | 'username' | 'notificationPreferences' | 'preferredLocale'
        >,
        vars: Record<string, string | number | null | undefined> = {},
        options: {
            bypassCooldown?: boolean;
            bypassGlobalPushCooldown?: boolean;
            enforceDailyCap?: boolean;
        } = {},
    ): Promise<boolean> {
        if (!user?.id) return false;
        const tpl = await this.templateRepo.findOne({ where: { key } });
        if (!tpl || !tpl.enabled) return false;

        if (!options.bypassCooldown) {
            const cdHours = Math.max(1, Number(tpl.cooldownHours) || 24);
            const dedupOk = await this.redisSecurity.setIfAbsent(
                `crm:trigger:${key}:${user.id}`,
                '1',
                cdHours * 3600_000,
            );
            if (!dedupOk) return false;
        }

        const isScheduledDigestCategory =
            tpl.category === 'RETENTION_7D' ||
            tpl.category === 'ONBOARDING' ||
            tpl.category === 'WINBACK_EXPIRED' ||
            tpl.category === 'TRIAL_INVITE' ||
            tpl.key === 'SYNC_STALE_72H';
        const shouldEnforceDailyCap =
            options.enforceDailyCap ?? (!options.bypassCooldown && isScheduledDigestCategory);
        if (shouldEnforceDailyCap) {
            const todayKey = new Date().toISOString().slice(0, 10);
            const dailyCapOk = await this.redisSecurity.setIfAbsent(
                `crm:daily_cap:${user.id}:${todayKey}`,
                key,
                24 * 3600_000,
            );
            if (!dailyCapOk) return false;
        }

        const locale = normalizeEmailLocale(user.preferredLocale);
        const displayName = String(user.name || user.username || 'Trader').trim();
        const mergedVars: Record<string, string | number | null | undefined> = {
            userName: displayName,
            ...vars,
        };
        const built = this.buildRenderedEmailForTemplate(tpl, mergedVars, locale);
        const prefs = user.notificationPreferences || {};

        let dispatchedAny = false;

        const emailBlockedByPref =
            isUserSuppressedForChannel(prefs, 'marketing') || prefs.system === false;
        if (tpl.sendEmail && user.email && !emailBlockedByPref) {
            const jobId = `crm:${key}:${user.id}:${new Date().toISOString().slice(0, 10)}`;
            const emailPayload =
                built.templateName === 'FREE_TRIAL_INVITATION'
                    ? {
                          userName: displayName,
                          pricingUrl: built.ctaUrl,
                          subject: built.subject,
                          locale,
                      }
                    : {
                          userName: displayName,
                          eyebrow: built.eyebrow,
                          headline: built.headline,
                          message: built.message,
                          subject: built.subject,
                          tone: built.tone,
                          ctaLabel: built.ctaLabel,
                          ctaUrl: built.ctaUrl,
                          locale,
                      };

            const emailSent = await this.emailProducer.enqueue(
                user.email,
                built.templateName as any,
                emailPayload as any,
                {
                    jobId,
                    locale,
                    trackingMeta: {
                        userId: user.id,
                        utmCampaign: key.toLowerCase(),
                        utmMedium: tpl.category.toLowerCase(),
                    },
                },
            );
            if (emailSent) dispatchedAny = true;
        }

        if (tpl.sendPush && this.pushProducer && prefs.push !== false) {
            const pushCategory =
                tpl.category === 'BEHAVIORAL'
                    ? 'behavior-alert'
                    : tpl.category === 'SYNC'
                      ? 'sync-alert'
                      : 'crm-retention';

            const pushQueued = await this.pushProducer.enqueueSystemTriggerPush({
                userId: user.id,
                title: built.pushTitle,
                body: built.pushBody,
                url: built.ctaUrl,
                tag: `crm-${key.toLowerCase()}`,
                category: pushCategory,
                actionLabel: built.ctaLabel,
                bypassGlobalCooldown: options.bypassGlobalPushCooldown,
                priority: tpl.tone === 'crimson' ? 'high' : 'normal',
            });
            if (pushQueued) dispatchedAny = true;
        }

        if (tpl.sendInApp) {
            const alertType =
                tpl.category === 'BEHAVIORAL'
                    ? AlertType.PSYCHOLOGY
                    : tpl.category === 'SYNC'
                      ? AlertType.SYSTEM
                      : AlertType.MARKETING;
            const alertSeverity =
                tpl.tone === 'crimson'
                    ? AlertSeverity.CRITICAL
                    : tpl.tone === 'amber'
                      ? AlertSeverity.WARNING
                      : AlertSeverity.INFO;

            await this.alertsService
                .create(user.id, {
                    type: alertType,
                    severity: alertSeverity,
                    title: built.headline,
                    description: built.pushBody,
                    metadata: {
                        templateKey: key,
                        category: tpl.category,
                        ctaUrl: built.ctaUrl,
                    },
                })
                .catch(() => {});

            await this.notificationsService
                .create(
                    user.id,
                    {
                        title: built.pushTitle,
                        message: built.pushBody,
                        type:
                            tpl.category === 'BEHAVIORAL'
                                ? NotificationType.RISK_ALERT
                                : NotificationType.SYSTEM,
                        actionUrl: built.ctaUrl,
                        actionLabel: built.ctaLabel,
                        metadata: {
                            templateKey: key,
                            actionUrl: built.ctaUrl,
                            actionLabel: built.ctaLabel,
                        },
                    },
                    { skipEmail: true },
                )
                .catch(() => {});

            dispatchedAny = true;
        }

        if (dispatchedAny) {
            tpl.sentCount = Number(tpl.sentCount || 0) + 1;
            tpl.lastTriggeredAt = new Date();
            await this.templateRepo.save(tpl).catch(() => {});
        }

        return dispatchedAny;
    }

    private resolveExpiredWinbackStage(daysExpired: number): {
        key: string | null;
        discountPercent: string;
    } {
        if (daysExpired < 1) return { key: null, discountPercent: '15%' };
        if (daysExpired === 1) return { key: 'EXPIRED_WINBACK_D1', discountPercent: '15%' };
        if (daysExpired === 2) return { key: 'EXPIRED_WINBACK_D2', discountPercent: '15%' };
        if (daysExpired === 3) return { key: 'EXPIRED_WINBACK_D3', discountPercent: '15%' };
        // Pausa de 5 dias após o Dia 3 (dias 4, 5, 6 e 7 permanecem sem envio)
        if (daysExpired >= 4 && daysExpired <= 7) return { key: null, discountPercent: '20%' };
        if (daysExpired >= 8 && daysExpired <= 13) return { key: 'EXPIRED_WINBACK_D8', discountPercent: '20%' };
        if (daysExpired >= 14 && daysExpired <= 20) return { key: 'EXPIRED_WINBACK_D14', discountPercent: '25%' };
        if (daysExpired >= 21 && daysExpired <= 29) return { key: 'EXPIRED_WINBACK_D21', discountPercent: '25%' };
        return { key: 'EXPIRED_WINBACK_D30', discountPercent: '30%' };
    }

    async runDailyRetentionAndSyncSweep(): Promise<{
        evaluatedUsers: number;
        totalDispatched: number;
        dispatchedByTrigger: Record<string, number>;
    }> {
        await this.ensureDefaultTemplatesSeeded();
        const templates = await this.templateRepo.find({ where: { enabled: true } });
        const retentionTpls = templates
            .filter((t) => t.category === 'RETENTION_7D')
            .sort((a, b) => Number(b.triggerValue) - Number(a.triggerValue));
        const noAccountTpl = templates.find((t) => t.key === 'REGISTERED_NO_ACCOUNT_48H');
        const staleSyncTpl = templates.find((t) => t.key === 'SYNC_STALE_72H');
        const trialInviteTpl = templates.find((t) => t.key === 'FREE_TRIAL_INVITE_ELIGIBLE');
        const enabledKeySet = new Set(templates.map((t) => t.key));

        const users = await this.userRepo.find({
            where: { isBlocked: false },
            order: { createdAt: 'DESC' },
            take: 1000,
        });

        const nowMs = Date.now();
        const dispatchedByTrigger: Record<string, number> = {};
        let totalDispatched = 0;

        for (const user of users) {
            if (!user.email) continue;

            const lastLoginMs = user.lastLoginAt ? new Date(user.lastLoginAt).getTime() : 0;
            const lastActiveMs = user.lastActiveAt ? new Date(user.lastActiveAt).getTime() : 0;
            const createdMs = user.createdAt ? new Date(user.createdAt).getTime() : nowMs;
            const lastActivityMs = Math.max(lastLoginMs, lastActiveMs, createdMs);
            const daysInactive = Math.max(0, Math.floor((nowMs - lastActivityMs) / 86_400_000));
            const accountAgeDays = Math.max(0, Math.floor((nowMs - createdMs) / 86_400_000));

            const accounts = await this.accountRepo.find({
                where: { userId: user.id, isArchived: false },
                order: { updatedAt: 'DESC' },
            });
            const primaryAcc = accounts[0] || null;
            let latestTrade: TradeEntity | null = null;
            if (accounts.length > 0) {
                latestTrade = await this.tradeRepo.findOne({
                    where: { accountId: In(accounts.map((a) => a.id)) },
                    order: { closeTime: 'DESC' },
                    select: ['id', 'closeTime', 'symbol'],
                });
            }
            const topSymbol = latestTrade?.symbol || 'seus ativos';

            let hasActiveSub = false;
            let hasEverUsedTrial = Boolean(user.hasUsedTrial);
            let latestExpiredSub: Subscription | null = null;

            if (this.subscriptionRepo) {
                const userSubs = await this.subscriptionRepo.find({
                    where: { userId: user.id },
                    relations: ['planConfig'],
                    order: { currentPeriodEnd: 'DESC', createdAt: 'DESC' },
                });

                for (const sub of userSubs) {
                    const isTrialSub =
                        String(sub.paymentMethod || '').toUpperCase() === 'TRIAL' ||
                        String(sub.paymentReference || '').toUpperCase().startsWith('TRIAL_');
                    if (isTrialSub) {
                        hasEverUsedTrial = true;
                    }
                    const endMs = sub.currentPeriodEnd
                        ? new Date(sub.currentPeriodEnd).getTime()
                        : Number.MAX_SAFE_INTEGER;
                    if (sub.status === SubscriptionStatus.ACTIVE && endMs > nowMs) {
                        hasActiveSub = true;
                    } else if (
                        !latestExpiredSub &&
                        sub.currentPeriodEnd &&
                        (sub.status === SubscriptionStatus.EXPIRED ||
                            (sub.status === SubscriptionStatus.ACTIVE && endMs <= nowMs))
                    ) {
                        latestExpiredSub = sub;
                    }
                }
            }

            let dispatchedTodayForUser = false;

            // 1. Cadência automática para planos expirados (D1, D2, D3 -> pausa de 5d -> D8 -> D14 -> D21 -> D30)
            if (!hasActiveSub && latestExpiredSub?.currentPeriodEnd) {
                const expiredAtMs = new Date(latestExpiredSub.currentPeriodEnd).getTime();
                const daysExpired = Math.max(0, Math.floor((nowMs - expiredAtMs) / 86_400_000));
                const stage = this.resolveExpiredWinbackStage(daysExpired);

                if (stage.key && enabledKeySet.has(stage.key)) {
                    const rawTier = String(latestExpiredSub.planConfig?.tier || 'PRO').toUpperCase();
                    const planDisplay =
                        rawTier === 'BASIC' ? 'Básico' : rawTier === 'PREMIUM' ? 'Premium' : 'Pro';
                    const sent = await this.dispatchTriggerForUser(
                        stage.key,
                        user,
                        {
                            daysExpired,
                            daysInactive,
                            accountAgeDays,
                            expiredPlan: planDisplay,
                            discountPercent: stage.discountPercent,
                            symbol: topSymbol,
                            accountName: primaryAcc?.name || primaryAcc?.mt5Id || 'Principal',
                            broker: primaryAcc?.broker || 'MT5 / Deriv',
                        },
                        { enforceDailyCap: true },
                    );
                    if (sent) {
                        dispatchedByTrigger[stage.key] = (dispatchedByTrigger[stage.key] || 0) + 1;
                        totalDispatched++;
                        dispatchedTodayForUser = true;
                    }
                }

                // Se está no fluxo de expirado (inclusive pausa de 5 dias), não sobrepõe com retenção genérica no mesmo dia
                continue;
            }

            // 2. Convite gratuito para quem não tem plano ativo e nunca ativou teste grátis
            if (
                !dispatchedTodayForUser &&
                !hasActiveSub &&
                !hasEverUsedTrial &&
                trialInviteTpl &&
                accountAgeDays >= Number(trialInviteTpl.triggerValue)
            ) {
                const sent = await this.dispatchTriggerForUser(
                    trialInviteTpl.key,
                    user,
                    {
                        accountAgeDays,
                        daysInactive,
                        symbol: topSymbol,
                    },
                    { enforceDailyCap: true },
                );
                if (sent) {
                    dispatchedByTrigger[trialInviteTpl.key] =
                        (dispatchedByTrigger[trialInviteTpl.key] || 0) + 1;
                    totalDispatched++;
                    dispatchedTodayForUser = true;
                }
            }

            if (dispatchedTodayForUser) continue;

            // 3. Reengajamento por inatividade (usando dias reais de conta e inatividade)
            const matchedRetention = retentionTpls.find((tpl) => {
                if (tpl.key === 'INACTIVE_NO_LOGIN_D1') {
                    return !user.lastLoginAt && accountAgeDays >= 1 && accountAgeDays <= 2;
                }
                return daysInactive >= Number(tpl.triggerValue);
            });

            if (matchedRetention) {
                const sent = await this.dispatchTriggerForUser(
                    matchedRetention.key,
                    user,
                    {
                        daysInactive,
                        accountAgeDays,
                    },
                    { enforceDailyCap: true },
                );
                if (sent) {
                    dispatchedByTrigger[matchedRetention.key] =
                        (dispatchedByTrigger[matchedRetention.key] || 0) + 1;
                    totalDispatched++;
                    dispatchedTodayForUser = true;
                }
            }

            if (dispatchedTodayForUser) continue;

            // 4. Onboarding sem corretora ou sincronização parada (no máximo 1 mensagem/dia por utilizador)
            if (accounts.length === 0) {
                if (noAccountTpl && accountAgeDays >= Number(noAccountTpl.triggerValue)) {
                    const sent = await this.dispatchTriggerForUser(
                        noAccountTpl.key,
                        user,
                        {
                            daysInactive,
                            accountAgeDays,
                        },
                        { enforceDailyCap: true },
                    );
                    if (sent) {
                        dispatchedByTrigger[noAccountTpl.key] =
                            (dispatchedByTrigger[noAccountTpl.key] || 0) + 1;
                        totalDispatched++;
                    }
                }
                continue;
            }

            if (staleSyncTpl && primaryAcc) {
                const lastSyncReferenceMs = latestTrade?.closeTime
                    ? new Date(latestTrade.closeTime).getTime()
                    : new Date(primaryAcc.updatedAt || createdMs).getTime();
                const staleDays = Math.max(0, Math.floor((nowMs - lastSyncReferenceMs) / 86_400_000));

                if (staleDays >= Number(staleSyncTpl.triggerValue)) {
                    const sent = await this.dispatchTriggerForUser(
                        staleSyncTpl.key,
                        user,
                        {
                            daysInactive: staleDays,
                            accountAgeDays,
                            accountName: primaryAcc.name || primaryAcc.mt5Id || 'Principal',
                            broker: primaryAcc.broker || 'MT5 / Deriv',
                            symbol: latestTrade?.symbol || 'Mercado',
                        },
                        { enforceDailyCap: true },
                    );
                    if (sent) {
                        dispatchedByTrigger[staleSyncTpl.key] =
                            (dispatchedByTrigger[staleSyncTpl.key] || 0) + 1;
                        totalDispatched++;
                    }
                }
            }
        }

        return {
            evaluatedUsers: users.length,
            totalDispatched,
            dispatchedByTrigger,
        };
    }

    @OnEvent('behavior.pattern.detected')
    async handleBehaviorPatternDetected(event: {
        userId: string;
        accountId?: string;
        patternCode: string;
        severity?: string;
        streakCount?: number;
        symbol?: string;
        title?: string;
        description?: string;
    }) {
        if (!event?.userId || !event?.patternCode) return;
        try {
            const user = await this.userRepo.findOne({ where: { id: event.userId } });
            if (!user) return;

            const codeLower = event.patternCode.toLowerCase();
            const isWinEuphoria =
                codeLower.includes('overconfidence') ||
                codeLower.includes('euphoria') ||
                codeLower.includes('win_streak');
            const templateKey = isWinEuphoria
                ? 'BEHAVIOR_WIN_DISCIPLINE'
                : 'BEHAVIOR_LOSS_STREAK';

            const acc = event.accountId
                ? await this.accountRepo.findOne({ where: { id: event.accountId } }).catch(() => null)
                : null;

            await this.dispatchTriggerForUser(
                templateKey,
                user,
                {
                    streakCount: event.streakCount || 3,
                    symbol: event.symbol || 'sua conta',
                    accountName: acc?.name || acc?.mt5Id || 'Principal',
                    broker: acc?.broker || 'MT5',
                },
                {
                    bypassGlobalPushCooldown: event.severity === 'CRITICAL',
                    enforceDailyCap: false,
                },
            );
        } catch (err: any) {
            this.logger.warn(`handleBehaviorPatternDetected error: ${err?.message || err}`);
        }
    }

    @OnEvent('mt5.sync.disconnected')
    async handleMt5SyncDisconnected(event: {
        userId: string;
        accountId?: string;
        accountName?: string;
        broker?: string;
        mt5Id?: string;
    }) {
        if (!event?.userId) return;
        try {
            const user = await this.userRepo.findOne({ where: { id: event.userId } });
            if (!user) return;

            await this.dispatchTriggerForUser(
                'SYNC_DISCONNECTED',
                user,
                {
                    accountName: event.accountName || event.mt5Id || 'MT5',
                    broker: event.broker || 'Corretora MT5',
                },
                {
                    bypassGlobalPushCooldown: true,
                    enforceDailyCap: false,
                },
            );
        } catch (err: any) {
            this.logger.warn(`handleMt5SyncDisconnected error: ${err?.message || err}`);
        }
    }
}
