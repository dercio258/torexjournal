import { PassportStrategy } from '@nestjs/passport';
import { Strategy, VerifyCallback } from 'passport-google-oauth20';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const PLACEHOLDER_VALUES = new Set([
    'dummy_google_client_id',
    'dummy_google_secret',
    'change_me',
    'your_client_id',
    'your_client_secret',
]);

function readGoogleEnv(configService: ConfigService | undefined, keys: string[]): string {
    for (const key of keys) {
        const value = (configService?.get<string>(key) ?? process.env[key] ?? '').trim();
        if (value) return value;
    }
    return '';
}

function isRealValue(value: string): boolean {
    if (!value) return false;
    const normalized = value.trim().toLowerCase();
    if (PLACEHOLDER_VALUES.has(normalized)) return false;
    if (normalized.startsWith('dummy_') || normalized.startsWith('change_me')) return false;
    return true;
}

export function isGoogleOAuthConfigured(configService?: ConfigService): boolean {
    const clientId = readGoogleEnv(configService, ['GOOGLE_CLIENT_ID', 'id_client_google']);
    const clientSecret = readGoogleEnv(configService, ['GOOGLE_CLIENT_SECRET', 'secret_key_google']);
    return isRealValue(clientId) && isRealValue(clientSecret);
}

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
    constructor(private configService: ConfigService) {
        const baseUrl = (configService.get<string>('BASE_URL') || '').trim().replace(/\/+$/, '');
        const defaultCallback = baseUrl
            ? `${baseUrl}/api/auth/google/callback`
            : 'http://localhost:3000/api/auth/google/callback';

        super({
            clientID:
                readGoogleEnv(configService, ['GOOGLE_CLIENT_ID', 'id_client_google']) ||
                'dummy_google_client_id',
            clientSecret:
                readGoogleEnv(configService, ['GOOGLE_CLIENT_SECRET', 'secret_key_google']) ||
                'dummy_google_secret',
            callbackURL: configService.get<string>('GOOGLE_CALLBACK_URL') || defaultCallback,
            scope: ['email', 'profile'],
        });
    }

    async validate(
        accessToken: string,
        _refreshToken: string,
        profile: any,
        done: VerifyCallback,
    ): Promise<any> {
        const { name, emails, photos, id, _json } = profile || {};
        const primaryEmailObj = emails?.[0];
        const email = primaryEmailObj?.value ? String(primaryEmailObj.value).trim().toLowerCase() : null;
        const emailVerified =
            typeof _json?.email_verified === 'boolean'
                ? _json.email_verified
                : typeof primaryEmailObj?.verified === 'boolean'
                  ? primaryEmailObj.verified
                  : false;

        const user = {
            googleId: id,
            email,
            emailVerified,
            name: [name?.givenName, name?.familyName].filter(Boolean).join(' ') || undefined,
            firstName: name?.givenName,
            lastName: name?.familyName,
            avatarUrl: photos?.[0]?.value,
            picture: photos?.[0]?.value,
            accessToken,
        };
        done(null, user);
    }
}
