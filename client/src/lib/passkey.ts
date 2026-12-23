import {
    browserSupportsWebAuthn,
    startAuthentication,
    startRegistration,
} from '@simplewebauthn/browser';
import api from '../api';
import { getApiMessage } from './authErrors';

export interface PasskeyItem {
    id: string;
    name: string;
    deviceType: string | null;
    backedUp: boolean;
    transports: string[];
    lastUsedAt: string | null;
    createdAt: string | null;
}

export function isPasskeySupported(): boolean {
    try {
        return typeof window !== 'undefined' && browserSupportsWebAuthn();
    } catch {
        return false;
    }
}

export function getPasskeyErrorMessage(err: unknown, locale: 'pt' | 'en' = 'pt'): string {
    const isEn = locale === 'en';
    const e = err as { name?: string; message?: string; response?: unknown };
    const name = e?.name || '';

    if (name === 'NotAllowedError') {
        return isEn
            ? 'Passkey verification was cancelled or timed out.'
            : 'A verificação por Passkey foi cancelada ou expirou.';
    }
    if (name === 'InvalidStateError') {
        return isEn
            ? 'A Passkey is already registered on this device.'
            : 'Já existe uma Passkey registada neste dispositivo.';
    }
    if (name === 'SecurityError') {
        return isEn
            ? 'Passkeys require a valid HTTPS domain matching this site.'
            : 'As Passkeys requerem um domínio HTTPS válido correspondente a este site.';
    }
    if (name === 'NotSupportedError') {
        return isEn
            ? 'This browser or device does not support Passkeys.'
            : 'Este navegador ou dispositivo não suporta Passkeys.';
    }

    if (e?.response) {
        return getApiMessage(
            err,
            isEn
                ? 'Unable to complete Passkey authentication.'
                : 'Não foi possível concluir a autenticação com Passkey.',
            locale,
        );
    }

    return isEn
        ? 'Unable to complete Passkey operation. Please try again.'
        : 'Não foi possível concluir a operação com Passkey. Tente novamente.';
}

export async function listPasskeys(): Promise<PasskeyItem[]> {
    const res = await api.get('/auth/passkey');
    return Array.isArray(res.data?.passkeys) ? res.data.passkeys : [];
}

export async function registerNewPasskey(name?: string): Promise<PasskeyItem> {
    const optRes = await api.post('/auth/passkey/register/options');
    const optionsJSON = optRes.data?.options;
    const credential = await startRegistration({ optionsJSON });
    const verifyRes = await api.post('/auth/passkey/register/verify', {
        response: credential,
        ...(name?.trim() ? { name: name.trim() } : {}),
    });
    return verifyRes.data?.passkey;
}

export async function deletePasskey(id: string): Promise<void> {
    await api.delete(`/auth/passkey/${encodeURIComponent(id)}`);
}

export async function authenticateWithPasskey(email?: string): Promise<any> {
    const trimmedEmail = (email || '').trim();
    const optRes = await api.post(
        '/auth/passkey/login/options',
        trimmedEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
            ? { email: trimmedEmail }
            : {},
    );
    const challengeId = optRes.data?.challengeId;
    const optionsJSON = optRes.data?.options;
    const assertion = await startAuthentication({ optionsJSON });
    const verifyRes = await api.post('/auth/passkey/login/verify', {
        challengeId,
        response: assertion,
    });
    return verifyRes.data;
}
