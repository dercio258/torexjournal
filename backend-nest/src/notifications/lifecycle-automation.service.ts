import {
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException,
    OnModuleInit,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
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
import { TechnicalJournal } from '../dashboard/technical-journal.entity';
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
import { resolveUserPaymentRegion } from './geo-payment.util';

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
    { token: '{{paymentMethodsLabel}}', description: 'Métodos de pagamento do país do utilizador', sample: 'M-Pesa, e-Mola ou Cartão Visa' },
    { token: '{{lastMethodLabel}}', description: 'Último método utilizado', sample: 'M-Pesa' },
    { token: '{{preferredMethod}}', description: 'Método pré-selecionado para checkout', sample: 'mpesa' },
    { token: '{{countryCode}}', description: 'País detetado pelo contacto/fuso', sample: 'MZ' },
    { token: '{{checkoutQuery}}', description: 'Query de deep-link no checkout', sample: 'country=MZ&method=mpesa' },
    { token: '{{accountName}}', description: 'Nome ou ID da conta conectada', sample: 'Conta Principal MT5' },
    { token: '{{broker}}', description: 'Corretora associada', sample: 'Deriv / Exness' },
    { token: '{{streakCount}}', description: 'Quantidade de operações em sequência', sample: '3' },
    { token: '{{tradesCount}}', description: 'Número de operações no período', sample: '4' },
    { token: '{{winRate}}', description: 'Taxa de acerto no período (%)', sample: '62%' },
    { token: '{{symbol}}', description: 'Ativo principal operado', sample: 'XAUUSD' },
    { token: '{{eventTitle}}', description: 'Notícia económica de alto impacto', sample: 'Non-Farm Payrolls (NFP)' },
    { token: '{{eventCurrency}}', description: 'Moeda afetada pelo evento económico', sample: 'USD' },
    { token: '{{eventTime}}', description: 'Horário do evento económico', sample: '13:30 UTC' },
    { token: '{{entryBehaviorNote}}', description: 'Observação comportamental da semana', sample: 'aumento de entradas no fim da tarde' },
    { token: '{{targetPlan}}', description: 'Plano do checkout pendente', sample: 'Pro' },
    { token: '{{targetTier}}', description: 'Tier do checkout pendente', sample: 'PRO' },
    { token: '{{targetCycle}}', description: 'Ciclo do checkout pendente', sample: 'MONTHLY' },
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
        key: 'SILENT_PAID_USER_14D',
        name: 'Assinante Ativo Sem Entrar (14 Dias)',
        description:
            'Previne cancelamentos silenciosos lembrando o assinante que o painel e a Torex AI estão prontos.',
        category: 'RETENTION_7D',
        triggerUnit: 'days',
        triggerValue: 14,
        cooldownHours: 336,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'blue',
        subject: '{{userName}}, já viu o que mudou nas suas estatísticas de {{symbol}}?',
        eyebrow: '',
        headline: 'Temos novas leituras esperando na sua conta',
        body: 'Faz {{daysInactiveLabel}} que você não abre o Torex Journal.\nEnquanto você opera, a sua conta continua guardando o histórico para a Torex AI apontar horários de maior lucro, pares mais estáveis e oportunidades de ajuste fino.',
        pushTitle: 'Novos dados prontos no seu painel',
        pushBody: 'Tire 2 minutos para conversar com a Torex AI sobre {{symbol}}.',
        ctaLabel: 'Abrir Torex AI',
        ctaUrl: '/torex-ai',
    },
    {
        key: 'AFFILIATE_WINNING_PEAK',
        name: 'Convite de Afiliados Após Semana Positiva',
        description:
            'Enviado quando o trader fecha a semana com boa taxa de acerto para partilhar o link de convite.',
        category: 'RETENTION_7D',
        triggerUnit: 'days',
        triggerValue: 7,
        cooldownHours: 504,
        enabled: true,
        sendEmail: true,
        sendPush: false,
        sendInApp: true,
        tone: 'emerald',
        subject: 'Boa semana em {{symbol}} ({{winRate}} de acerto), {{userName}}',
        eyebrow: '',
        headline: 'Partilhe a ferramenta que acompanha a sua consistência',
        body: 'Você encerrou a semana com {{tradesCount}} operações analisadas e {{winRate}} de acerto em {{symbol}}.\nSe conhece outros traders que precisam organizar risco e diário sem planilhas soltas, pode partilhar o seu link pessoal de convite e acumular créditos na sua conta.',
        pushTitle: 'Semana sólida no Torex!',
        pushBody: 'Convide amigos com o seu link e acumule créditos na conta.',
        ctaLabel: 'Ver meu link de convite',
        ctaUrl: '/profile#affiliates',
    },
    {
        key: 'ONBOARDING_INCOMPLETE_2H',
        name: 'Concluir Registo — Escolha de Plano Pendente (2h)',
        description:
            'Enviado 2 horas após registo quando o utilizador ainda não concluiu o passo inicial.',
        category: 'ONBOARDING',
        triggerUnit: 'hours',
        triggerValue: 2,
        cooldownHours: 168,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: false,
        tone: 'emerald',
        subject: '{{userName}}, faltam 30 segundos para liberar o seu painel',
        eyebrow: '',
        headline: 'Termine a configuração rápida e escolha seu plano grátis',
        body: 'Você já criou o seu acesso no Torex Journal.\nFaltam menos de 30 segundos de cliques rápidos para liberar o seu painel completo — e você ainda pode ativar qualquer plano gratuitamente hoje sem pagar nada.',
        pushTitle: 'Faltam 30s para liberar sua conta',
        pushBody: 'Conclua os cliques iniciais e ative seu acesso gratuito.',
        ctaLabel: 'Terminar agora',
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
        key: 'BROKER_SYNC_NUDGE',
        name: 'Ligação Guiada por Corretora (0 Trades)',
        description:
            'Convida utilizadores com plano ativo mas ainda 0 trades importados a sincronizar sua corretora.',
        category: 'ONBOARDING',
        triggerUnit: 'days',
        triggerValue: 1,
        cooldownHours: 168,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'blue',
        subject: '{{userName}}, conecte a sua conta {{broker}} em menos de 1 minuto',
        eyebrow: '',
        headline: 'O seu painel ganha vida com o seu primeiro histórico',
        body: 'Notamos que você preferiu {{broker}}, mas ainda não entrou nenhuma operação na sua conta.\nAssim que ligar ou subir um extrato CSV, o Torex organiza automaticamente lucros por horário, curva de drawdown e análise da Torex AI.',
        pushTitle: 'Importe seu primeiro histórico',
        pushBody: 'Ligue {{broker}} ou suba um CSV em 1 minuto para desbloquear gráficos.',
        ctaLabel: 'Importar trades agora',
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
        key: 'CHECKOUT_RECOVERY_LOCAL',
        name: 'Recuperação de Pagamento Pendente / Falhado',
        description:
            'Ajuda quem iniciou pagamento (M-Pesa, e-Mola, PIX, MB WAY ou Cartão) e não conseguiu concluir.',
        category: 'WINBACK_EXPIRED',
        triggerUnit: 'hours',
        triggerValue: 1,
        cooldownHours: 72,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'amber',
        subject: '{{userName}}, o pagamento do seu plano {{targetPlan}} ficou pendente',
        eyebrow: '',
        headline: 'Conclua a ativação em segundos sem preencher tudo de novo',
        body: 'Notamos que a tentativa de ativar o plano {{targetPlan}} por {{lastMethodLabel}} não chegou a ser confirmada.\nÀs vezes o pedido no telemóvel expira ou ocorre uma oscilação na operadora. Você pode tentar de novo ou escolher {{paymentMethodsLabel}} no botão abaixo — o acesso libera na hora.',
        pushTitle: 'Seu plano {{targetPlan}} aguarda confirmação',
        pushBody: 'Tente de novo por {{paymentMethodsLabel}} com 1 toque.',
        ctaLabel: 'Concluir pagamento',
        ctaUrl: '/checkout?tier={{targetTier}}&cycle={{targetCycle}}&{{checkoutQuery}}',
    },
    {
        key: 'TRIAL_ENDING_48H',
        name: 'Período Gratuito Prestes a Terminar (48h)',
        description:
            'Enviado 2 dias antes do fim do período gratuito mostrando dados já construídos e métodos locais.',
        category: 'WINBACK_EXPIRED',
        triggerUnit: 'days',
        triggerValue: 2,
        cooldownHours: 168,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'amber',
        subject: 'Faltam 2 dias no seu acesso gratuito, {{userName}}',
        eyebrow: '',
        headline: 'Mantenha o seu diário, a Torex AI e o replay ligados sem pausa',
        body: 'O seu acesso gratuito ao plano {{expiredPlan}} termina em breve. Até aqui você já acumulou {{tradesCount}} operações analisadas em {{symbol}}.\nPara não interromper a sincronização automática nem perder acesso às suas análises, pode ativar ou renovar o plano usando {{paymentMethodsLabel}} em menos de 1 minuto.',
        pushTitle: 'Seu acesso grátis termina em 2 dias',
        pushBody: 'Ative seu plano por {{paymentMethodsLabel}} para continuar sem interrupções.',
        ctaLabel: 'Garantir acesso contínuo',
        ctaUrl: '/dashboard?plans=1&{{checkoutQuery}}',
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
        body: 'O seu plano {{expiredPlan}} encerrou ontem, mas todo o seu histórico de trades e anotações continua guardado.\nCuriosidade rápida: em quase 70% das contas analisadas, apenas uma janela de 2 horas concentra a maior parte do lucro líquido — e outra pequena janela costuma devolver o ganho. Reative pelo método {{paymentMethodsLabel}} e veja esse ponto nos seus números.',
        pushTitle: 'Um detalhe nos seus números em {{symbol}}',
        pushBody: 'Seu plano {{expiredPlan}} encerrou ontem. Renove por {{paymentMethodsLabel}} em 1 min.',
        ctaLabel: 'Ver planos e voltar',
        ctaUrl: '/dashboard?plans=1&{{checkoutQuery}}',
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
        body: 'Faz {{daysExpiredLabel}} que o seu plano {{expiredPlan}} ficou pausado.\nVocê sabia que o excesso de confiança logo após uma boa sequência faz o trader abrir entradas fora do plano com 2x mais frequência? Manter o seu diário ativo com a Torex AI trava esse impulso antes que custe capital. Reative quando quiser via {{paymentMethodsLabel}}.',
        pushTitle: 'Não perca o ritmo do seu diário',
        pushBody: 'Faz {{daysExpiredLabel}} que {{expiredPlan}} encerrou. Renove com {{paymentMethodsLabel}}.',
        ctaLabel: 'Reativar minha conta',
        ctaUrl: '/dashboard?plans=1&{{checkoutQuery}}',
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
        headline: 'Volte ao {{expiredPlan}} pagando via {{paymentMethodsLabel}}',
        body: 'Já faz {{daysExpiredLabel}} desde que o seu plano {{expiredPlan}} encerrou, e acompanhar {{symbol}} sem métricas claras deixa decisões importantes no escuro.\nPara facilitar o seu retorno hoje, deixamos {{discountPercent}} de desconto nos ciclos estendidos — e você pode renovar em segundos por {{paymentMethodsLabel}}.',
        pushTitle: '{{discountPercent}} de desconto esperando por você',
        pushBody: 'Renove o {{expiredPlan}} hoje via {{paymentMethodsLabel}}.',
        ctaLabel: 'Ativar com desconto',
        ctaUrl: '/dashboard?plans=1&{{checkoutQuery}}',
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
        body: 'Deixamos passar alguns dias tranquilos desde que o seu plano {{expiredPlan}} venceu há {{daysExpiredLabel}}.\nCuriosidade real de mercado: traders que registam o motivo emocional de cada trade reduzem entradas impulsivas em quase metade após 3 semanas. Liberamos {{discountPercent}} de desconto para voltar hoje usando {{paymentMethodsLabel}}.',
        pushTitle: 'Volte hoje com {{discountPercent}} off',
        pushBody: 'Renove o {{expiredPlan}} facilmente via {{paymentMethodsLabel}}.',
        ctaLabel: 'Ver minha oferta',
        ctaUrl: '/dashboard?plans=1&{{checkoutQuery}}',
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
        body: 'Completaram-se {{daysExpiredLabel}} sem o seu painel ativo.\nQuantas operações boas ou ruins passaram nas últimas duas semanas sem ficar documentadas no lugar certo? Ao voltar hoje para o {{expiredPlan}} por {{paymentMethodsLabel}}, você aproveita até {{discountPercent}} de desconto e retoma seus relatórios, backtesting e insights da Torex AI.',
        pushTitle: '2 semanas sem seu diário ativo',
        pushBody: 'Volte hoje com {{discountPercent}} off pagando via {{paymentMethodsLabel}}.',
        ctaLabel: 'Retomar agora',
        ctaUrl: '/dashboard?plans=1&{{checkoutQuery}}',
    },
    {
        key: 'EXPIRED_WINBACK_D21',
        name: 'Plano Expirado — Dia 21 (Curiosidade de Expectancy)',
        description:
            'Acompanhamento leve após 3 semanas com foco em consistência de longo prazo.',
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
        body: 'Passaram-se {{daysExpiredLabel}} desde o fim do seu plano {{expiredPlan}}.\nCuriosidade: a maioria dos traders sabe de cor o valor que ganhou num bom dia, mas subestima em 30% o impacto de pequenas perdas fora do plano ao fim de 21 dias. Quando quiser enxergar seus números com clareza de novo, basta renovar por {{paymentMethodsLabel}}.',
        pushTitle: 'Seu histórico segue intacto no Torex',
        pushBody: 'Quando quiser voltar, renove facilmente via {{paymentMethodsLabel}}.',
        ctaLabel: 'Escolher um plano',
        ctaUrl: '/dashboard?plans=1&{{checkoutQuery}}',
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
        body: 'Faz {{daysExpiredLabel}} que o seu plano {{expiredPlan}} encerrou.\nSe está pronto para encarar os próximos 30 dias com disciplina de verdade, liberamos até {{discountPercent}} de economia nos ciclos estendidos para retomar tudo com a Torex AI, sincronização automática e replay de mercado — pague direto por {{paymentMethodsLabel}}.',
        pushTitle: 'Comece um novo mês no Torex',
        pushBody: 'Até {{discountPercent}} off para retomar hoje por {{paymentMethodsLabel}}.',
        ctaLabel: 'Voltar com {{discountPercent}} off',
        ctaUrl: '/dashboard?plans=1&{{checkoutQuery}}',
    },
    {
        key: 'SOLUTION_TOREX_AI_COACH',
        name: 'Soluções — Torex AI (Coach Pessoal de Trading)',
        description:
            'Apresenta a Torex AI lendo os trades reais do utilizador para diagnosticar erros e pontos fortes.',
        category: 'SOLUTIONS',
        triggerUnit: 'days',
        triggerValue: 3,
        cooldownHours: 504,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'blue',
        subject: '{{userName}}, pergunte à Torex AI onde está o seu maior vazamento em {{symbol}}',
        eyebrow: '',
        headline: 'O seu Coach de Inteligência Artificial analisa seus trades reais',
        body: 'Você já experimentou perguntar à Torex AI "O que estou fazendo de errado esta semana?"\nAo contrário de chats genéricos, a Torex AI lê o histórico real da sua conta, cruza os horários e ativos em que você mais perde ou lucra e entrega um plano objetivo de melhoria.',
        pushTitle: 'Converse com a Torex AI hoje',
        pushBody: 'Peça uma auditoria rápida dos seus trades reais e descubra o seu edge.',
        ctaLabel: 'Falar com a Torex AI',
        ctaUrl: '/torex-ai',
    },
    {
        key: 'SOLUTION_BACKTEST_REPLAY',
        name: 'Soluções — Backtesting & Market Replay Sem Arriscar Capital',
        description:
            'Convida o trader a testar estratégias e praticar entradas em gráficos históricos reais.',
        category: 'SOLUTIONS',
        triggerUnit: 'days',
        triggerValue: 5,
        cooldownHours: 504,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'emerald',
        subject: 'Teste a sua estratégia em candles reais antes de arriscar dinheiro, {{userName}}',
        eyebrow: '',
        headline: 'Pratique entradas no Market Replay & Backtesting Visual',
        body: 'Testar uma ideia direto na conta real sai caro. No módulo de Backtesting & Market Replay do Torex Journal você avança vela a vela com ferramentas de posição, R:R automático e estatísticas completas para validar qualquer setup antes de operar ao vivo.',
        pushTitle: 'Treine no Backtesting & Replay',
        pushBody: 'Valide seus setups em gráficos históricos antes do próximo pregão.',
        ctaLabel: 'Abrir Backtesting',
        ctaUrl: '/backtesting',
    },
    {
        key: 'TRADE_CALENDAR_REMINDER',
        name: 'Calendário de Trades — Preencher Dia Após Importação ao Sair',
        description:
            'Enviado ao sair da plataforma quando novas operações entraram no dia sem registo no calendário.',
        category: 'CALENDAR',
        triggerUnit: 'event',
        triggerValue: 1,
        cooldownHours: 8,
        enabled: true,
        sendEmail: false,
        sendPush: true,
        sendInApp: true,
        tone: 'amber',
        subject: '{{userName}}, não saia sem anotar as operações de hoje no seu calendário',
        eyebrow: '',
        headline: 'Faltou preencher o seu calendário com as operações de hoje',
        body: 'Entraram {{tradesCount}} nova(s) operação(ões) hoje na conta {{accountName}}, mas o seu calendário de pregão ainda está sem registo.\nLeva menos de 1 minuto para marcar como foi o dia e preservar a precisão do seu histórico emocional.',
        pushTitle: 'Preencha seu calendário de hoje',
        pushBody: 'Chegaram novas trades em {{accountName}}. Anote o dia em 1 min antes de fechar.',
        ctaLabel: 'Preencher calendário',
        ctaUrl: '/calendar',
    },
    {
        key: 'PRE_WEEKEND_ENTRY_REVIEW',
        name: 'Comportamento Pré-Fim de Semana — Revisão das Entradas',
        description:
            'Disparado na sexta-feira à tarde resumindo o ritmo das entradas da semana para evitar excesso antes do fecho.',
        category: 'BEHAVIORAL',
        triggerUnit: 'event',
        triggerValue: 1,
        cooldownHours: 144,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'amber',
        subject: 'Sexta-feira, {{userName}}: veja o ritmo das suas entradas antes do fecho',
        eyebrow: 'Revisão semanal',
        headline: 'Proteja o resultado da semana antes do fim de semana',
        body: 'Nesta semana você registou {{tradesCount}} operações com foco em {{symbol}} ({{winRate}} de acerto). Observação do seu comportamento de entrada: {{entryBehaviorNote}}.\nA sexta-feira antes do fecho costuma gerar ansiedade de "recuperar" ou "bater meta". Revise o calendário semanal agora e encerre a semana com disciplina.',
        pushTitle: 'Sexta-feira: proteja sua semana',
        pushBody: '{{tradesCount}} trades ({{winRate}}). Confira seu comportamento antes do fecho.',
        ctaLabel: 'Ver calendário da semana',
        ctaUrl: '/calendar',
    },
    {
        key: 'ECONOMIC_CALENDAR_HIGH_IMPACT',
        name: 'Calendário Económico — Alerta de Notícias de Alto Impacto',
        description:
            'Alerta matinal em dias úteis quando há eventos macroeconómicos de alto impacto agendados.',
        category: 'CALENDAR',
        triggerUnit: 'event',
        triggerValue: 1,
        cooldownHours: 18,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'crimson',
        subject: 'Atenção hoje: {{eventTitle}} ({{eventCurrency}}) — Calendário Económico',
        eyebrow: 'Alto impacto hoje',
        headline: 'Dia de volatilidade forte no calendário económico',
        body: 'Hoje temos evento de alto impacto confirmado no mercado: {{eventTitle}} ({{eventCurrency}}) às {{eventTime}}.\nSe costuma operar nesse horário, reduza a alavancagem, confira spreads e evite deixar ordens desprotegidas perto do anúncio.',
        pushTitle: 'Alerta económico hoje: {{eventCurrency}}',
        pushBody: '{{eventTitle}} às {{eventTime}}. Veja detalhes no Calendário Económico.',
        ctaLabel: 'Abrir calendário económico',
        ctaUrl: '/economic-calendar',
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
    SILENT_PAID_USER_14D: {
        subject: '{{userName}}, see what shifted in your {{symbol}} stats',
        eyebrow: '',
        headline: 'Fresh insights are ready inside your workspace',
        body: 'It has been {{daysInactiveLabel}} since you last opened Torex Journal.\nWhile you focus on the markets, your account keeps organizing your sessions so Torex AI can highlight your strongest hours, best pairs, and subtle leaks.',
        pushTitle: 'Fresh account insights ready',
        pushBody: 'Take 2 minutes to ask Torex AI about your {{symbol}} executions.',
        ctaLabel: 'Open Torex AI',
    },
    AFFILIATE_WINNING_PEAK: {
        subject: 'Strong week on {{symbol}} ({{winRate}} win rate), {{userName}}',
        eyebrow: '',
        headline: 'Share the workspace supporting your consistency',
        body: 'You wrapped up the week with {{tradesCount}} reviewed trades and a {{winRate}} win rate on {{symbol}}.\nIf you know fellow traders who still track trades in scattered spreadsheets, share your personal invite link to earn account credits.',
        pushTitle: 'Solid trading week on Torex!',
        pushBody: 'Share your invite link with friends and earn account credits.',
        ctaLabel: 'View invite link',
    },
    ONBOARDING_INCOMPLETE_2H: {
        subject: '{{userName}}, 30 seconds left to unlock your workspace',
        eyebrow: '',
        headline: 'Finish the quick setup and choose any free plan',
        body: 'Your Torex Journal login is already created.\nJust 30 seconds of quick clicks stand between you and your dashboard — and you can activate any plan for free today with $0.00 charged.',
        pushTitle: '30s left to unlock your workspace',
        pushBody: 'Finish quick setup and activate your free access.',
        ctaLabel: 'Finish now',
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
    BROKER_SYNC_NUDGE: {
        subject: '{{userName}}, connect your {{broker}} account in under 1 minute',
        eyebrow: '',
        headline: 'Your dashboard comes alive with your real trade history',
        body: 'You selected {{broker}}, and your first trade history has not arrived yet.\nOnce you sync or upload a CSV statement, Torex builds your P&L by session, drawdown curve, and Torex AI diagnosis automatically.',
        pushTitle: 'Import your first trade history',
        pushBody: 'Sync {{broker}} or upload a CSV in 1 minute to unlock charts.',
        ctaLabel: 'Import trades now',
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
    CHECKOUT_RECOVERY_LOCAL: {
        subject: '{{userName}}, your {{targetPlan}} payment is still pending',
        eyebrow: '',
        headline: 'Complete activation in seconds without re-entering details',
        body: 'We noticed your {{targetPlan}} payment attempt via {{lastMethodLabel}} did not finish.\nMobile confirmations can time out or carriers can fluctuate. Retry instantly or switch via {{paymentMethodsLabel}} below to unlock access right away.',
        pushTitle: 'Your {{targetPlan}} plan awaits confirmation',
        pushBody: 'Retry via {{paymentMethodsLabel}} in one tap.',
        ctaLabel: 'Complete payment',
    },
    TRIAL_ENDING_48H: {
        subject: '2 days left on your free access, {{userName}}',
        eyebrow: '',
        headline: 'Keep your journal, Torex AI, and replay active without pause',
        body: 'Your free {{expiredPlan}} trial ends soon. You already have {{tradesCount}} analyzed trades centered around {{symbol}}.\nTo keep auto-sync and Torex AI running seamlessly, activate your plan using {{paymentMethodsLabel}} in under a minute.',
        pushTitle: 'Free access ends in 2 days',
        pushBody: 'Activate via {{paymentMethodsLabel}} to keep everything uninterrupted.',
        ctaLabel: 'Keep full access',
    },
    EXPIRED_WINBACK_D1: {
        subject: '{{userName}}, one detail in your {{symbol}} trades worth checking',
        eyebrow: '',
        headline: 'Do you know which 2-hour window drives your real P&L?',
        body: 'Your {{expiredPlan}} plan ended yesterday, while all of your trade history and notes remain safely stored.\nQuick insight: in nearly 70% of audited accounts, a single 2-hour session drives most of the net profit — while another short window quietly gives it back. Renew via {{paymentMethodsLabel}} to see yours.',
        pushTitle: 'A detail in your {{symbol}} metrics',
        pushBody: 'Your {{expiredPlan}} plan ended yesterday. Reactivate via {{paymentMethodsLabel}}.',
        ctaLabel: 'See plans and return',
    },
    EXPIRED_WINBACK_D2: {
        subject: 'The quiet habit that hurts traders right after green days, {{userName}}',
        eyebrow: '',
        headline: 'Why do so many traders give profits back the very next session?',
        body: 'It has been {{daysExpiredLabel}} since your {{expiredPlan}} plan paused.\nResearch insight: overconfidence right after a winning streak makes traders open off-plan entries twice as often. Reactivate your journal and Torex AI anytime via {{paymentMethodsLabel}}.',
        pushTitle: 'Keep your trading rhythm sharp',
        pushBody: 'It has been {{daysExpiredLabel}} since {{expiredPlan}} ended. Renew via {{paymentMethodsLabel}}.',
        ctaLabel: 'Reactivate my account',
    },
    EXPIRED_WINBACK_D3: {
        subject: '{{userName}}, here is {{discountPercent}} off to welcome you back',
        eyebrow: '',
        headline: 'Return to {{expiredPlan}} via {{paymentMethodsLabel}}',
        body: 'It has been {{daysExpiredLabel}} since your {{expiredPlan}} plan ended, and trading {{symbol}} without structured metrics leaves key decisions in the dark.\nWe unlocked a personalized {{discountPercent}} discount on longer cycles — renew in seconds with {{paymentMethodsLabel}}.',
        pushTitle: '{{discountPercent}} off waiting for you',
        pushBody: 'Reactivate {{expiredPlan}} today via {{paymentMethodsLabel}}.',
        ctaLabel: 'Claim discount',
    },
    EXPIRED_WINBACK_D8: {
        subject: '{{userName}}, a missing piece in your {{symbol}} reviews',
        eyebrow: '',
        headline: 'Restart your journal with {{discountPercent}} off',
        body: 'We gave you a quiet break since your {{expiredPlan}} plan expired {{daysExpiredLabel}} ago.\nInteresting stat: traders who tag the emotional reason behind entries cut impulsive trades nearly in half after 3 weeks. Enjoy {{discountPercent}} off extended plans via {{paymentMethodsLabel}}.',
        pushTitle: 'Return today with {{discountPercent}} off',
        pushBody: 'Resume {{expiredPlan}} easily via {{paymentMethodsLabel}}.',
        ctaLabel: 'View my offer',
    },
    EXPIRED_WINBACK_D14: {
        subject: 'Two weeks later, {{userName}} — which setup worked best lately?',
        eyebrow: '',
        headline: 'Your complete history and {{discountPercent}} savings await',
        body: 'It has been {{daysExpiredLabel}} since your workspace paused.\nThink of how many winning and losing trades happened in the last two weeks without structured review. Return to {{expiredPlan}} via {{paymentMethodsLabel}} with up to {{discountPercent}} off and pick up with Torex AI and visual replay.',
        pushTitle: 'Two weeks without your journal',
        pushBody: 'Come back today with {{discountPercent}} off via {{paymentMethodsLabel}}.',
        ctaLabel: 'Resume now',
    },
    EXPIRED_WINBACK_D21: {
        subject: '{{userName}}, what changes when you track risk for 21 straight days',
        eyebrow: '',
        headline: 'Everything you built is still right here',
        body: 'It has been {{daysExpiredLabel}} since your {{expiredPlan}} plan ended.\nFun fact: most traders remember their biggest green day by heart, yet underestimate the drag of small off-plan losses over 21 days by 30%. Renew anytime via {{paymentMethodsLabel}}.',
        pushTitle: 'Your trading history is safe',
        pushBody: 'Renew easily via {{paymentMethodsLabel}} whenever you are ready.',
        ctaLabel: 'Choose a plan',
    },
    EXPIRED_WINBACK_D30: {
        subject: 'Fresh month ahead, {{userName}} ({{discountPercent}} off inside)',
        eyebrow: '',
        headline: 'Start your next 30 days with full clarity',
        body: 'It has been {{daysExpiredLabel}} since your {{expiredPlan}} plan expired.\nIf you are ready to make the next 30 days your most disciplined month yet, enjoy up to {{discountPercent}} off annual plans and pay effortlessly with {{paymentMethodsLabel}}.',
        pushTitle: 'Start a fresh month on Torex',
        pushBody: 'Up to {{discountPercent}} off via {{paymentMethodsLabel}}.',
        ctaLabel: 'Return with {{discountPercent}} off',
    },
    SOLUTION_TOREX_AI_COACH: {
        subject: '{{userName}}, ask Torex AI where your biggest leak is on {{symbol}}',
        eyebrow: '',
        headline: 'Your personal AI Trading Coach reads your real executions',
        body: 'Have you asked Torex AI "What am I doing wrong this week?"\nUnlike generic chatbots, Torex AI audits your actual trading history, pinpoints your highest-expectancy hours and symbols, and gives clear coaching steps.',
        pushTitle: 'Chat with Torex AI Coach today',
        pushBody: 'Request a quick audit of your real trades and uncover your edge.',
        ctaLabel: 'Ask Torex AI',
    },
    SOLUTION_BACKTEST_REPLAY: {
        subject: 'Test your setup on historical candles before risking capital, {{userName}}',
        eyebrow: '',
        headline: 'Practice executions in Backtesting & Market Replay',
        body: 'Testing a new idea on a live account is expensive. Inside Torex Backtesting & Market Replay, you step candle-by-candle with built-in position sizing, automatic R:R tracking, and full stats before putting live funds at risk.',
        pushTitle: 'Train in Backtesting & Replay',
        pushBody: 'Validate your setups on historical charts before the next session.',
        ctaLabel: 'Open Backtesting',
    },
    TRADE_CALENDAR_REMINDER: {
        subject: '{{userName}}, log today’s new trades in your calendar before leaving',
        eyebrow: '',
        headline: 'Today’s calendar entry is still waiting',
        body: '{{tradesCount}} new trade(s) arrived today on {{accountName}}, and today’s trading calendar note is still empty.\nTake 60 seconds to record how the session played out and keep your discipline score accurate.',
        pushTitle: 'Fill out today’s trade calendar',
        pushBody: 'New trades arrived on {{accountName}}. Take 1 min to log today.',
        ctaLabel: 'Open calendar',
    },
    PRE_WEEKEND_ENTRY_REVIEW: {
        subject: 'Friday check-in, {{userName}}: review your entry rhythm before the close',
        eyebrow: 'Weekly review',
        headline: 'Protect your weekly P&L heading into the weekend',
        body: 'This week you logged {{tradesCount}} executions focused on {{symbol}} ({{winRate}} win rate). Weekly entry note: {{entryBehaviorNote}}.\nLate Friday sessions often trigger "make-it-back" impulses before the market closes. Review your weekly calendar now and finish strong.',
        pushTitle: 'Friday: protect your weekly gains',
        pushBody: '{{tradesCount}} trades ({{winRate}}). Review entry behavior before close.',
        ctaLabel: 'Open weekly calendar',
    },
    ECONOMIC_CALENDAR_HIGH_IMPACT: {
        subject: 'Heads up today: {{eventTitle}} ({{eventCurrency}}) — Economic Calendar',
        eyebrow: 'High impact today',
        headline: 'Major macro volatility ahead on the calendar',
        body: 'Today features a high-impact release: {{eventTitle}} ({{eventCurrency}}) at {{eventTime}}.\nIf you trade around this session, tighten position sizing, watch spreads, and double-check open orders ahead of the release.',
        pushTitle: 'High-impact news today: {{eventCurrency}}',
        pushBody: '{{eventTitle}} at {{eventTime}}. Check details on the Economic Calendar.',
        ctaLabel: 'Open economic calendar',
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
        @Optional()
        @InjectRepository(TechnicalJournal)
        private readonly journalRepo?: Repository<TechnicalJournal>,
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
            paymentMethodsLabel: 'M-Pesa, e-Mola ou Cartão Visa',
            lastMethodLabel: 'M-Pesa',
            preferredMethod: 'mpesa',
            countryCode: 'MZ',
            checkoutQuery: 'country=MZ&method=mpesa',
            accountName: 'Conta Principal MT5',
            broker: 'Exness / Deriv',
            streakCount: seed?.key === 'BEHAVIOR_WIN_DISCIPLINE' ? 4 : 3,
            tradesCount: 4,
            winRate: '62%',
            symbol: 'XAUUSD',
            eventTitle: 'Non-Farm Payrolls (NFP)',
            eventCurrency: 'USD',
            eventTime: '13:30 UTC',
            entryBehaviorNote: 'sequência estável com boa disciplina de horários',
            targetPlan: 'Pro',
            targetTier: 'PRO',
            targetCycle: 'MONTHLY',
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
            paymentMethodsLabel:
                locale === 'en'
                    ? 'Visa / Mastercard, Apple Pay or Crypto'
                    : 'Cartão Visa/Mastercard ou Cripto (USDT)',
            lastMethodLabel:
                locale === 'en' ? 'Visa / Mastercard' : 'Cartão Visa/Mastercard',
            preferredMethod: 'card',
            countryCode: 'INTL',
            checkoutQuery: 'method=card',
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
            tpl.category === 'BEHAVIORAL' || tpl.category === 'SYNC' || tpl.category === 'CALENDAR'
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
        user: Partial<UserEntity> & Pick<UserEntity, 'id' | 'email'>,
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
            tpl.category === 'SOLUTIONS' ||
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
        const region = resolveUserPaymentRegion(user);
        const mergedVars: Record<string, string | number | null | undefined> = {
            userName: displayName,
            countryCode: region.countryCode,
            preferredMethod: region.preferredMethod,
            paymentMethodsLabel:
                locale === 'en' ? region.paymentMethodsLabelEn : region.paymentMethodsLabelPt,
            lastMethodLabel:
                locale === 'en' ? region.lastMethodLabelEn : region.lastMethodLabelPt,
            checkoutQuery: region.checkoutQuery,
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
                      : tpl.category === 'SOLUTIONS'
                        ? 'solutions'
                        : tpl.key === 'ECONOMIC_CALENDAR_HIGH_IMPACT'
                          ? 'economic-calendar'
                          : tpl.key === 'TRADE_CALENDAR_REMINDER'
                            ? 'calendar-reminder'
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
                priority:
                    tpl.tone === 'crimson' || tpl.category === 'CALENDAR' ? 'high' : 'normal',
            });
            if (pushQueued) dispatchedAny = true;
        }

        if (tpl.sendInApp) {
            const alertType =
                tpl.category === 'BEHAVIORAL'
                    ? AlertType.PSYCHOLOGY
                    : tpl.category === 'SYNC' || tpl.category === 'CALENDAR'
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
            .filter((t) => t.category === 'RETENTION_7D' && t.key !== 'AFFILIATE_WINNING_PEAK' && t.key !== 'SILENT_PAID_USER_14D')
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
        const sevenDaysAgo = new Date(nowMs - 7 * 86_400_000);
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
            let isPaidActiveSub = false;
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
                        if (!isTrialSub) isPaidActiveSub = true;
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

            // 2.5 Assinante pagante inativo há 14+ dias (anti-churn silencioso)
            if (isPaidActiveSub && daysInactive >= 14 && enabledKeySet.has('SILENT_PAID_USER_14D')) {
                const sent = await this.dispatchTriggerForUser(
                    'SILENT_PAID_USER_14D',
                    user,
                    {
                        daysInactive,
                        accountAgeDays,
                        symbol: topSymbol,
                    },
                    { enforceDailyCap: true },
                );
                if (sent) {
                    dispatchedByTrigger.SILENT_PAID_USER_14D =
                        (dispatchedByTrigger.SILENT_PAID_USER_14D || 0) + 1;
                    totalDispatched++;
                    continue;
                }
            }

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

            // 4. Onboarding sem corretora ou sem trades por corretora selecionada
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

            const preferredBroker = String(
                user.surveyAnswers?.preferredBroker || primaryAcc?.broker || 'MT5 / Deriv',
            ).trim();
            if (!latestTrade && hasActiveSub && accountAgeDays >= 1 && enabledKeySet.has('BROKER_SYNC_NUDGE')) {
                const sent = await this.dispatchTriggerForUser(
                    'BROKER_SYNC_NUDGE',
                    user,
                    {
                        broker: preferredBroker,
                        accountAgeDays,
                        daysInactive,
                    },
                    { enforceDailyCap: true },
                );
                if (sent) {
                    dispatchedByTrigger.BROKER_SYNC_NUDGE =
                        (dispatchedByTrigger.BROKER_SYNC_NUDGE || 0) + 1;
                    totalDispatched++;
                    continue;
                }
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
                        continue;
                    }
                }
            }

            // 5. Descoberta de Soluções (Torex AI & Backtest/Replay) + Pico positivo para afiliados
            if (hasActiveSub && accountAgeDays >= 3 && enabledKeySet.has('SOLUTION_TOREX_AI_COACH')) {
                const sent = await this.dispatchTriggerForUser(
                    'SOLUTION_TOREX_AI_COACH',
                    user,
                    { symbol: topSymbol, accountAgeDays, daysInactive },
                    { enforceDailyCap: true },
                );
                if (sent) {
                    dispatchedByTrigger.SOLUTION_TOREX_AI_COACH =
                        (dispatchedByTrigger.SOLUTION_TOREX_AI_COACH || 0) + 1;
                    totalDispatched++;
                    continue;
                }
            }

            if (hasActiveSub && accountAgeDays >= 5 && enabledKeySet.has('SOLUTION_BACKTEST_REPLAY')) {
                const sent = await this.dispatchTriggerForUser(
                    'SOLUTION_BACKTEST_REPLAY',
                    user,
                    { symbol: topSymbol, accountAgeDays, daysInactive },
                    { enforceDailyCap: true },
                );
                if (sent) {
                    dispatchedByTrigger.SOLUTION_BACKTEST_REPLAY =
                        (dispatchedByTrigger.SOLUTION_BACKTEST_REPLAY || 0) + 1;
                    totalDispatched++;
                    continue;
                }
            }

            if (hasActiveSub && enabledKeySet.has('AFFILIATE_WINNING_PEAK')) {
                const weekTrades = await this.tradeRepo
                    .find({
                        where: {
                            accountId: In(accounts.map((a) => a.id)),
                            closeTime: MoreThanOrEqual(sevenDaysAgo),
                        },
                        select: ['symbol', 'profit'],
                        take: 250,
                    })
                    .catch(() => [] as TradeEntity[]);

                if (weekTrades.length >= 4) {
                    const wins = weekTrades.filter((t) => Number(t.profit) > 0).length;
                    const net = weekTrades.reduce((s, t) => s + Number(t.profit || 0), 0);
                    const wrPct = Math.round((wins / weekTrades.length) * 100);
                    if (net > 0 && wrPct >= 55) {
                        const sent = await this.dispatchTriggerForUser(
                            'AFFILIATE_WINNING_PEAK',
                            user,
                            {
                                tradesCount: weekTrades.length,
                                winRate: `${wrPct}%`,
                                symbol: topSymbol,
                            },
                            { enforceDailyCap: true },
                        );
                        if (sent) {
                            dispatchedByTrigger.AFFILIATE_WINNING_PEAK =
                                (dispatchedByTrigger.AFFILIATE_WINNING_PEAK || 0) + 1;
                            totalDispatched++;
                        }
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

    /**
     * Varredura frequente (30m): onboarding incompleto (2h), recuperação de checkout pendente e avisos de trial a 48h do fim.
     */
    async runConversionSweep(): Promise<{
        onboardingReminded: number;
        checkoutRecovered: number;
        trialsEndingNotified: number;
    }> {
        await this.ensureDefaultTemplatesSeeded();
        const nowMs = Date.now();
        let onboardingReminded = 0;
        let checkoutRecovered = 0;
        let trialsEndingNotified = 0;

        // 1. Onboarding incompleto há 2h+ (contas recentes entre 2h e 48h)
        const recentUsers = await this.userRepo.find({
            where: { isBlocked: false, onboardingCompleted: false },
            order: { createdAt: 'DESC' },
            take: 200,
        });
        for (const u of recentUsers) {
            if (!u.email) continue;
            const ageHours = (nowMs - new Date(u.createdAt).getTime()) / 3_600_000;
            if (ageHours >= 2 && ageHours <= 48) {
                const sent = await this.dispatchTriggerForUser(
                    'ONBOARDING_INCOMPLETE_2H',
                    u,
                    { accountAgeDays: Math.floor(ageHours / 24) },
                    { enforceDailyCap: true },
                );
                if (sent) onboardingReminded++;
            }
        }

        if (!this.subscriptionRepo) {
            return { onboardingReminded, checkoutRecovered, trialsEndingNotified };
        }

        // 2. Pagamentos pendentes há mais de 30 minutos (até 24h)
        const pendingSubs = await this.subscriptionRepo.find({
            where: { status: SubscriptionStatus.APPROVAL_PENDING },
            relations: ['user', 'planConfig'],
            order: { createdAt: 'DESC' },
            take: 150,
        });
        for (const sub of pendingSubs) {
            if (!sub.user || sub.user.isBlocked || !sub.user.email) continue;
            const minsSince = (nowMs - new Date(sub.createdAt).getTime()) / 60_000;
            if (minsSince < 30 || minsSince > 24 * 60) continue;

            const rawTier = String(sub.planConfig?.tier || 'PRO').toUpperCase();
            const targetPlan =
                rawTier === 'BASIC' ? 'Básico' : rawTier === 'PREMIUM' ? 'Premium' : 'Pro';
            const sent = await this.dispatchTriggerForUser(
                'CHECKOUT_RECOVERY_LOCAL',
                sub.user,
                {
                    targetPlan,
                    targetTier: rawTier,
                    targetCycle: String(sub.cycle || 'MONTHLY').toUpperCase(),
                },
                { enforceDailyCap: true },
            );
            if (sent) checkoutRecovered++;
        }

        // 3. Período gratuito prestes a terminar (entre 24h e 54h restantes)
        const activeSubs = await this.subscriptionRepo.find({
            where: { status: SubscriptionStatus.ACTIVE },
            relations: ['user', 'planConfig'],
            take: 300,
        });
        for (const sub of activeSubs) {
            if (!sub.user || sub.user.isBlocked || !sub.user.email || !sub.currentPeriodEnd) {
                continue;
            }
            const isTrialSub =
                String(sub.paymentMethod || '').toUpperCase() === 'TRIAL' ||
                String(sub.paymentReference || '').toUpperCase().startsWith('TRIAL_');
            if (!isTrialSub) continue;

            const hoursLeft = (new Date(sub.currentPeriodEnd).getTime() - nowMs) / 3_600_000;
            if (hoursLeft < 24 || hoursLeft > 54) continue;

            const accs = await this.accountRepo.find({
                where: { userId: sub.user.id, isArchived: false },
                select: ['id'],
            });
            const tradesCount =
                accs.length > 0
                    ? await this.tradeRepo.count({ where: { accountId: In(accs.map((a) => a.id)) } })
                    : 0;
            const latest =
                accs.length > 0
                    ? await this.tradeRepo.findOne({
                          where: { accountId: In(accs.map((a) => a.id)) },
                          order: { closeTime: 'DESC' },
                          select: ['symbol'],
                      })
                    : null;

            const rawTier = String(sub.planConfig?.tier || 'PRO').toUpperCase();
            const expiredPlan =
                rawTier === 'BASIC' ? 'Básico' : rawTier === 'PREMIUM' ? 'Premium' : 'Pro';

            const sent = await this.dispatchTriggerForUser(
                'TRIAL_ENDING_48H',
                sub.user,
                {
                    expiredPlan,
                    tradesCount,
                    symbol: latest?.symbol || 'seus ativos',
                },
                { enforceDailyCap: true },
            );
            if (sent) trialsEndingNotified++;
        }

        return { onboardingReminded, checkoutRecovered, trialsEndingNotified };
    }

    /**
     * Sexta-feira pré-fim de semana: analisa comportamento de entradas da semana por trader.
     */
    async runPreWeekendEntryBehaviorReview(): Promise<{ reviewed: number; sent: number }> {
        await this.ensureDefaultTemplatesSeeded();
        const nowMs = Date.now();
        const fiveDaysAgo = new Date(nowMs - 5 * 86_400_000);
        const recentTrades = await this.tradeRepo.find({
            where: { closeTime: MoreThanOrEqual(fiveDaysAgo) },
            order: { closeTime: 'ASC' },
            take: 3000,
        });
        if (recentTrades.length === 0) return { reviewed: 0, sent: 0 };

        const tradesByAcc = new Map<string, TradeEntity[]>();
        for (const t of recentTrades) {
            const list = tradesByAcc.get(t.accountId) || [];
            list.push(t);
            tradesByAcc.set(t.accountId, list);
        }

        const accounts = await this.accountRepo.find({
            where: { id: In(Array.from(tradesByAcc.keys())), isArchived: false },
        });
        const userTrades = new Map<string, TradeEntity[]>();
        for (const acc of accounts) {
            if (!acc.userId) continue;
            const existing = userTrades.get(acc.userId) || [];
            existing.push(...(tradesByAcc.get(acc.id) || []));
            userTrades.set(acc.userId, existing);
        }

        let sentCount = 0;
        for (const [userId, list] of userTrades.entries()) {
            if (list.length < 2) continue;
            const user = await this.userRepo.findOne({ where: { id: userId, isBlocked: false } });
            if (!user?.email) continue;

            const wins = list.filter((t) => Number(t.profit) > 0).length;
            const wrPct = Math.round((wins / list.length) * 100);
            const lateEntries = list.filter((t) => t.closeTime && new Date(t.closeTime).getUTCHours() >= 18).length;
            const symbolFreq = new Map<string, number>();
            for (const t of list) {
                const sym = String(t.symbol || '').trim();
                if (sym) symbolFreq.set(sym, (symbolFreq.get(sym) || 0) + 1);
            }
            const topSym =
                Array.from(symbolFreq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'seus ativos';

            const isEn = normalizeEmailLocale(user.preferredLocale) === 'en';
            const behaviorNote =
                list.length >= 20
                    ? isEn
                        ? 'high execution volume — avoid forcing trades near Friday close'
                        : 'volume alto de entradas — evite forçar cliques perto do fecho'
                    : lateEntries > Math.ceil(list.length / 2)
                      ? isEn
                          ? 'concentration of late-day entries — stay selective before closing the week'
                          : 'concentração de entradas no fim do dia — mantenha critério antes do fecho'
                      : isEn
                        ? 'balanced pace across sessions — preserve what worked this week'
                        : 'ritmo equilibrado entre sessões — preserve a disciplina até ao fecho';

            const sent = await this.dispatchTriggerForUser(
                'PRE_WEEKEND_ENTRY_REVIEW',
                user,
                {
                    tradesCount: list.length,
                    winRate: `${wrPct}%`,
                    symbol: topSym,
                    entryBehaviorNote: behaviorNote,
                },
                { enforceDailyCap: false },
            );
            if (sent) sentCount++;
        }

        return { reviewed: userTrades.size, sent: sentCount };
    }

    @OnEvent('trades.imported', { async: true })
    async handleTradesImportedForCalendar(event: {
        userId?: string;
        count?: number;
        trades?: Array<any>;
    }) {
        const userId = String(event?.userId || '').trim();
        if (!userId) return;
        const todayKey = new Date().toISOString().slice(0, 10);
        const batchCount = Array.isArray(event?.trades)
            ? event.trades.length
            : Math.max(1, Number(event?.count) || 1);
        await this.redisSecurity
            .setValue(
                `cal:pending_fill:${userId}:${todayKey}`,
                String(batchCount),
                24 * 3600_000,
            )
            .catch(() => {});
    }

    @OnEvent('user.session.exited', { async: true })
    async handleUserSessionExited(event: { userId?: string }) {
        const userId = String(event?.userId || '').trim();
        if (!userId || !this.journalRepo) return;

        const todayKey = new Date().toISOString().slice(0, 10);
        const pendingRaw = await this.redisSecurity
            .getValue(`cal:pending_fill:${userId}:${todayKey}`)
            .catch(() => null);
        if (!pendingRaw) return;

        const accounts = await this.accountRepo.find({
            where: { userId, isArchived: false },
            order: { isPrimary: 'DESC', updatedAt: 'DESC' },
        });
        if (accounts.length === 0) return;

        const journalExists = await this.journalRepo.count({
            where: {
                accountId: In(accounts.map((a) => a.id)),
                date: todayKey,
            },
        });

        await this.redisSecurity
            .consumeOnce(`cal:pending_fill:${userId}:${todayKey}`)
            .catch(() => null);

        if (journalExists > 0) return;

        const user = await this.userRepo.findOne({ where: { id: userId, isBlocked: false } });
        if (!user) return;

        const tradesCount = Math.max(1, Number(pendingRaw) || 1);
        const primaryAcc = accounts[0];
        await this.dispatchTriggerForUser(
            'TRADE_CALENDAR_REMINDER',
            user,
            {
                tradesCount,
                accountName: primaryAcc?.name || primaryAcc?.mt5Id || 'Principal',
            },
            { enforceDailyCap: false, bypassGlobalPushCooldown: true },
        );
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
