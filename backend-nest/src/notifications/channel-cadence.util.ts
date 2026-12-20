import type { RedisSecurityService } from '../common/security/redis-security.service';

export type AutomatedChannel = 'email' | 'push' | 'inapp';
export type ExternalChannel = 'email' | 'push';

export type CadenceRedisLike = Pick<
    RedisSecurityService,
    'getValue' | 'setValue' | 'setIfAbsent'
>;

export const AUTOMATED_EMAIL_COOLDOWN_MS = 48 * 3600_000;
export const AUTOMATED_PUSH_COOLDOWN_MS = 24 * 3600_000;
export const AUTOMATED_INAPP_COOLDOWN_MS = 12 * 3600_000;
export const LAST_EXTERNAL_CHANNEL_TTL_MS = 7 * 86_400_000;

export const URGENT_MULTI_CHANNEL_KEYS = new Set<string>([
    'SYNC_DISCONNECTED',
    'BEHAVIOR_LOSS_STREAK',
    'SL_VIOLATION_COST_ALERT',
    'NEWS_BLACKOUT_GUARDRAIL_DIGEST',
    'CHECKOUT_RECOVERY_LOCAL',
    'TRIAL_ENDING_48H',
]);

export const PUSH_FIRST_STAGGER_KEYS = new Set<string>([
    'INACTIVE_NO_LOGIN_D3',
    'EXPIRED_WINBACK_D2',
    'EXPIRED_WINBACK_D14',
    'SOLUTION_BACKTEST_REPLAY',
    'BEHAVIOR_JOURNAL_GAP',
    'PRE_WEEKEND_ENTRY_REVIEW',
    'POST_IMPORT_CONTEXT_REVIEW',
    'TRADE_CALENDAR_REMINDER',
    'ECONOMIC_CALENDAR_HIGH_IMPACT',
]);

export const AUTOMATED_PUSH_CATEGORIES = new Set<string>([
    'crm-retention',
    'broker-connect',
    'stale-import',
    'curiosity-insight',
    'solutions',
    'trading-coach',
    'economic-calendar',
    'behavior-alert',
]);

export function getChannelCooldownKey(userId: string, channel: AutomatedChannel): string {
    return `crm:ch_cd:${channel}:${userId}`;
}

export function getLastExternalChannelKey(userId: string): string {
    return `crm:last_ch:${userId}`;
}

export function getDefaultChannelCooldownMs(channel: AutomatedChannel): number {
    if (channel === 'email') return AUTOMATED_EMAIL_COOLDOWN_MS;
    if (channel === 'push') return AUTOMATED_PUSH_COOLDOWN_MS;
    return AUTOMATED_INAPP_COOLDOWN_MS;
}

export function chooseStaggeredExternalChannels(params: {
    emailRequested: boolean;
    pushRequested: boolean;
    emailAvailable: boolean;
    pushAvailable: boolean;
    lastExternalChannel: ExternalChannel | null;
    preferPushFirst?: boolean;
    allowMultiChannel?: boolean;
}): { sendEmail: boolean; sendPush: boolean } {
    const canEmail = params.emailRequested && params.emailAvailable;
    const canPush = params.pushRequested && params.pushAvailable;

    if (params.allowMultiChannel) {
        return { sendEmail: canEmail, sendPush: canPush };
    }

    if (canEmail && canPush) {
        if (params.lastExternalChannel === 'email') {
            return { sendEmail: false, sendPush: true };
        }
        if (params.lastExternalChannel === 'push') {
            return { sendEmail: true, sendPush: false };
        }
        return params.preferPushFirst
            ? { sendEmail: false, sendPush: true }
            : { sendEmail: true, sendPush: false };
    }

    if (canEmail) return { sendEmail: true, sendPush: false };
    if (canPush) return { sendEmail: false, sendPush: true };
    return { sendEmail: false, sendPush: false };
}

export async function isAutomatedChannelInCooldown(
    redisSecurity: CadenceRedisLike | undefined,
    userId: string,
    channel: AutomatedChannel,
): Promise<boolean> {
    if (!redisSecurity || !userId) return false;
    const val = await redisSecurity
        .getValue(getChannelCooldownKey(userId, channel))
        .catch(() => null);
    return Boolean(val);
}

export async function claimAutomatedChannelCooldown(
    redisSecurity: CadenceRedisLike | undefined,
    userId: string,
    channel: AutomatedChannel,
    reason: string,
    ttlMs?: number,
): Promise<boolean> {
    if (!redisSecurity || !userId) return true;
    const durationMs = Math.max(1000, ttlMs ?? getDefaultChannelCooldownMs(channel));
    return redisSecurity
        .setIfAbsent(getChannelCooldownKey(userId, channel), reason, durationMs)
        .catch(() => true);
}

export async function getLastExternalChannel(
    redisSecurity: CadenceRedisLike | undefined,
    userId: string,
): Promise<ExternalChannel | null> {
    if (!redisSecurity || !userId) return null;
    const raw = await redisSecurity.getValue(getLastExternalChannelKey(userId)).catch(() => null);
    return raw === 'email' || raw === 'push' ? raw : null;
}

export async function recordLastExternalChannel(
    redisSecurity: CadenceRedisLike | undefined,
    userId: string,
    channel: ExternalChannel,
): Promise<void> {
    if (!redisSecurity || !userId) return;
    await redisSecurity
        .setValue(getLastExternalChannelKey(userId), channel, LAST_EXTERNAL_CHANNEL_TTL_MS)
        .catch(() => undefined);
}

export async function markAutomatedChannelSent(
    redisSecurity: CadenceRedisLike | undefined,
    userId: string,
    channel: AutomatedChannel,
    reason: string,
    ttlMs?: number,
): Promise<void> {
    if (!redisSecurity || !userId) return;
    const durationMs = Math.max(1000, ttlMs ?? getDefaultChannelCooldownMs(channel));
    await redisSecurity
        .setValue(getChannelCooldownKey(userId, channel), reason, durationMs)
        .catch(() => undefined);
    if (channel === 'email' || channel === 'push') {
        await recordLastExternalChannel(redisSecurity, userId, channel);
    }
}
