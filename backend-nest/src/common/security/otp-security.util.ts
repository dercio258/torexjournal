import { createHash, createHmac } from 'crypto';
import { timingSafeEqualStr } from './security.config';

export type OtpDomain = 'user' | 'admin';

export type UserOtpPurpose =
    | 'LOGIN_2FA'
    | '2FA_ENABLE'
    | '2FA_DISABLE'
    | 'REGISTER_LEGACY'
    | 'ACCOUNT_DELETE'
    | 'EMAIL_VERIFY'
    | 'PASSWORD_RESET';

export type AdminOtpPurpose = 'ADMIN_LOGIN';

export function buildUserOtpKey(purpose: UserOtpPurpose, subject: string): string {
    return `user:otp:${purpose.toLowerCase()}:${String(subject || '').trim().toLowerCase()}`;
}

export function buildAdminOtpKey(purpose: AdminOtpPurpose, subject: string): string {
    return `admin:otp:${purpose.toLowerCase()}:${String(subject || '').trim().toLowerCase()}`;
}

export function hashDomainOtp(params: {
    domain: OtpDomain;
    purpose: string;
    subject: string;
    otp: string;
    secret: string;
}): string {
    const normalizedSubject = String(params.subject || '').trim().toLowerCase();
    const normalizedOtp = String(params.otp || '').trim();
    const canonical = `torex-otp-v1|${params.domain}|${params.purpose}|${normalizedSubject}|${normalizedOtp}`;
    const digest = createHmac('sha256', params.secret).update(canonical, 'utf8').digest('hex');
    return `v1:${digest}`;
}

export function verifyDomainOtp(params: {
    storedValue: string | null | undefined;
    domain: OtpDomain;
    purpose: string;
    subject: string;
    candidateOtp: string;
    secret: string;
    allowLegacySha256?: boolean;
}): boolean {
    const stored = typeof params.storedValue === 'string' ? params.storedValue.trim() : '';
    const candidate = String(params.candidateOtp || '').trim();
    if (!stored || !candidate || !params.secret) {
        return false;
    }

    if (stored.startsWith('v1:')) {
        const expected = hashDomainOtp({
            domain: params.domain,
            purpose: params.purpose,
            subject: params.subject,
            otp: candidate,
            secret: params.secret,
        });
        return timingSafeEqualStr(stored, expected);
    }

    if (params.allowLegacySha256 && /^[a-f0-9]{64}$/i.test(stored)) {
        const legacyHash = createHash('sha256').update(candidate, 'utf8').digest('hex');
        return timingSafeEqualStr(stored.toLowerCase(), legacyHash);
    }

    return false;
}
