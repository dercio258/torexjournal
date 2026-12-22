export type EmailSenderRole =
    | 'security'
    | 'noreply'
    | 'notifications_noreply'
    | 'notifications'
    | 'billing'
    | 'sales'
    | 'report'
    | 'reports'
    | 'insights'
    | 'journal'
    | 'ai'
    | 'backtest'
    | 'news'
    | 'support'
    | 'privacy'
    | 'team'
    | 'dercio'
    | 'helidio'
    | 'bernado';

export type EmailQueueTier =
    | 'mail-critical-auth'
    | 'mail-transactional'
    | 'mail-reports'
    | 'mail-marketing';

export interface ResolvedEmailSender {
    role: EmailSenderRole;
    displayName: string;
    address: string;
    from: string;
    replyTo?: string;
    useMarketingTransport: boolean;
    isPersonal: boolean;
}

export interface PersonalAdvisorInfo {
    role: 'dercio' | 'helidio';
    name: string;
    roleTitlePt: string;
    roleTitleEn: string;
    localPart: string;
}

export const PERSONAL_ADVISORS: Record<'dercio' | 'helidio', PersonalAdvisorInfo> = {
    dercio: {
        role: 'dercio',
        name: 'Dércio Matsope',
        roleTitlePt: 'Equipa Torex Journal',
        roleTitleEn: 'Torex Journal Team',
        localPart: 'dercio',
    },
    helidio: {
        role: 'helidio',
        name: 'Helidio Cossa',
        roleTitlePt: 'Equipa Torex Journal',
        roleTitleEn: 'Torex Journal Team',
        localPart: 'helidio',
    },
};

const VALID_SENDER_ROLES = new Set<EmailSenderRole>([
    'security',
    'noreply',
    'notifications_noreply',
    'notifications',
    'billing',
    'sales',
    'report',
    'reports',
    'insights',
    'journal',
    'ai',
    'backtest',
    'news',
    'support',
    'privacy',
    'team',
    'dercio',
    'helidio',
    'bernado',
]);

const ROLE_META: Record<
    EmailSenderRole,
    {
        localPart: string;
        displayPt: string;
        displayEn: string;
        replyToMode: 'none' | 'self' | 'support';
        useMarketingTransport: boolean;
        isPersonal: boolean;
    }
> = {
    security: {
        localPart: 'security',
        displayPt: 'Segurança Torex Journal',
        displayEn: 'Torex Journal Security',
        replyToMode: 'none',
        useMarketingTransport: false,
        isPersonal: false,
    },
    noreply: {
        localPart: 'noreply',
        displayPt: 'Torex Journal',
        displayEn: 'Torex Journal',
        replyToMode: 'none',
        useMarketingTransport: false,
        isPersonal: false,
    },
    notifications_noreply: {
        localPart: 'notifications-noreply',
        displayPt: 'Notificações Torex Network',
        displayEn: 'Torex Network',
        replyToMode: 'none',
        useMarketingTransport: false,
        isPersonal: false,
    },
    notifications: {
        localPart: 'notifications',
        displayPt: 'Notificações Torex Journal',
        displayEn: 'Torex Journal Notifications',
        replyToMode: 'support',
        useMarketingTransport: false,
        isPersonal: false,
    },
    billing: {
        localPart: 'billing',
        displayPt: 'Torex Journal Billing',
        displayEn: 'Torex Journal Billing',
        replyToMode: 'support',
        useMarketingTransport: false,
        isPersonal: false,
    },
    sales: {
        localPart: 'sales',
        displayPt: 'Torex Journal',
        displayEn: 'Torex Journal',
        replyToMode: 'support',
        useMarketingTransport: true,
        isPersonal: false,
    },
    report: {
        localPart: 'report',
        displayPt: 'Torex Journal Reports',
        displayEn: 'Torex Journal Reports',
        replyToMode: 'support',
        useMarketingTransport: false,
        isPersonal: false,
    },
    reports: {
        localPart: 'reports',
        displayPt: 'Torex Journal Reports',
        displayEn: 'Torex Journal Reports',
        replyToMode: 'support',
        useMarketingTransport: false,
        isPersonal: false,
    },
    insights: {
        localPart: 'insights',
        displayPt: 'Torex Journal Insights',
        displayEn: 'Torex Journal Insights',
        replyToMode: 'support',
        useMarketingTransport: false,
        isPersonal: false,
    },
    journal: {
        localPart: 'journal',
        displayPt: 'Torex Journal',
        displayEn: 'Torex Journal',
        replyToMode: 'support',
        useMarketingTransport: false,
        isPersonal: false,
    },
    ai: {
        localPart: 'ai',
        displayPt: 'Torex Journal AI',
        displayEn: 'Torex Journal AI',
        replyToMode: 'support',
        useMarketingTransport: false,
        isPersonal: false,
    },
    backtest: {
        localPart: 'backtest',
        displayPt: 'Torex Journal Backtest',
        displayEn: 'Torex Journal Backtest',
        replyToMode: 'support',
        useMarketingTransport: false,
        isPersonal: false,
    },
    news: {
        localPart: 'news',
        displayPt: 'Torex Journal News',
        displayEn: 'Torex Journal News',
        replyToMode: 'support',
        useMarketingTransport: true,
        isPersonal: false,
    },
    support: {
        localPart: 'support',
        displayPt: 'Suporte Torex Journal',
        displayEn: 'Torex Journal Support',
        replyToMode: 'support',
        useMarketingTransport: false,
        isPersonal: false,
    },
    privacy: {
        localPart: 'privacy',
        displayPt: 'Privacidade Torex Journal',
        displayEn: 'Torex Journal Privacy',
        replyToMode: 'self',
        useMarketingTransport: false,
        isPersonal: false,
    },
    team: {
        localPart: 'team',
        displayPt: 'Equipa Torex Journal',
        displayEn: 'Torex Journal Team',
        replyToMode: 'support',
        useMarketingTransport: false,
        isPersonal: false,
    },
    dercio: {
        localPart: 'dercio',
        displayPt: 'Dércio Matsope',
        displayEn: 'Dércio Matsope',
        replyToMode: 'self',
        useMarketingTransport: false,
        isPersonal: true,
    },
    helidio: {
        localPart: 'helidio',
        displayPt: 'Helidio Cossa',
        displayEn: 'Helidio Cossa',
        replyToMode: 'self',
        useMarketingTransport: false,
        isPersonal: true,
    },
    bernado: {
        localPart: 'bernado',
        displayPt: 'Bernado · Torex Journal',
        displayEn: 'Bernado · Torex Journal',
        replyToMode: 'self',
        useMarketingTransport: false,
        isPersonal: true,
    },
};

const CRITICAL_AUTH_TEMPLATES = new Set([
    'OTP_CODE',
    'PASSWORD_RECOVERY',
    'ACCOUNT_LOCKED',
    'LOGIN_ALERT',
]);

const REPORT_TEMPLATES = new Set(['WEEKLY_SUMMARY', 'MONTHLY_SUMMARY']);

const MARKETING_QUEUE_TEMPLATES = new Set([
    'GENERAL_NOTIFICATION',
    'REMARKETING_FOLLOWUP',
    'LIFECYCLE_REENGAGEMENT',
    'FREE_TRIAL_INVITATION',
]);

export function resolveMailQueueForEmail(params: {
    templateName?: string;
    senderRole?: EmailSenderRole;
    channelClass?: 'transactional' | 'marketing' | 'digest';
}): EmailQueueTier {
    const tpl = String(params.templateName || '').trim().toUpperCase();
    const role = params.senderRole;

    if (CRITICAL_AUTH_TEMPLATES.has(tpl) || role === 'security' || role === 'noreply') {
        return 'mail-critical-auth';
    }
    if (REPORT_TEMPLATES.has(tpl) || role === 'report' || role === 'reports') {
        return 'mail-reports';
    }
    if (
        params.channelClass === 'marketing' ||
        MARKETING_QUEUE_TEMPLATES.has(tpl) ||
        role === 'news'
    ) {
        return 'mail-marketing';
    }
    return 'mail-transactional';
}

export function pickPersonalAdvisorForUser(userId?: string | null): PersonalAdvisorInfo {
    const key = String(userId || 'default').trim() || 'default';
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
        hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    }
    return hash % 2 === 0 ? PERSONAL_ADVISORS.dercio : PERSONAL_ADVISORS.helidio;
}

const CAMPAIGN_TO_ROLE: Record<string, EmailSenderRole> = {
    SALES_PROPOSAL_OFFER: 'sales',
    EXPIRED_WINBACK_D3: 'sales',
    EXPIRED_WINBACK_D8: 'sales',
    EXPIRED_WINBACK_D14: 'sales',
    EXPIRED_WINBACK_D30: 'sales',
    FREE_TRIAL_INVITE_ELIGIBLE: 'sales',

    AFFILIATE_WINNING_PEAK: 'notifications_noreply',

    CHECKOUT_RECOVERY_LOCAL: 'billing',
    TRIAL_ENDING_48H: 'billing',

    WEEKLY_PERFORMANCE_PULSE: 'report',

    ECONOMIC_CALENDAR_HIGH_IMPACT: 'news',
    NEWS_BLACKOUT_GUARDRAIL_DIGEST: 'news',

    BEHAVIOR_JOURNAL_GAP: 'journal',
    POST_IMPORT_CONTEXT_REVIEW: 'journal',
    TRADE_CALENDAR_REMINDER: 'journal',

    SYNC_DISCONNECTED: 'noreply',
    SYNC_STALE_72H: 'noreply',

    COUNTER_TREND_LEAK_ALERT: 'insights',
    WITH_TREND_EDGE_REINFORCEMENT: 'insights',
    TIGHT_SL_ATR_STOPOUT_ALERT: 'insights',
    FOMO_EXTENDED_ENTRY_ALERT: 'insights',
    SL_VIOLATION_COST_ALERT: 'insights',
    EARLY_MANUAL_EXIT_PROFIT_LEAK: 'insights',
    FATIGUE_CONSISTENCY_DROP_ALERT: 'insights',
    CONSISTENCY_MILESTONE_CONGRATS: 'insights',
    BEHAVIOR_LOSS_STREAK: 'insights',
    BEHAVIOR_WIN_DISCIPLINE: 'insights',
    PRE_WEEKEND_ENTRY_REVIEW: 'insights',
    SOLUTION_TOREX_AI_COACH: 'insights',
    SOLUTION_BACKTEST_REPLAY: 'insights',

    ONBOARDING_INCOMPLETE_2H: 'team',
    REGISTERED_NO_ACCOUNT_48H: 'team',
    BROKER_SYNC_NUDGE: 'team',
    SILENT_PAID_USER_14D: 'team',
    EXPIRED_WINBACK_D1: 'team',
    EXPIRED_WINBACK_D2: 'team',
    EXPIRED_WINBACK_D21: 'team',
};

const PERSONAL_CAMPAIGN_KEYS = new Set<string>([
    'PERSONAL_WELCOME_FOLLOWUP',
    'PERSONAL_NO_PLAN_CONCIERGE',
    'PERSONAL_INACTIVE_CHECKIN',
]);

export function resolveSenderRoleForEmail(params: {
    explicitRole?: EmailSenderRole;
    templateName?: string;
    utmCampaign?: string;
    utmMedium?: string;
    userId?: string;
}): EmailSenderRole {
    if (params.explicitRole && VALID_SENDER_ROLES.has(params.explicitRole)) {
        return params.explicitRole;
    }

    const medium = String(params.utmMedium || '').trim().toLowerCase();
    if (medium === 'social' || medium === 'community' || medium === 'network') {
        return 'notifications_noreply';
    }

    const campaign = String(params.utmCampaign || '').trim().toUpperCase();
    if (campaign) {
        if (PERSONAL_CAMPAIGN_KEYS.has(campaign)) {
            return pickPersonalAdvisorForUser(params.userId).role;
        }
        if (
            campaign.startsWith('NETWORK_') ||
            campaign.startsWith('COMMUNITY_') ||
            campaign.startsWith('SOCIAL_')
        ) {
            return 'notifications_noreply';
        }
        if (campaign.startsWith('INACTIVE_NO_LOGIN_')) {
            return 'team';
        }
        if (CAMPAIGN_TO_ROLE[campaign]) {
            return CAMPAIGN_TO_ROLE[campaign];
        }
    }

    const tpl = String(params.templateName || '').trim().toUpperCase();
    switch (tpl) {
        case 'OTP_CODE':
        case 'LOGIN_ALERT':
        case 'PASSWORD_RECOVERY':
        case 'ACCOUNT_LOCKED':
            return 'security';
        case 'PAYMENT_INITIATED':
        case 'CRYPTO_PAYMENT_INITIATED':
        case 'PAYMENT_SUCCESS':
        case 'PAYMENT_FAILED':
        case 'SUBSCRIPTION_EXPIRING':
        case 'SUBSCRIPTION_EXPIRED':
        case 'SUBSCRIPTION_CANCELLED':
        case 'TRIAL_WELCOME':
            return 'billing';
        case 'REMARKETING_FOLLOWUP':
        case 'FREE_TRIAL_INVITATION':
            return 'sales';
        case 'WEEKLY_SUMMARY':
        case 'MONTHLY_SUMMARY':
            return 'report';
        case 'TRADE_IMPORTED':
            return 'journal';
        case 'PERSONAL_OUTREACH_EMAIL':
            return pickPersonalAdvisorForUser(params.userId).role;
        case 'BEHAVIORAL_TRIGGER_EMAIL':
            return 'insights';
        case 'GENERAL_NOTIFICATION':
            return 'news';
        case 'MT5_STATUS':
        case 'SYSTEM_ALERT':
        case 'ADMIN_PAYMENT_RECEIVED':
            return 'noreply';
        case 'WELCOME_EMAIL':
        case 'LIFECYCLE_REENGAGEMENT':
        default:
            return 'team';
    }
}

function extractAddressFromHeader(raw: string): string {
    const trimmed = String(raw || '').trim();
    const angleMatch = trimmed.match(/<([^>]+)>/);
    return (angleMatch ? angleMatch[1] : trimmed).trim().toLowerCase();
}

function extractDisplayNameFromHeader(raw: string, fallback: string): string {
    const trimmed = String(raw || '').trim();
    const angleMatch = trimmed.match(/^"?([^"<]+)"?\s*<[^>]+>/);
    return angleMatch && angleMatch[1].trim() ? angleMatch[1].trim() : fallback;
}

function extractDomain(rawFromOrDomain?: string): string {
    const trimmed = String(rawFromOrDomain || '').trim();
    if (!trimmed) return '';
    const addr = extractAddressFromHeader(trimmed);
    const at = addr.indexOf('@');
    if (at >= 0) {
        return addr.slice(at + 1).replace(/[^a-z0-9.-]/gi, '').toLowerCase();
    }
    return trimmed.replace(/[^a-z0-9.-]/gi, '').toLowerCase();
}

function parseBooleanFlag(value?: string): boolean {
    if (value === undefined || value === null) return false;
    const normalized = String(value).trim().toLowerCase();
    return normalized === 'true' || normalized === '1' || normalized === 'yes';
}

export function resolveFallbackSender(
    configGet?: (key: string) => string | undefined,
): { address: string; displayName: string } {
    const get = configGet ?? ((k: string) => process.env[k]);
    const mailUser = (get('MAIL_USER') || '').trim();
    const fallbackRaw =
        (get('MAIL_FALLBACK_FROM') || '').trim() ||
        (get('MAIL_FROM') || '').trim() ||
        (get('SMTP_FROM') || '').trim() ||
        (mailUser && mailUser.includes('@') ? mailUser : '') ||
        '"Torex Journal" <info@torexjournal.com>';

    const extractedAddress = extractAddressFromHeader(fallbackRaw);
    const address =
        extractedAddress && extractedAddress.includes('@')
            ? extractedAddress
            : 'info@torexjournal.com';
    const displayName = extractDisplayNameFromHeader(fallbackRaw, 'Torex Journal');
    return { address, displayName };
}

export function resolveSupportContactEmail(
    configGet?: (key: string) => string | undefined,
): string {
    const get = configGet ?? ((k: string) => process.env[k]);

    const replyToSupport = (get('MAIL_REPLY_TO_SUPPORT') || '').trim();
    if (replyToSupport) {
        const extracted = extractAddressFromHeader(replyToSupport);
        if (extracted && extracted.includes('@')) return extracted;
    }

    const fromSupport = (get('MAIL_FROM_SUPPORT') || '').trim();
    if (fromSupport) {
        const extracted = extractAddressFromHeader(fromSupport);
        if (extracted && extracted.includes('@')) return extracted;
    }

    if (parseBooleanFlag(get('MAIL_MULTI_SENDER_ENABLED'))) {
        const domain =
            extractDomain(get('MAIL_SENDER_DOMAIN')) ||
            extractDomain(get('MAIL_FROM')) ||
            extractDomain(get('SMTP_FROM')) ||
            'torexjournal.com';
        if (domain) {
            return `support@${domain}`;
        }
    }

    return resolveFallbackSender(get).address;
}

export function resolveSenderIdentity(params: {
    role?: EmailSenderRole;
    templateName?: string;
    utmCampaign?: string;
    utmMedium?: string;
    userId?: string;
    locale?: 'pt' | 'en';
    configGet?: (key: string) => string | undefined;
}): ResolvedEmailSender {
    const get = params.configGet ?? ((k: string) => process.env[k]);
    const isEn = params.locale === 'en';
    const role = resolveSenderRoleForEmail({
        explicitRole: params.role,
        templateName: params.templateName,
        utmCampaign: params.utmCampaign,
        utmMedium: params.utmMedium,
        userId: params.userId,
    });
    const meta = ROLE_META[role];

    const domain =
        extractDomain(get('MAIL_SENDER_DOMAIN')) ||
        extractDomain(get('MAIL_FROM')) ||
        extractDomain(get('SMTP_FROM')) ||
        'torexjournal.com';

    const multiSenderEnabled = parseBooleanFlag(get('MAIL_MULTI_SENDER_ENABLED'));
    const fallback = resolveFallbackSender(get);
    const envRoleFrom = (get(`MAIL_FROM_${role.toUpperCase()}`) || '').trim();
    const defaultDisplay = isEn ? meta.displayEn : meta.displayPt;

    let address: string;
    let displayName: string;
    let from: string;

    if (envRoleFrom) {
        address = extractAddressFromHeader(envRoleFrom);
        displayName = extractDisplayNameFromHeader(envRoleFrom, defaultDisplay);
        from = envRoleFrom.includes('<') ? envRoleFrom : `"${displayName}" <${address}>`;
    } else if (multiSenderEnabled && domain) {
        address = `${meta.localPart}@${domain}`;
        displayName = defaultDisplay;
        from = `"${displayName}" <${address}>`;
    } else {
        address = fallback.address;
        displayName = defaultDisplay;
        from = `"${displayName}" <${address}>`;
    }

    const supportReplyTo = resolveSupportContactEmail(get);
    const replyTo =
        meta.replyToMode === 'self'
            ? address
            : meta.replyToMode === 'support'
              ? supportReplyTo
              : undefined;

    return {
        role,
        displayName,
        address,
        from,
        ...(replyTo ? { replyTo } : {}),
        useMarketingTransport: meta.useMarketingTransport,
        isPersonal: meta.isPersonal,
    };
}
