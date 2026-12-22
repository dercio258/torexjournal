import { BadRequestException } from '@nestjs/common';
import * as path from 'path';

export const MAX_MAIL_ATTACHMENTS_TOTAL_BYTES = 25 * 1024 * 1024; // 25 MB

export const BLOCKED_ATTACHMENT_EXTENSIONS = new Set([
    '.exe',
    '.bat',
    '.cmd',
    '.com',
    '.msi',
    '.scr',
    '.pif',
    '.vbs',
    '.vbe',
    '.js',
    '.jse',
    '.ps1',
    '.sh',
    '.dll',
    '.jar',
    '.hta',
    '.svg',
    '.wsf',
    '.reg',
]);

const SENSITIVE_AUTH_TEMPLATES = new Set([
    'OTP_CODE',
    'PASSWORD_RECOVERY',
    'ACCOUNT_LOCKED',
    'LOGIN_ALERT',
    'ADMIN_OTP',
    'TWO_FACTOR',
    'RESET_PASSWORD',
    'EMAIL_VERIFICATION',
]);

const SENSITIVE_METADATA_KEYS = new Set([
    'otp',
    'code',
    'token',
    'reseturl',
    'resetlink',
    'verifyurl',
    'verifylink',
    'password',
    'pass',
    'secret',
    'body',
    'bodyhtml',
    'bodytext',
    'html',
    'text',
    'plain',
    'raw',
]);

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export function normalizeSubjectForThreading(subject?: string | null): string {
    let clean = String(subject || '').trim();
    if (!clean) return '(sem assunto)';
    let prev = '';
    while (clean !== prev) {
        prev = clean;
        clean = clean.replace(/^(re|fwd|fw|enc|resp|aw|wg)\s*(\[\d+\])?\s*:\s*/i, '').trim();
    }
    return (clean || '(sem assunto)').toLowerCase().slice(0, 480);
}

export function buildReplySubject(originalSubject?: string | null): string {
    const raw = String(originalSubject || '').trim() || '(Sem assunto)';
    return /^re\s*:/i.test(raw) ? raw.slice(0, 480) : `Re: ${raw}`.slice(0, 480);
}

export function buildForwardSubject(originalSubject?: string | null): string {
    const raw = String(originalSubject || '').trim() || '(Sem assunto)';
    const stripped = raw.replace(/^(?:(?:fwd|fw|enc)\s*:\s*)+/i, '').trim();
    return `Fwd: ${stripped || '(Sem assunto)'}`.slice(0, 480);
}

export function extractEmailAddressOnly(raw?: string | null): string {
    const str = String(raw || '').trim();
    const angleMatch = str.match(/<([^<>@\s]+@[^<>@\s]+)>/);
    return (angleMatch ? angleMatch[1] : str).trim().toLowerCase();
}

export function parseEmailList(input?: string | string[] | null): string[] {
    if (!input) return [];
    const rawItems = Array.isArray(input)
        ? input
        : String(input)
              .split(/[,;\n]+/)
              .map((s) => s.trim());

    const seen = new Set<string>();
    const out: string[] = [];

    for (const item of rawItems) {
        if (!item) continue;
        const addr = extractEmailAddressOnly(item);
        if (!EMAIL_RE.test(addr)) {
            throw new BadRequestException(`Endereço de e-mail inválido: "${item}"`);
        }
        if (!seen.has(addr)) {
            seen.add(addr);
            out.push(addr);
        }
    }
    return out;
}

export function normalizeMessageIdHeader(raw?: string | null): string | null {
    const clean = String(raw || '').trim();
    if (!clean) return null;
    return clean.slice(0, 512);
}

export function normalizeReferencesList(raw?: string | string[] | null): string[] {
    if (!raw) return [];
    const items = Array.isArray(raw) ? raw : String(raw).split(/\s+/);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of items) {
        const clean = item.trim();
        if (!clean || seen.has(clean)) continue;
        seen.add(clean);
        out.push(clean.slice(0, 512));
    }
    return out.slice(-30);
}

export function computeReplyAllRecipients(params: {
    originalFrom: string;
    originalReplyTo?: string | null;
    originalTo: string[];
    originalCc: string[];
    currentAccountAddress: string;
}): { to: string[]; cc: string[] } {
    const selfAddr = extractEmailAddressOnly(params.currentAccountAddress);
    const primaryTarget = extractEmailAddressOnly(params.originalReplyTo || params.originalFrom);

    const toSet = new Set<string>();
    const ccSet = new Set<string>();

    const normalizedOrigTo = (params.originalTo || [])
        .map(extractEmailAddressOnly)
        .filter((e) => EMAIL_RE.test(e));
    const normalizedOrigCc = (params.originalCc || [])
        .map(extractEmailAddressOnly)
        .filter((e) => EMAIL_RE.test(e));

    if (primaryTarget && EMAIL_RE.test(primaryTarget) && primaryTarget !== selfAddr) {
        toSet.add(primaryTarget);
    } else {
        for (const addr of normalizedOrigTo) {
            if (addr !== selfAddr) toSet.add(addr);
        }
    }

    for (const addr of [...normalizedOrigTo, ...normalizedOrigCc]) {
        if (addr === selfAddr || toSet.has(addr)) continue;
        ccSet.add(addr);
    }

    return {
        to: Array.from(toSet),
        cc: Array.from(ccSet),
    };
}

export function isSensitiveAuthEmail(params: {
    templateName?: string | null;
    senderAddress?: string | null;
    category?: string | null;
}): boolean {
    const tpl = String(params.templateName || '').trim().toUpperCase();
    const sender = String(params.senderAddress || '').trim().toLowerCase();
    const cat = String(params.category || '').trim().toUpperCase();

    if (cat === 'AUTH_SECURITY') return true;
    if (SENSITIVE_AUTH_TEMPLATES.has(tpl)) return true;
    if (
        sender.startsWith('noreply@') ||
        sender.startsWith('no-reply@') ||
        sender.startsWith('security@')
    ) {
        return true;
    }
    return false;
}

export function redactSensitiveSubject(subject?: string | null): string {
    if (!subject) return '[AUTENTICAÇÃO/SEGURANÇA]';
    return String(subject)
        .replace(/https?:\/\/[^\s"'<>]+/gi, '[LINK REDACTADO]')
        .replace(/\b\d{4,8}\b/g, '[CÓDIGO REDACTADO]')
        .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[TOKEN REDACTADO]')
        .replace(/\b[A-Fa-f0-9]{24,}\b/g, '[TOKEN REDACTADO]')
        .slice(0, 300);
}

export function maskSensitiveEmailMetadata(params: {
    templateName?: string | null;
    senderAddress?: string | null;
    category?: string | null;
    subject?: string | null;
    metadata?: Record<string, any> | null;
}): {
    isSensitiveMasked: boolean;
    subject: string | null;
    metadata: Record<string, any> | null;
} {
    const sensitive = isSensitiveAuthEmail(params);
    if (!sensitive) {
        return {
            isSensitiveMasked: false,
            subject: params.subject ? String(params.subject).slice(0, 320) : null,
            metadata: params.metadata || null,
        };
    }

    const cleanMeta: Record<string, any> = {};
    if (params.metadata && typeof params.metadata === 'object') {
        for (const [k, v] of Object.entries(params.metadata)) {
            if (SENSITIVE_METADATA_KEYS.has(k.toLowerCase())) continue;
            if (typeof v === 'string' && /https?:\/\//i.test(v)) continue;
            cleanMeta[k] = v;
        }
    }
    cleanMeta.redacted = true;

    return {
        isSensitiveMasked: true,
        subject: redactSensitiveSubject(params.subject),
        metadata: cleanMeta,
    };
}

export function validateAttachmentPolicy(
    files: Array<{ filename: string; mimeType?: string; size: number }>,
): void {
    let totalBytes = 0;

    for (const file of files) {
        const rawName = String(file.filename || '').trim();
        if (!rawName || rawName.includes('..') || /[\\/]/.test(rawName)) {
            throw new BadRequestException(`Nome de anexo inválido: "${rawName}"`);
        }

        const ext = path.extname(rawName).toLowerCase();
        if (ext && BLOCKED_ATTACHMENT_EXTENSIONS.has(ext)) {
            throw new BadRequestException(
                `Tipo de anexo bloqueado por segurança (${ext}): "${rawName}"`,
            );
        }

        if (file.mimeType && /image\/svg\+xml|application\/x-msdownload|application\/javascript/i.test(file.mimeType)) {
            throw new BadRequestException(
                `MIME type de anexo bloqueado por segurança: "${file.mimeType}"`,
            );
        }

        const size = Number(file.size || 0);
        if (!Number.isFinite(size) || size <= 0) {
            throw new BadRequestException(`Anexo vazio inválido: "${rawName}"`);
        }
        totalBytes += size;
    }

    if (totalBytes > MAX_MAIL_ATTACHMENTS_TOTAL_BYTES) {
        throw new BadRequestException(
            'O tamanho total dos anexos excede o limite máximo permitido de 25 MB por e-mail.',
        );
    }
}

export function sanitizeAttachmentFilename(rawName?: string | null): string {
    const base = path.basename(String(rawName || 'attachment.bin')).trim();
    const cleaned = base.replace(/[^\w.\-() ]+/g, '_').slice(0, 180);
    return cleaned || 'attachment.bin';
}

export function redactMessageForApi<
    T extends {
        direction: string;
        bcc?: string[] | null;
        bodyText?: string | null;
        bodyHtml?: string | null;
        isBodyMasked?: boolean;
        subject?: string;
    },
>(
    msg: T,
    options: { canViewBcc: boolean; maskSensitive: boolean },
): T {
    const shouldMaskBody = Boolean(options.maskSensitive || msg.isBodyMasked);
    const shouldExposeBcc = Boolean(options.canViewBcc && msg.direction === 'OUTBOUND');

    return {
        ...msg,
        subject: shouldMaskBody ? redactSensitiveSubject(msg.subject) : msg.subject,
        bodyText: shouldMaskBody ? null : msg.bodyText,
        bodyHtml: shouldMaskBody ? null : msg.bodyHtml,
        isBodyMasked: shouldMaskBody,
        bcc: shouldExposeBcc ? msg.bcc || [] : [],
    };
}

export function buildSnippetFromBody(text?: string | null, html?: string | null, masked = false): string {
    if (masked) return '[Conteúdo protegido / mascarado]';
    const raw =
        String(text || '').trim() ||
        String(html || '')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<[^>]+>/g, ' ');
    return raw.replace(/\s+/g, ' ').trim().slice(0, 260);
}

export function extractBounceRecipientFromText(text?: string | null): string | null {
    if (!text) return null;
    const patterns = [
        /Final-Recipient:\s*rfc822;\s*([^\s<>]+@[^\s<>]+)/i,
        /Original-Recipient:\s*rfc822;\s*([^\s<>]+@[^\s<>]+)/i,
        /550\s+5\.1\.\d+\s*<?([^\s<>]+@[^\s<>]+)>?/i,
        /failed.*?to\s+<?([^\s<>]+@[^\s<>]+)>?/i,
    ];
    for (const re of patterns) {
        const m = text.match(re);
        if (m?.[1]) {
            const addr = extractEmailAddressOnly(m[1]);
            if (EMAIL_RE.test(addr)) return addr;
        }
    }
    return null;
}

export function escapeHtmlText(str: string): string {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
