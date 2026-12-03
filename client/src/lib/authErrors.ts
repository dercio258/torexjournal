/** Shared helpers for translating auth API failures into UI state. */

interface ApiErrorLike {
    message?: string;
    response?: {
        status?: number;
        headers?: Record<string, string | undefined>;
        data?: { message?: string | string[]; error?: string; errorRef?: string; supportEmail?: string };
    };
}

export const SUPPORT_EMAIL = 'info@torexjournal.com';

export const getErrorRef = (err: unknown): string | null => {
    const resp = (err as ApiErrorLike)?.response;
    const fromBody = resp?.data?.errorRef;
    if (typeof fromBody === 'string' && fromBody.trim()) return fromBody.trim();
    const fromHeader = resp?.headers?.['x-error-ref'];
    if (typeof fromHeader === 'string' && fromHeader.trim()) return fromHeader.trim();
    return null;
};

const TECHNICAL_UI_PATTERNS: RegExp[] = [
    /\bstatusCode\b/i,
    /\bRequest failed with status code\b/i,
    /\bThrottlerException\b/i,
    /\bToo Many Requests\b/i,
    /\bFalha na valida[çc][ãa]o\b/i,
    /\benvelope seguro\b/i,
    /\bQueryFailedError\b/i,
    /\bECONNREFUSED\b/i,
    /\bETIMEDOUT\b/i,
    /\bCannot (GET|POST|PUT|PATCH|DELETE)\s+\//i,
    /^(Bad Request|Unauthorized|Forbidden|Not Found|Internal Server Error|Service Unavailable)$/i,
];

export const sanitizeClientErrorMessage = (
    raw: unknown,
    status?: number,
    fallback: string = 'Não foi possível concluir o pedido. Tente novamente.',
    locale: 'pt' | 'en' = 'pt',
): string => {
    const text = typeof raw === 'string' ? raw.trim() : '';
    const isEn = locale === 'en';
    if (!text) return fallback;

    const looksLikeJson = text.startsWith('{') || text.startsWith('[');
    const hasTechnicalLeak = looksLikeJson || TECHNICAL_UI_PATTERNS.some((rx) => rx.test(text));
    if (hasTechnicalLeak) {
        if (status === 429 || /throttler|too many requests/i.test(text)) {
            return isEn
                ? 'Too many attempts. Wait a few moments and try again.'
                : 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
        }
        if (status === 401 || /^unauthorized$/i.test(text)) {
            return isEn
                ? 'Session expired or invalid credentials. Try again.'
                : 'Sessão expirada ou credenciais inválidas. Tente novamente.';
        }
        if (status === 403 || /^forbidden$/i.test(text)) {
            return isEn
                ? 'You do not have permission for this action.'
                : 'Não tem permissão para realizar esta ação.';
        }
        return fallback;
    }

    return text;
};

export const getApiMessage = (
    err: unknown,
    fallback: string,
    locale: 'pt' | 'en' = 'pt',
): string => {
    const resp = (err as ApiErrorLike)?.response;
    if (!resp) {
        return fallback;
    }
    const status = resp.status;
    const data = resp.data;
    const rawCandidate = Array.isArray(data?.message)
        ? data.message[0]
        : data?.message || data?.error || '';
    const cleaned = sanitizeClientErrorMessage(rawCandidate, status, fallback, locale);
    return cleaned || fallback;
};

export const isRateLimited = (err: unknown) => (err as ApiErrorLike)?.response?.status === 429;

/**
 * Seconds to wait after a 429, parsed from the backend message
 * ("... 15 segundos", "... por 5 minutos", "5 minutes"); `fallback` otherwise.
 */
export const parseRetryAfter = (message: string, fallback = 60): number => {
    const seconds = message.match(/(\d+)\s*(segundos?|seconds?)/i);
    if (seconds) return parseInt(seconds[1], 10);
    const minutes = message.match(/(\d+)\s*(minutos?|minutes?)/i);
    if (minutes) return parseInt(minutes[1], 10) * 60;
    return fallback;
};

/** Friendly messages for known registration and verification errors in PT or EN. */
export const getRegisterErrorMessage = (original: string, locale: 'pt' | 'en' = 'pt'): string => {
    const err = original?.toLowerCase() || '';
    const isDirectPolicyMessage =
        err.includes('trx-') ||
        err.includes('info@torexjournal.com') ||
        err.includes('referência') ||
        err.includes('temporár') ||
        err.includes('descartáv') ||
        err.includes('temporary') ||
        err.includes('disposable') ||
        err.includes('domínio deste e-mail') ||
        err.includes('email domain') ||
        err.includes('senha') ||
        err.includes('password') ||
        err.includes('sequência') ||
        err.includes('sequence') ||
        err.includes('caractere') ||
        err.includes('character') ||
        err.includes('contacto') ||
        err.includes('prefixo') ||
        err.includes('código') ||
        err.includes('code') ||
        err.includes('verificação') ||
        err.includes('verification') ||
        err.includes('aguarde') ||
        err.includes('wait') ||
        err.includes('tentativa') ||
        err.includes('attempt') ||
        err.includes('cloudflare') ||
        err.includes('anti-bot') ||
        err.includes('envelope') ||
        err.includes('expirou') ||
        err.includes('expirad') ||
        err.includes('expired') ||
        err.includes('já foi verificada') ||
        err.includes('already verified');

    if (locale === 'en') {
        if (err.includes('email already registered')) {
            return 'This email address is already linked to a verified account. Please sign in.';
        }
        if (err.includes('invalid or expired otp')) {
            return 'Invalid or expired verification code. Please request a new one.';
        }
        if (err.includes('otp is required')) return 'Email verification code is required.';
        if (err.includes('código invalidado por excesso de tentativas')) {
            return 'Code invalidated after too many attempts. Click "Resend code" to receive a new one.';
        }
        if (err.includes('código expirado')) {
            return 'Verification code expired. Click "Resend code" to receive a new one.';
        }
        if (err.includes('código de verificação inválido') || err.includes('código inválido')) {
            return 'Invalid verification code. Check your email and try again.';
        }
        if (err.includes('aguarde 60 segundos') || err.includes('aguarde alguns segundos')) {
            return 'Please wait a few seconds before requesting another verification code.';
        }
        if (err.includes('já foi verificada') || err.includes('already verified')) {
            return 'This account is already verified. Sign in to continue.';
        }
        if (err.includes('anti-bot') || err.includes('cloudflare') || err.includes('desafio de segurança')) {
            return 'Please complete the Cloudflare security verification and try again.';
        }
        if (err.includes('connect')) return 'Unable to reach the server. Check your connection and try again.';
        if (err.includes('validation')) return 'Invalid input. Please review the highlighted fields.';
        if (isDirectPolicyMessage && original) return original;
        if (!original) return 'Unable to complete registration. Please try again.';
        return `Unable to complete registration: ${original}`;
    }
    if (err.includes('email already registered')) {
        return 'Este endereço de e-mail já está associado a uma conta verificada. Faça login para entrar.';
    }
    if (err.includes('invalid or expired otp')) return 'Código de verificação inválido ou expirado. Tente novamente.';
    if (err.includes('otp is required')) return 'O código de verificação é obrigatório.';
    if (err.includes('connect')) return 'Falha na comunicação com o servidor. Verifique sua conexão.';
    if (err.includes('validation')) return 'Dados inválidos. Verifique as informações preenchidas.';
    if (isDirectPolicyMessage && original) return original;
    if (!original) return 'Não foi possível concluir o seu cadastro. Tente novamente.';
    return `Não foi possível concluir o seu cadastro. Detalhes: ${original}`;
};

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD_LENGTH = 8;
