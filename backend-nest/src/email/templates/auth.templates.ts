/**
 * Auth & Security Email Templates
 * Covers: OTP_CODE, WELCOME_EMAIL, LOGIN_ALERT, PASSWORD_RECOVERY, ACCOUNT_LOCKED
 */

import {
    renderActionButton,
    renderGreeting,
    renderHeading,
    renderKeyValueTable,
    renderStepList,
    renderUrlFallback,
    renderVerificationCodeBox,
} from './layout';
import { EmailTemplateDefinition, EmailTemplatePayloadMap } from './types';
import { buildAppUrl, escapeHtml, normalizeEmailLocale, sanitizeUserAgent } from './utils';

const PURPOSE_CONTEXT: Record<string, string> = {
    REGISTRATION: 'confirmar o seu e-mail e ativar sua conta',
    TWO_FACTOR: 'autorizar o acesso à sua conta',
    TWO_FACTOR_SETUP: 'ativar a autenticação em dois fatores (2FA) por e-mail',
    TWO_FACTOR_DISABLE: 'desativar a autenticação em dois fatores (2FA)',
    ACCOUNT_DELETE: 'confirmar a eliminação permanente da sua conta',
    ADMIN_LOGIN: 'entrar no painel administrativo',
    VERIFICATION: 'concluir a verificação solicitada',
};

const PURPOSE_CONTEXT_EN: Record<string, string> = {
    REGISTRATION: 'confirm your email and activate your account',
    TWO_FACTOR: 'authorize access to your account',
    TWO_FACTOR_SETUP: 'enable email two-factor authentication (2FA)',
    TWO_FACTOR_DISABLE: 'disable two-factor authentication (2FA)',
    ACCOUNT_DELETE: 'confirm the permanent deletion of your account',
    ADMIN_LOGIN: 'sign in to the admin panel',
    VERIFICATION: 'complete the requested verification',
};

export const authTemplates: {
    [K in
        | 'OTP_CODE'
        | 'WELCOME_EMAIL'
        | 'LOGIN_ALERT'
        | 'PASSWORD_RECOVERY'
        | 'ACCOUNT_LOCKED']: EmailTemplateDefinition<EmailTemplatePayloadMap[K]>;
} = {
    OTP_CODE: {
        category: '',
        tone: 'slate',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `Your verification code: ${data?.otp || ''} — Torex Journal`
                : `Seu código de acesso: ${data?.otp || ''} — Torex Journal`;
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            const ttl = data?.expiresInMinutes || 10;
            return isEn
                ? `Use code ${data?.otp || ''} within the next ${ttl} minutes.`
                : `Use o código ${data?.otp || ''} nos próximos ${ttl} minutos.`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const context = isEn
                ? PURPOSE_CONTEXT_EN[data.purpose || 'VERIFICATION'] || PURPOSE_CONTEXT_EN.VERIFICATION
                : PURPOSE_CONTEXT[data.purpose || 'VERIFICATION'] || PURPOSE_CONTEXT.VERIFICATION;
            const ttl = data.expiresInMinutes ?? 10;

            return `
                ${renderHeading(isEn ? 'Confirm your verification code' : 'Confirme o seu código de acesso')}
                ${data.userName ? renderGreeting(data.userName, resolvedLocale) : ''}
                <p class="body-p">
                    ${
                        isEn
                            ? `Use the code below to ${escapeHtml(context)} on <strong>Torex Journal</strong>:`
                            : `Use o código abaixo para ${escapeHtml(context)} no <strong>Torex Journal</strong>:`
                    }
                </p>
                ${renderVerificationCodeBox(
                    data.otp,
                    isEn ? `Valid for ${ttl} minutes · Single use` : `Válido por ${ttl} minutos · Uso único`,
                    resolvedLocale,
                )}
                <p class="muted-note">
                    ${
                        isEn
                            ? "For your security, never share this code with anyone. If you didn't request this, you can safely ignore this email — your account remains secure."
                            : 'Por segurança, nunca partilhe este código com terceiros. Se não foi você quem pediu, pode ignorar este e-mail — a sua conta continua segura.'
                    }
                </p>
            `;
        },
    },

    WELCOME_EMAIL: {
        category: '',
        tone: 'emerald',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? 'Your account is ready — Welcome to Torex Journal'
                : 'Sua conta está pronta — Bem-vindo ao Torex Journal';
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? 'Connect your broker or import your first trades in minutes.'
                : 'Conecte sua corretora ou importe seus primeiros trades em poucos minutos.';
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const dashboardUrl = buildAppUrl('/dashboard', data.dashboardUrl, resolvedLocale);

            if (isEn) {
                return `
                    ${renderHeading('Welcome to Torex Journal')}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        Great to have you with us. You now have a clear workspace to see what truly drives your trading performance — without messy spreadsheets or guesswork.
                    </p>
                    ${renderStepList('Recommended first steps', [
                        {
                            title: 'Connect your account',
                            description:
                                'Link MetaTrader 5, Deriv, or import your history from Add Trades.',
                        },
                        {
                            title: 'Set your risk rules',
                            description:
                                'Define your daily loss limit and track your discipline session by session.',
                        },
                        {
                            title: 'Uncover your best setups',
                            description:
                                'See which assets, sessions, and strategies generate your strongest edge.',
                        },
                    ])}
                    ${renderActionButton('Get started', dashboardUrl, 'emerald')}
                `;
            }

            return `
                ${renderHeading('Bem-vindo ao Torex Journal')}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    É ótimo ter você por aqui. A partir de agora você tem um espaço claro para enxergar o que realmente traz lucro no seu trading — sem planilhas soltas ou achismos.
                </p>
                ${renderStepList('Primeiros passos recomendados', [
                    {
                        title: 'Conecte a sua conta',
                        description:
                            'Ligue o seu MetaTrader 5, Deriv ou importe seu histórico em Adicionar Trades.',
                    },
                    {
                        title: 'Defina as suas regras de risco',
                        description:
                            'Estabeleça o limite de perda diário e acompanhe sua disciplina sessão a sessão.',
                    },
                    {
                        title: 'Descubra seus melhores padrões',
                        description:
                            'Veja quais ativos, horários e setups geram os melhores resultados no seu painel.',
                    },
                ])}
                ${renderActionButton('Começar agora', dashboardUrl, 'emerald')}
            `;
        },
    },

    LOGIN_ALERT: {
        category: '',
        tone: 'amber',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? 'New sign-in to your account — Torex Journal'
                : 'Novo acesso à sua conta — Torex Journal';
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `Sign-in recorded at ${data.time || 'recent time'} (${data.ip || 'IP unavailable'}).`
                : `Acesso registado em ${data.time || 'horário recente'} (${data.ip || 'IP não identificado'}).`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const securityUrl = buildAppUrl('/configuration', undefined, resolvedLocale);

            if (isEn) {
                return `
                    ${renderHeading('New sign-in to your account')}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        We noticed a new sign-in to your Torex Journal account with the details below:
                    </p>
                    ${renderKeyValueTable([
                        { label: 'Date & time', value: data.time || new Date().toLocaleString('en-US') },
                        { label: 'Device', value: sanitizeUserAgent(data.device, resolvedLocale) },
                        { label: 'IP Address', value: data.ip || 'Unavailable', mono: true },
                    ])}
                    <p class="body-p">
                        If this was you, no action is needed. If you do not recognize this sign-in, we recommend changing your password right away.
                    </p>
                    ${renderActionButton('Review security', securityUrl, 'slate')}
                `;
            }

            return `
                ${renderHeading('Novo acesso à sua conta')}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Notamos uma nova entrada na sua conta Torex Journal com os detalhes abaixo:
                </p>
                ${renderKeyValueTable([
                    { label: 'Data e hora', value: data.time || new Date().toLocaleString('pt-PT') },
                    { label: 'Dispositivo', value: sanitizeUserAgent(data.device, resolvedLocale) },
                    { label: 'Endereço IP', value: data.ip || 'Não identificado', mono: true },
                ])}
                <p class="body-p">
                    Se foi você, não precisa fazer nada. Caso não reconheça este acesso, recomendamos alterar a sua senha agora mesmo.
                </p>
                ${renderActionButton('Verificar segurança', securityUrl, 'slate')}
            `;
        },
    },

    PASSWORD_RECOVERY: {
        category: '',
        tone: 'slate',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? 'Password reset — Torex Journal'
                : 'Redefinição de senha — Torex Journal';
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            const ttl = data.expiresInMinutes ?? 15;
            return isEn
                ? `Your recovery code is ${data.code}. Valid for ${ttl} minutes.`
                : `Seu código de recuperação é ${data.code}. Válido por ${ttl} minutos.`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const ttl = data.expiresInMinutes ?? 15;
            const resetUrl = buildAppUrl(data.resetUrl || '/forgot-password', undefined, resolvedLocale);

            if (isEn) {
                return `
                    ${renderHeading('Reset your password')}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        We received a request to set a new password for your account. Use the code below or click the button to continue:
                    </p>
                    ${renderVerificationCodeBox(data.code, `Expires in ${ttl} minutes`, resolvedLocale)}
                    ${renderActionButton('Create new password', resetUrl, 'slate')}
                    ${renderUrlFallback(resetUrl, resolvedLocale)}
                    <p class="muted-note">
                        If you didn't request this change, you can safely ignore this email. Your current password will remain unchanged.
                    </p>
                `;
            }

            return `
                ${renderHeading('Redefina a sua senha')}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Recebemos um pedido para criar uma nova senha na sua conta. Use o código abaixo ou clique no botão para continuar:
                </p>
                ${renderVerificationCodeBox(data.code, `Expira em ${ttl} minutos`, resolvedLocale)}
                ${renderActionButton('Criar nova senha', resetUrl, 'slate')}
                ${renderUrlFallback(resetUrl, resolvedLocale)}
                <p class="muted-note">
                    Se não pediu esta alteração, pode ignorar este e-mail. A sua senha atual continua igual.
                </p>
            `;
        },
    },

    ACCOUNT_LOCKED: {
        category: '',
        tone: 'crimson',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? 'We temporarily protected your account — Torex Journal'
                : 'Protegemos o acesso à sua conta — Torex Journal';
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? 'Temporary lock after multiple incorrect password attempts.'
                : 'Bloqueio temporário após várias tentativas de senha incorretas.';
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const attempts = data.failedAttempts ?? 9;
            const ttl = data.expiresInMinutes ?? 15;
            const unlockUrl = buildAppUrl(data.unlockUrl || '/forgot-password', undefined, resolvedLocale);

            if (isEn) {
                return `
                    ${renderHeading('We temporarily protected your account')}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        After <strong>${attempts} consecutive failed</strong> password attempts, we temporarily paused sign-in access to protect your account data.
                    </p>
                    <p class="body-p">
                        Use the code below to unlock your account and set a new password immediately:
                    </p>
                    ${renderVerificationCodeBox(data.code, `Code valid for ${ttl} minutes`, resolvedLocale)}
                    ${renderActionButton('Unlock and reset password', unlockUrl, 'crimson')}
                    ${renderUrlFallback(unlockUrl, resolvedLocale)}
                `;
            }

            return `
                ${renderHeading('Protegemos a sua conta temporariamente')}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Após <strong>${attempts} tentativas seguidas</strong> de login com senha incorreta, pausamos o acesso por precaução para proteger os seus dados.
                </p>
                <p class="body-p">
                    Para desbloquear e definir uma nova senha na hora, utilize o código abaixo:
                </p>
                ${renderVerificationCodeBox(data.code, `Código válido por ${ttl} minutos`, resolvedLocale)}
                ${renderActionButton('Desbloquear e criar nova senha', unlockUrl, 'crimson')}
                ${renderUrlFallback(unlockUrl, resolvedLocale)}
            `;
        },
    },
};
