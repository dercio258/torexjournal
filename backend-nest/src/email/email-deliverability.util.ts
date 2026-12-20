import { createHmac, timingSafeEqual } from 'crypto';
import { EmailLocale, normalizeEmailLocale } from './templates';

export type EmailChannelClass = 'transactional' | 'marketing' | 'digest';
export type EmailUnsubscribeCategory = 'marketing' | 'digests' | 'all';

export interface UnsubscribeTokenPayload {
    v: 1;
    email: string;
    userId: string | null;
    category: EmailUnsubscribeCategory;
    locale: EmailLocale;
    iat: number;
    exp: number;
}

const TOKEN_TTL_MS = 180 * 24 * 60 * 60 * 1000; // 180 days

const DIGEST_TEMPLATES = new Set([
    'WEEKLY_SUMMARY',
    'MONTHLY_SUMMARY',
    'TRADE_IMPORTED',
]);

const MARKETING_TEMPLATES = new Set([
    'REMARKETING_FOLLOWUP',
    'LIFECYCLE_REENGAGEMENT',
    'BEHAVIORAL_TRIGGER_EMAIL',
    'FREE_TRIAL_INVITATION',
    'PERSONAL_OUTREACH_EMAIL',
    'GENERAL_NOTIFICATION',
]);

export function getEmailChannelClass(templateName: string): EmailChannelClass {
    const normalized = String(templateName || '').trim().toUpperCase();
    if (DIGEST_TEMPLATES.has(normalized)) return 'digest';
    if (MARKETING_TEMPLATES.has(normalized)) return 'marketing';
    return 'transactional';
}

export function getUnsubscribeCategoryForTemplate(
    templateName: string,
): EmailUnsubscribeCategory | null {
    const channel = getEmailChannelClass(templateName);
    if (channel === 'marketing') return 'marketing';
    if (channel === 'digest') return 'digests';
    return null;
}

function toBase64Url(input: Buffer | string): string {
    return Buffer.from(input)
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

function fromBase64Url(input: string): Buffer {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (normalized.length % 4)) % 4;
    return Buffer.from(`${normalized}${'='.repeat(padLength)}`, 'base64');
}

export function signUnsubscribeToken(
    payload: {
        email: string;
        userId?: string | null;
        category: EmailUnsubscribeCategory;
        locale?: EmailLocale;
    },
    secret: string,
    ttlMs: number = TOKEN_TTL_MS,
): string {
    const now = Date.now();
    const tokenBody: UnsubscribeTokenPayload = {
        v: 1,
        email: String(payload.email || '').trim().toLowerCase(),
        userId: payload.userId ? String(payload.userId) : null,
        category:
            payload.category === 'digests' || payload.category === 'all'
                ? payload.category
                : 'marketing',
        locale: normalizeEmailLocale(payload.locale),
        iat: now,
        exp: now + ttlMs,
    };

    const encodedBody = toBase64Url(JSON.stringify(tokenBody));
    const sig = toBase64Url(
        createHmac('sha256', secret).update(encodedBody).digest(),
    );
    return `${encodedBody}.${sig}`;
}

export function verifyUnsubscribeToken(
    token: string,
    secret: string,
): (UnsubscribeTokenPayload & { valid: true }) | null {
    if (!token || typeof token !== 'string' || !secret) return null;
    const parts = token.trim().split('.');
    if (parts.length !== 2) return null;

    const [encodedBody, providedSig] = parts;
    if (!encodedBody || !providedSig) return null;

    const expectedSig = toBase64Url(
        createHmac('sha256', secret).update(encodedBody).digest(),
    );
    const providedBuf = Buffer.from(providedSig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');

    if (
        providedBuf.length !== expectedBuf.length ||
        !timingSafeEqual(providedBuf, expectedBuf)
    ) {
        return null;
    }

    try {
        const decoded = JSON.parse(
            fromBase64Url(encodedBody).toString('utf8'),
        ) as UnsubscribeTokenPayload;
        if (
            !decoded ||
            decoded.v !== 1 ||
            !decoded.email ||
            !decoded.email.includes('@')
        ) {
            return null;
        }
        if (typeof decoded.exp !== 'number' || Date.now() > decoded.exp) {
            return null;
        }
        return {
            ...decoded,
            email: decoded.email.trim().toLowerCase(),
            locale: normalizeEmailLocale(decoded.locale),
            valid: true,
        };
    } catch {
        return null;
    }
}

export function buildListUnsubscribeHeaders(
    oneClickApiUrl: string,
    mailtoUnsubscribe?: string,
): Record<string, string> {
    const cleanUrl = String(oneClickApiUrl || '').trim();
    const cleanMailto = String(mailtoUnsubscribe || '')
        .trim()
        .replace(/^mailto:/i, '');
    const listHeader =
        cleanMailto && cleanMailto.includes('@')
            ? `<mailto:${cleanMailto}>, <${cleanUrl}>`
            : `<${cleanUrl}>`;

    return {
        'List-Unsubscribe': listHeader,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    };
}

export function isUserSuppressedForChannel(
    prefs: Record<string, any> | null | undefined,
    channel: EmailChannelClass,
): boolean {
    if (channel === 'transactional') return false;
    if (!prefs || typeof prefs !== 'object') return false;

    if (prefs.emailHardBounced === true || prefs.allNonEssentialEmails === false) {
        return true;
    }

    if (channel === 'marketing') {
        return prefs.marketingEmails === false;
    }

    if (channel === 'digest') {
        return prefs.digestEmails === false || prefs.weeklySummaryEmails === false;
    }

    return false;
}

const PERMANENT_BOUNCE_CODES = new Set([550, 551, 553, 554]);
const PERMANENT_BOUNCE_MARKERS = [
    '5.1.1',
    '5.1.10',
    'user unknown',
    'no such user',
    'mailbox unavailable',
    'mailbox not found',
    'invalid recipient',
    'recipient rejected',
    'does not exist',
    'address rejected',
];

export function isPermanentHardBounceError(error: any): boolean {
    if (!error) return false;
    const rawCode = Number(error?.responseCode ?? error?.statusCode ?? error?.code);
    const text = [
        error?.response,
        error?.message,
        error?.command,
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

    if (PERMANENT_BOUNCE_CODES.has(rawCode)) {
        return PERMANENT_BOUNCE_MARKERS.some((marker) => text.includes(marker));
    }

    if (text.includes('5.1.1') && PERMANENT_BOUNCE_MARKERS.some((marker) => text.includes(marker))) {
        return true;
    }

    return false;
}

export function maskEmailForPublicDisplay(email: string): string {
    const clean = String(email || '').trim().toLowerCase();
    const atIndex = clean.indexOf('@');
    if (atIndex <= 0) return '***';
    const local = clean.slice(0, atIndex);
    const domain = clean.slice(atIndex + 1);
    const visiblePrefix = local.slice(0, Math.min(2, local.length));
    return `${visiblePrefix}${'*'.repeat(Math.max(2, local.length - visiblePrefix.length))}@${domain}`;
}
