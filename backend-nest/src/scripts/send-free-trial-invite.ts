import * as nodemailer from 'nodemailer';
import { AppDataSource } from '../data-source';
import { UserEntity } from '../users/user.entity';
import { Subscription, SubscriptionStatus } from '../payment/subscription.entity';
import { normalizeEmailLocale, renderEmailTemplate } from '../email/templates';
import {
    buildListUnsubscribeHeaders,
    isUserSuppressedForChannel,
    signUnsubscribeToken,
} from '../email/email-deliverability.util';
import { getEmailUnsubscribeSecret } from '../common/security/security.config';

function parseBoolEnv(value: string | undefined, fallback: boolean): boolean {
    if (value === undefined || value === '') return fallback;
    const normalized = String(value).trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
    return fallback;
}

function createScriptTransporter() {
    const host =
        process.env.MAIL_MARKETING_HOST ||
        process.env.MAIL_HOST ||
        process.env.SMTP_HOST ||
        'mail.ratixpay.co.mz';
    const port =
        Number(
            process.env.MAIL_MARKETING_PORT ||
                process.env.MAIL_PORT ||
                process.env.SMTP_PORT ||
                587,
        ) || 587;
    const secure = parseBoolEnv(
        process.env.MAIL_MARKETING_SECURE ?? process.env.SMTP_SECURE ?? process.env.MAIL_SECURE,
        port === 465,
    );
    const user =
        process.env.MAIL_MARKETING_USER ||
        process.env.MAIL_USER ||
        process.env.Email_notification;
    const pass =
        process.env.MAIL_MARKETING_PASS ||
        process.env.MAIL_PASS ||
        process.env.Email_notification_pass;
    const fromEmail =
        process.env.MAIL_MARKETING_FROM ||
        process.env.MAIL_FALLBACK_FROM ||
        process.env.MAIL_FROM ||
        process.env.EMAIL_FROM ||
        user ||
        'info@torexjournal.com';

    const transporter = nodemailer.createTransport({
        pool: true,
        maxConnections: 3,
        maxMessages: 100,
        host,
        port,
        secure,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
        auth: user && pass ? { user, pass } : undefined,
        tls: {
            rejectUnauthorized: parseBoolEnv(process.env.SMTP_TLS_REJECT_UNAUTHORIZED, true),
        },
    });

    return { transporter, fromEmail };
}

async function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
    const args = process.argv.slice(2);
    const shouldSend = args.includes('--send');
    const forceResend = args.includes('--force');
    const limitArg = args.find((a) => a.startsWith('--limit='));
    const limit = limitArg ? Math.max(1, Number(limitArg.split('=')[1]) || 0) : 0;
    const emailArg = args.find((a) => a.startsWith('--email='));
    const targetEmailFilter = emailArg ? emailArg.split('=')[1]?.trim().toLowerCase() : '';

    console.log(
        `[Torex Trial Invite] Mode=${shouldSend ? 'SEND' : 'DRY-RUN'}${forceResend ? ' (FORCE)' : ''}${limit ? ` limit=${limit}` : ''}`,
    );

    await AppDataSource.initialize();

    try {
        const userRepo = AppDataSource.getRepository(UserEntity);
        const subRepo = AppDataSource.getRepository(Subscription);

        const [users, allSubs] = await Promise.all([
            userRepo.find({
                where: { isBlocked: false },
                order: { createdAt: 'DESC' },
            }),
            subRepo.find({
                select: ['id', 'userId', 'status', 'paymentMethod', 'paymentReference', 'currentPeriodEnd'],
            }),
        ]);

        const nowMs = Date.now();
        const activeUserIds = new Set<string>();
        const trialUsedUserIds = new Set<string>();

        for (const sub of allSubs) {
            if (!sub.userId) continue;
            const endMs = sub.currentPeriodEnd
                ? new Date(sub.currentPeriodEnd).getTime()
                : Number.MAX_SAFE_INTEGER;
            if (sub.status === SubscriptionStatus.ACTIVE && endMs > nowMs) {
                activeUserIds.add(sub.userId);
            }
            const isTrialSub =
                String(sub.paymentMethod || '').toUpperCase() === 'TRIAL' ||
                String(sub.paymentReference || '').toUpperCase().startsWith('TRIAL_');
            if (isTrialSub) {
                trialUsedUserIds.add(sub.userId);
            }
        }

        let eligible = users.filter((u) => {
            if (!u.email || !u.email.includes('@')) return false;
            if (targetEmailFilter && u.email.trim().toLowerCase() !== targetEmailFilter) {
                return false;
            }
            if (u.hasUsedTrial) return false;
            if (activeUserIds.has(u.id)) return false;
            if (trialUsedUserIds.has(u.id)) return false;

            const prefs = (u.notificationPreferences || {}) as Record<string, any>;
            if (isUserSuppressedForChannel(prefs, 'marketing') || prefs.system === false) {
                return false;
            }
            if (!forceResend && prefs.freeTrialInviteSent) {
                return false;
            }
            return true;
        });

        if (limit > 0) {
            eligible = eligible.slice(0, limit);
        }

        console.log(
            `[Torex Trial Invite] Total non-blocked users=${users.length} | Eligible without active plan & never had trial=${eligible.length}`,
        );

        if (eligible.length === 0) {
            return;
        }

        const unsubSecret = getEmailUnsubscribeSecret();
        const frontendBase = (
            process.env.FRONTEND_URL ||
            process.env.BASE_URL ||
            'https://torexjournal.com'
        )
            .trim()
            .replace(/\/+$/, '');

        if (!shouldSend) {
            for (const u of eligible.slice(0, 15)) {
                const locale = normalizeEmailLocale(u.preferredLocale);
                const rendered = renderEmailTemplate(
                    'FREE_TRIAL_INVITATION',
                    {
                        userName: u.name || u.username || undefined,
                        pricingUrl: '/dashboard?plans=1',
                    },
                    { locale },
                );
                console.log(
                    `  [DRY] ${u.email} (${locale}) -> subject="${rendered.subject}" | preheader="${rendered.preheader}"`,
                );
            }
            if (eligible.length > 15) {
                console.log(`  ... and ${eligible.length - 15} more recipient(s).`);
            }
            console.log('[Torex Trial Invite] Pass --send (or npm run trial:invite:send) to dispatch.');
            return;
        }

        const { transporter, fromEmail } = createScriptTransporter();
        let sentCount = 0;
        let failCount = 0;

        try {
            for (const u of eligible) {
                const locale = normalizeEmailLocale(u.preferredLocale);
                const token = signUnsubscribeToken(
                    {
                        email: u.email,
                        userId: u.id,
                        category: 'marketing',
                        locale,
                    },
                    unsubSecret,
                );
                const unsubscribeUrl =
                    locale === 'en'
                        ? `${frontendBase}/en/unsubscribe?token=${encodeURIComponent(token)}`
                        : `${frontendBase}/unsubscribe?token=${encodeURIComponent(token)}`;
                const listHeaders = buildListUnsubscribeHeaders(unsubscribeUrl);

                const rendered = renderEmailTemplate(
                    'FREE_TRIAL_INVITATION',
                    {
                        userName: u.name || u.username || undefined,
                        pricingUrl: '/dashboard?plans=1',
                    },
                    { locale, unsubscribeUrl },
                );

                try {
                    await transporter.sendMail({
                        from: fromEmail,
                        to: u.email,
                        subject: rendered.subject,
                        text: rendered.text,
                        html: rendered.html,
                        headers: listHeaders,
                    });

                    u.notificationPreferences = {
                        ...(u.notificationPreferences || {}),
                        freeTrialInviteSent: true,
                    };
                    await userRepo.save(u);
                    sentCount++;
                    console.log(`  [SENT ${sentCount}/${eligible.length}] ${u.email} (${locale})`);
                } catch (err: any) {
                    failCount++;
                    console.error(`  [FAILED] ${u.email}: ${err?.message || err}`);
                }

                await sleep(250);
            }
        } finally {
            transporter.close();
        }

        console.log(`[Torex Trial Invite] Done. Sent=${sentCount}, Failed=${failCount}`);
    } finally {
        await AppDataSource.destroy();
    }
}

main().catch((err) => {
    console.error('[Torex Trial Invite] Fatal error:', err);
    process.exit(1);
});
