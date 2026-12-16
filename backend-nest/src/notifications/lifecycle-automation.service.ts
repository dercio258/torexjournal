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

export const CRM_TEMPLATE_VARIABLES: Array<{ token: string; description: string; sample: string }> = [
    { token: '{{userName}}', description: 'Nome do trader', sample: 'Carlos Silva' },
    { token: '{{daysInactive}}', description: 'Dias sem login ou atividade', sample: '7' },
    { token: '{{accountName}}', description: 'Nome ou ID da conta conectada', sample: 'Conta Principal MT5' },
    { token: '{{broker}}', description: 'Corretora associada', sample: 'Deriv / Exness' },
    { token: '{{streakCount}}', description: 'Quantidade de operacoes em sequencia', sample: '3' },
    { token: '{{tradesCount}}', description: 'Numero de operacoes no periodo', sample: '4' },
    { token: '{{symbol}}', description: 'Ativo principal operado', sample: 'XAUUSD' },
];

export const DEFAULT_CRM_SYSTEM_TEMPLATES: DefaultCrmTemplateSeed[] = [
    {
        key: 'INACTIVE_NO_LOGIN_D1',
        name: 'Boas-vindas e Primeiro Acesso (Dia 1)',
        description:
            'Enviado a utilizadores registados que não realizaram novo login ou atividade nas primeiras 24 horas.',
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
        body: 'Você criou sua conta no Torex Journal há {{daysInactive}} dia(s), mas ainda não registou sua primeira operação.\nConectar seu MT5, Deriv ou importar um histórico leva menos de dois minutos e já revela onde você ganha ou perde mais dinheiro.',
        pushTitle: 'Seu diário Torex está pronto',
        pushBody: 'Olá {{userName}}, conecte sua conta ou importe o primeiro trade em 2 min.',
        ctaLabel: 'Conectar minha conta',
        ctaUrl: '/dashboard?utm_campaign=retention_d1',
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
        subject: '{{userName}}, faz {{daysInactive}} dias desde a sua última visita',
        eyebrow: '',
        headline: 'Não deixe os seus últimos trades fora do diário',
        body: 'Faz {{daysInactive}} dias que você não passa pelo seu painel.\nOs traders mais consistentes revisam cada sessão logo após fechar o gráfico — basta abrir o diário e anotar o essencial.',
        pushTitle: 'Atualize seu diário operacional',
        pushBody: 'Faz {{daysInactive}} dias sem acesso. Leva só 2 minutos para ficar em dia.',
        ctaLabel: 'Abrir meu diário',
        ctaUrl: '/journal?utm_campaign=retention_d3',
    },
    {
        key: 'INACTIVE_NO_LOGIN_D5',
        name: 'Alerta de Inatividade — Dia 5',
        description:
            'Disparado no 5.º dia consecutivo sem login/atividade para incentivar o retorno antes de fechar a semana.',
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
        body: 'Já se passaram {{daysInactive}} dias sem acesso à plataforma.\nMesmo que esteja numa semana mais calma, passar o olho nas suas métricas de risco ajuda a começar o próximo pregão com cabeça limpa.',
        pushTitle: '5 dias sem registos no Torex',
        pushBody: 'Confira seu painel de risco e atualize suas últimas entradas.',
        ctaLabel: 'Ver minhas métricas',
        ctaUrl: '/dashboard?utm_campaign=retention_d5',
    },
    {
        key: 'INACTIVE_NO_LOGIN_D7',
        name: 'Campanha de Retorno — 7 Dias Sem Login',
        description:
            'Gatilho crítico de reengajamento após 7 dias completos sem login nem atividade na plataforma.',
        category: 'RETENTION_7D',
        triggerUnit: 'days',
        triggerValue: 7,
        cooldownHours: 336,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'amber',
        subject: '{{userName}}, tudo pronto para você voltar ({{daysInactive}} dias sem entrar)',
        eyebrow: '',
        headline: 'Retome o seu diário de onde você parou',
        body: 'Olá {{userName}}, faz {{daysInactive}} dias que não vemos você por aqui.\nTodos os seus registos continuam salvos. Entre com 1 clique, sincronize seu MT5/Deriv ou importe suas últimas operações para receber insights novos da Torex AI.',
        pushTitle: 'Sentimos sua falta no Torex',
        pushBody: 'Faz {{daysInactive}} dias sem entrar. Retome seus relatórios e insights com 1 toque.',
        ctaLabel: 'Voltar para o painel',
        ctaUrl: '/dashboard?utm_campaign=retention_d7',
    },
    {
        key: 'REGISTERED_NO_ACCOUNT_48H',
        name: 'Onboarding — Registo sem Corretora Conectada (48h)',
        description:
            'Enviado a utilizadores registados há mais de 48h que ainda não ligaram nenhuma conta ou corretora.',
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
        body: 'Sua conta no Torex Journal já está ativa, mas ainda não tem nenhuma corretora ou histórico vinculado.\nVocê pode conectar MetaTrader 5, Deriv, cTrader ou subir um ficheiro CSV/Excel em poucos segundos.',
        pushTitle: 'Conecte sua corretora em segundos',
        pushBody: 'Vincule MT5, Deriv ou suba um relatório para liberar suas métricas.',
        ctaLabel: 'Conectar conta agora',
        ctaUrl: '/add-trades?utm_campaign=onboarding_connect',
    },
    {
        key: 'SYNC_STALE_72H',
        name: 'Sincronização Parada — Conta Sem Trades Recentes (72h)',
        description:
            'Aviso proativo quando a conta ligada não recebe novas operações nem sincronizações há 3+ dias.',
        category: 'SYNC',
        triggerUnit: 'days',
        triggerValue: 3,
        cooldownHours: 120,
        enabled: true,
        sendEmail: true,
        sendPush: true,
        sendInApp: true,
        tone: 'amber',
        subject: 'Sincronização desatualizada na conta {{accountName}}',
        eyebrow: 'Sincronização em pausa',
        headline: 'Sua conta {{accountName}} não envia trades há alguns dias',
        body: 'Notamos que não entram novas operações na conta {{accountName}} ({{broker}}) há vários dias.\nSe operou recentemente, vale conferir a ligação automática ou importar as últimas execuções para manter os gráficos certinhos.',
        pushTitle: 'Sincronização parada em {{accountName}}',
        pushBody: 'Confira a ligação com a corretora {{broker}} ou importe novos trades.',
        ctaLabel: 'Verificar sincronização',
        ctaUrl: '/add-trades?utm_campaign=sync_stale',
    },
    {
        key: 'SYNC_DISCONNECTED',
        name: 'Desconexão MT5 / Falha de Sincronização',
        description:
            'Gatilho imediato em tempo real quando uma conta MT5 perde ligação ou apresenta falha de sincronização.',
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
        name: 'Guardrail Comportamental — Risco / Tilt / Sequência Negativa',
        description:
            'Disparado automaticamente nas operações quando o motor PyTorch ou fallback deteta sequência de perdas, tilt ou risco excessivo.',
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
        name: 'Guardrail de Euforia — Sequência Positiva e Excesso de Confiança',
        description:
            'Gatilho inteligente após sequência positiva intensa ou aumento de lote por euforia para proteger ganhos acumulados.',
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
            'Enviado quando o trader encerra operações sem completar a anotação técnica/psicológica correspondente.',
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
        body: 'You created your Torex Journal account {{daysInactive}} day(s) ago, and your first trade is still waiting.\nConnecting MT5, Deriv, or uploading a trade history file takes less than two minutes and immediately uncovers where your edge comes from.',
        pushTitle: 'Your Torex journal is ready',
        pushBody: 'Hi {{userName}}, connect your broker or import your first trade in 2 min.',
        ctaLabel: 'Connect my account',
    },
    INACTIVE_NO_LOGIN_D3: {
        subject: '{{userName}}, it has been {{daysInactive}} days since your last visit',
        eyebrow: '',
        headline: "Don't leave your recent trades outside your journal",
        body: 'It has been {{daysInactive}} days since you checked your dashboard.\nConsistent traders review each session right after closing the chart — open your journal and capture the essentials.',
        pushTitle: 'Update your trading journal',
        pushBody: '{{daysInactive}} days without activity. Takes just 2 minutes to catch up.',
        ctaLabel: 'Open my journal',
    },
    INACTIVE_NO_LOGIN_D5: {
        subject: 'Your weekly performance stats are waiting, {{userName}}',
        eyebrow: '',
        headline: 'Check in on your drawdown and win-rate trajectory',
        body: 'It has been {{daysInactive}} days since your last session on Torex Journal.\nEven during a slower week, reviewing your risk metrics keeps your next trading session disciplined and focused.',
        pushTitle: '5 days since your last check-in',
        pushBody: 'Review your risk dashboard and keep your latest trades up to date.',
        ctaLabel: 'View my metrics',
    },
    INACTIVE_NO_LOGIN_D7: {
        subject: '{{userName}}, pick up right where you left off ({{daysInactive}} days away)',
        eyebrow: '',
        headline: 'Your journal history is safe and ready',
        body: 'Hi {{userName}}, we noticed it has been {{daysInactive}} days since your last visit.\nAll of your trades and notes are safely preserved. Sign back in, sync your MT5/Deriv account, or import recent executions for fresh Torex AI insights.',
        pushTitle: 'We miss seeing you on Torex',
        pushBody: '{{daysInactive}} days away. Jump back into your reports and AI insights.',
        ctaLabel: 'Back to dashboard',
    },
    REGISTERED_NO_ACCOUNT_48H: {
        subject: 'One step left: connect your broker to Torex Journal',
        eyebrow: '',
        headline: 'Link your account to unlock live performance analytics',
        body: 'Your Torex Journal account is active, with no broker or trade history connected yet.\nYou can sync MetaTrader 5, Deriv, cTrader, or upload a CSV/Excel statement in seconds.',
        pushTitle: 'Connect your broker in seconds',
        pushBody: 'Link MT5, Deriv, or upload a report to unlock your metrics.',
        ctaLabel: 'Connect account now',
    },
    SYNC_STALE_72H: {
        subject: 'Trade sync paused on account {{accountName}}',
        eyebrow: 'Sync paused',
        headline: 'Your account {{accountName}} has not sent trades recently',
        body: "We haven't received new trades on {{accountName}} ({{broker}}) in several days.\nIf you traded recently, check your auto-sync connection or import your latest executions to keep your stats accurate.",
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
        const existing = await this.templateRepo.find({ select: ['id', 'key'] });
        const existingKeys = new Set(existing.map((row) => row.key));
        for (const seed of DEFAULT_CRM_SYSTEM_TEMPLATES) {
            if (!existingKeys.has(seed.key)) {
                const entity = this.templateRepo.create({
                    ...seed,
                    sentCount: 0,
                });
                await this.templateRepo.save(entity);
            }
        }
    }

    private sampleVarsForKey(key: string): Record<string, string | number> {
        const seed = DEFAULT_CRM_SYSTEM_TEMPLATES.find((s) => s.key === key);
        return {
            userName: 'Carlos Silva',
            daysInactive: seed?.category === 'RETENTION_7D' ? seed.triggerValue : 7,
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
            throw new NotFoundException(`Template de sistema "${key}" nao encontrado.`);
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

        const assignStr = (field: 'name' | 'subject' | 'eyebrow' | 'headline' | 'body' | 'pushTitle' | 'pushBody' | 'ctaLabel' | 'ctaUrl', maxLen: number) => {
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

    private buildRenderedEmailForTemplate(
        tpl: CrmSystemTemplateEntity,
        vars: Record<string, string | number | null | undefined>,
        locale: EmailLocale = 'pt',
    ) {
        const resolvedLocale = normalizeEmailLocale(locale);
        const enCopy =
            resolvedLocale === 'en' ? DEFAULT_CRM_SYSTEM_TEMPLATES_EN[tpl.key] : undefined;

        const templateName: 'BEHAVIORAL_TRIGGER_EMAIL' | 'LIFECYCLE_REENGAGEMENT' =
            tpl.category === 'BEHAVIORAL' || tpl.category === 'SYNC'
                ? 'BEHAVIORAL_TRIGGER_EMAIL'
                : 'LIFECYCLE_REENGAGEMENT';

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
        const ok = await this.emailProducer.enqueue(
            cleanEmail,
            built.templateName,
            {
                userName: resolvedLocale === 'en' ? 'Test Trader' : 'Trader Teste',
                eyebrow: built.eyebrow,
                headline: built.headline,
                message: built.message,
                subject: `[TESTE CRM] ${built.subject}`,
                tone: built.tone,
                ctaLabel: built.ctaLabel,
                ctaUrl: built.ctaUrl,
                locale: resolvedLocale,
            },
            {
                priority: 2,
                locale: resolvedLocale,
                trackingMeta: { utmCampaign: `crm_test_${key.toLowerCase()}`, utmMedium: adminEmail || 'admin' },
            },
        );

        return {
            ok,
            sentTo: cleanEmail,
            key,
            locale: resolvedLocale,
            subject: `[TESTE CRM] ${built.subject}`,
        };
    }

    async dispatchTriggerForUser(
        key: string,
        user: Pick<UserEntity, 'id' | 'email' | 'name' | 'username' | 'notificationPreferences' | 'preferredLocale'>,
        vars: Record<string, string | number | null | undefined> = {},
        options: { bypassCooldown?: boolean; bypassGlobalPushCooldown?: boolean } = {},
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
            const emailSent = await this.emailProducer.enqueue(
                user.email,
                built.templateName,
                {
                    userName: displayName,
                    eyebrow: built.eyebrow,
                    headline: built.headline,
                    message: built.message,
                    subject: built.subject,
                    tone: built.tone,
                    ctaLabel: built.ctaLabel,
                    ctaUrl: built.ctaUrl,
                    locale,
                },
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
                        crmTemplateKey: key,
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
                        metadata: { crmTemplateKey: key },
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

            // 1. 7-day Inactivity & Login Re-engagement cadence (pick the highest reached milestone only)
            const matchedRetention = retentionTpls.find((tpl) => {
                if (tpl.key === 'INACTIVE_NO_LOGIN_D1' && !user.lastLoginAt) {
                    return accountAgeDays >= Number(tpl.triggerValue);
                }
                return daysInactive >= Number(tpl.triggerValue);
            });

            if (matchedRetention) {
                const effectiveDays = Math.max(daysInactive, Number(matchedRetention.triggerValue));
                const sent = await this.dispatchTriggerForUser(matchedRetention.key, user, {
                    daysInactive: effectiveDays,
                });
                if (sent) {
                    dispatchedByTrigger[matchedRetention.key] =
                        (dispatchedByTrigger[matchedRetention.key] || 0) + 1;
                    totalDispatched++;
                }
            }

            // 2. Onboarding (registered without trading account) & Stale Sync checks
            const accounts = await this.accountRepo.find({
                where: { userId: user.id, isArchived: false },
                order: { updatedAt: 'DESC' },
            });

            if (accounts.length === 0) {
                if (noAccountTpl && accountAgeDays >= Number(noAccountTpl.triggerValue)) {
                    const sent = await this.dispatchTriggerForUser(noAccountTpl.key, user, {
                        daysInactive: accountAgeDays,
                    });
                    if (sent) {
                        dispatchedByTrigger[noAccountTpl.key] =
                            (dispatchedByTrigger[noAccountTpl.key] || 0) + 1;
                        totalDispatched++;
                    }
                }
                continue;
            }

            if (staleSyncTpl) {
                const accountIds = accounts.map((a) => a.id);
                const latestTrade = await this.tradeRepo.findOne({
                    where: { accountId: In(accountIds) },
                    order: { closeTime: 'DESC' },
                    select: ['id', 'closeTime', 'symbol'],
                });
                const primaryAcc = accounts[0];
                const lastSyncReferenceMs = latestTrade?.closeTime
                    ? new Date(latestTrade.closeTime).getTime()
                    : new Date(primaryAcc.updatedAt || createdMs).getTime();
                const staleDays = Math.max(0, Math.floor((nowMs - lastSyncReferenceMs) / 86_400_000));

                if (staleDays >= Number(staleSyncTpl.triggerValue)) {
                    const sent = await this.dispatchTriggerForUser(staleSyncTpl.key, user, {
                        daysInactive: staleDays,
                        accountName: primaryAcc.name || primaryAcc.mt5Id || 'Principal',
                        broker: primaryAcc.broker || 'MT5 / Deriv',
                        symbol: latestTrade?.symbol || 'Mercado',
                    });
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
                { bypassGlobalPushCooldown: event.severity === 'CRITICAL' },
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
                { bypassGlobalPushCooldown: true },
            );
        } catch (err: any) {
            this.logger.warn(`handleMt5SyncDisconnected error: ${err?.message || err}`);
        }
    }
}
