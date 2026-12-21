import {
    EmailTemplateName,
    EmailTemplatePayloadMap,
    EmailTemplateRegistry,
    renderEmailTemplate,
} from './index';

describe('Institutional Email Templates Registry (18 Situations)', () => {
    const samplePayloads: { [K in EmailTemplateName]: EmailTemplatePayloadMap[K] } = {
        OTP_CODE: {
            otp: '482910',
            userName: 'Carlos Silva',
            expiresInMinutes: 5,
            purpose: 'TWO_FACTOR',
        },
        WELCOME_EMAIL: {
            userName: 'Carlos Silva',
            dashboardUrl: 'https://torexjournal.com/dashboard',
        },
        LOGIN_ALERT: {
            userName: 'Carlos Silva',
            ip: '197.218.44.12',
            device: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36',
            time: '12/11/2026 09:15',
        },
        PASSWORD_RECOVERY: {
            userName: 'Carlos Silva',
            code: '739104',
            resetUrl:
                'https://torexjournal.com/forgot-password?recover=true&email=carlos%40example.com&token=abc&sig=def',
            expiresInMinutes: 15,
        },
        ACCOUNT_LOCKED: {
            userName: 'Carlos Silva',
            code: '918273',
            unlockUrl:
                'https://torexjournal.com/forgot-password?recover=true&email=carlos%40example.com&token=abc&sig=def',
            failedAttempts: 9,
            expiresInMinutes: 15,
        },
        PAYMENT_INITIATED: {
            userName: 'Carlos Silva',
            plan: 'PRO',
            amount: 1200,
            currency: 'MZN',
            method: 'mpesa',
            reference: 'TOREX2026111209001234',
        },
        CRYPTO_PAYMENT_INITIATED: {
            userName: 'Carlos Silva',
            plan: 'PRO',
            cycle: 'Mensal',
            amountUsd: 15.99,
            cryptoAmount: '15.99',
            cryptoCurrency: 'USDT.TRC20',
            displayName: 'Tether USD (TRC20)',
            network: 'TRON (TRC20)',
            walletAddress: 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE',
            reference: 'TOREX2026111209009876',
            copyWalletUrl: 'https://torexjournal.com/pay/crypto/TOREX2026111209009876?sig=abc123&copy=1',
            checkoutUrl: 'https://torexjournal.com/checkout?cryptoRef=TOREX2026111209009876',
            expiresAt: '2026-11-12T10:00:00.000Z',
        },
        PAYMENT_SUCCESS: {
            userName: 'Carlos Silva',
            plan: 'PRO',
            cycle: 'Mensal',
            amount: 1200,
            currency: 'MZN',
            reference: 'TOREX2026111209001234',
            expiryDate: '2026-12-12T09:00:00.000Z',
        },
        ADMIN_PAYMENT_RECEIVED: {
            customerName: 'Carlos Silva',
            customerEmail: 'carlos@example.com',
            plan: 'PRO',
            cycle: 'Mensal',
            amountUsd: 9.99,
            chargedAmount: 739.26,
            chargedCurrency: 'MZN',
            paymentMethod: 'mpesa',
            paymentGateway: 'epay',
            reference: 'TOREX2026111209001234',
            transactionKind: 'NEW',
            expiryDate: '2026-12-12T09:00:00.000Z',
            paidAt: '2026-11-12T09:00:00.000Z',
        },
        PAYMENT_FAILED: {
            userName: 'Carlos Silva',
            plan: 'PRO',
            reference: 'TOREX2026111209001234',
            reason: 'Saldo insuficiente na carteira móvel.',
        },
        TRIAL_WELCOME: {
            userName: 'Carlos Silva',
            plan: 'PRO',
            days: 14,
            expiryDate: '2026-11-26T09:00:00.000Z',
            dashboardUrl: 'https://torexjournal.com/dashboard',
        },
        SUBSCRIPTION_EXPIRING: {
            userName: 'Carlos Silva',
            plan: 'PRO',
            daysRemaining: 5,
            expiryDate: '2026-11-17T09:00:00.000Z',
        },
        SUBSCRIPTION_EXPIRED: {
            userName: 'Carlos Silva',
            plan: 'PRO',
            expiredAt: '2026-11-12T09:00:00.000Z',
        },
        SUBSCRIPTION_CANCELLED: {
            userName: 'Carlos Silva',
            plan: 'PRO',
            effectiveDate: '2026-11-12T09:00:00.000Z',
            reason: 'Solicitação administrativa',
        },
        REMARKETING_FOLLOWUP: {
            userName: 'Carlos Silva',
            plan: 'PRO',
        },
        MT5_STATUS: {
            userName: 'Carlos Silva',
            mt5Id: '6371945',
            broker: 'Deriv-Server',
            status: 'DISCONNECTED',
        },
        TRADE_IMPORTED: {
            userName: 'Carlos Silva',
            count: 24,
            method: 'FILE',
            profit: 412.5,
            currency: 'USD',
            wins: 16,
            losses: 8,
            accountName: 'FTMO 100k',
        },
        WEEKLY_SUMMARY: {
            userName: 'Carlos Silva',
            totalPnL: 1285.4,
            currency: 'USD',
            winRate: 68.4,
            totalTrades: 19,
            topLessons: [
                { lesson: 'Aguardar fechamento do candle de 15m na abertura de NY', count: 4 },
            ],
            period: { start: '2026-11-02', end: '2026-11-08' },
        },
        MONTHLY_SUMMARY: {
            userName: 'Carlos Silva',
            totalPnL: 3412.8,
            currency: 'USD',
            winRate: 64.5,
            totalTrades: 62,
            topLessons: [
                { lesson: 'Respeitar limite de perda diário em dias de notícia', count: 5 },
            ],
            period: { start: '2026-10-22', end: '2026-11-21' },
        },
        SYSTEM_ALERT: {
            userName: 'Carlos Silva',
            title: 'Limite Diário de Perda Atingido',
            message: 'O drawdown diário atingiu 3.1% sobre o saldo inicial da conta.',
            type: 'RISK',
        },
        GENERAL_NOTIFICATION: {
            userName: 'Carlos Silva',
            title: 'Atualização Programada de Infraestrutura',
            subtitle: 'Comunicado Técnico',
            message: 'Realizaremos manutenção preventiva no domingo às **02:00 UTC**.\nO acesso ao painel permanecerá disponível.',
            buttonLabel: 'Ver Painel',
            buttonUrl: '/dashboard',
        },
        LIFECYCLE_REENGAGEMENT: {
            userName: 'Carlos Silva',
            eyebrow: 'Reativação 7 Dias',
            headline: 'O seu terminal de trading continua à sua espera',
            message: 'Faz 7 dias desde o seu último acesso. Retome os seus registos em 2 minutos.',
            tone: 'amber',
            ctaLabel: 'Voltar ao Terminal',
            ctaUrl: '/dashboard',
            metrics: [{ label: 'Dias inativo', value: '7 dias', mono: true }],
        },
        BEHAVIORAL_TRIGGER_EMAIL: {
            userName: 'Carlos Silva',
            eyebrow: 'Atenção no Risco',
            headline: 'Proteção de disciplina após sequência de perdas',
            message: 'Registou 3 perdas consecutivas em XAUUSD. Faça uma pausa antes da próxima entrada.',
            callout: 'Sinal preventivo ativado com base no seu histórico operacional.',
            tone: 'crimson',
            ctaLabel: 'Rever Operações',
            ctaUrl: '/trades',
            metrics: [{ label: 'Sequência', value: '3 perdas', mono: true }],
        },
        FREE_TRIAL_INVITATION: {
            userName: 'Carlos Silva',
            pricingUrl: '/dashboard?plans=1',
        },
        PERSONAL_OUTREACH_EMAIL: {
            userName: 'Carlos Silva',
            senderName: 'Helidio Cossa',
            senderRole: 'Equipa Torex Journal',
            senderEmail: 'helidio@torexjournal.com',
            message:
                'Parabéns por dar um passo em direção à melhoria do seu desempenho nas negociações.\nSugiro começar importando o seu lote de negociações em Adicionar trades.',
            ctaLabel: 'Adicionar trades',
            ctaUrl: '/add-trades',
        },
    };

    const allTemplateNames = Object.keys(EmailTemplateRegistry) as EmailTemplateName[];

    it('registers all 25 institutional templates', () => {
        expect(allTemplateNames).toHaveLength(25);
    });

    it.each(allTemplateNames)(
        'renders %s with valid routes, plain-text fallback, and zero visual clutter',
        (templateName) => {
            const rendered = renderEmailTemplate(
                templateName,
                samplePayloads[templateName] as any,
            );

            expect(rendered.subject.length).toBeGreaterThan(10);
            expect(rendered.preheader.length).toBeGreaterThan(10);
            expect(rendered.html).toContain('<!DOCTYPE html>');
            expect(rendered.html).toContain('TOREX');
            expect(rendered.text.length).toBeGreaterThan(40);

            // Must never contain legacy broken routes or placeholder anchors
            expect(rendered.html).not.toContain('href="#"');
            expect(rendered.html).not.toContain('/settings"');
            expect(rendered.html).not.toContain('/subscription"');
            expect(rendered.html).not.toContain('/dashboard/dashboard');

            // Must never leak raw Markdown bold asterisks or pointer emojis
            expect(rendered.html).not.toContain('**');
            expect(rendered.subject).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
        },
    );

    it('escapes untrusted HTML payloads against XSS injection', () => {
        const rendered = renderEmailTemplate('LOGIN_ALERT', {
            userName: '<script>alert(1)</script>',
            ip: '10.0.0.1',
            device: '<img src=x onerror=alert(1)>',
            time: '12/11/2026',
        });

        expect(rendered.html).not.toContain('<script>');
        expect(rendered.html).not.toContain('<img src=x');
        expect(rendered.html).toContain('&lt;script&gt;');
    });

    it('uses exact OTP expiration minutes and USD account currency instead of hardcoded MT', () => {
        const otp5 = renderEmailTemplate('OTP_CODE', {
            otp: '112233',
            expiresInMinutes: 5,
            purpose: 'TWO_FACTOR',
        });
        expect(otp5.html).toContain('Válido por 5 minutos');

        const tradeSummary = renderEmailTemplate('TRADE_IMPORTED', {
            count: 5,
            method: 'FILE',
            profit: 250,
            currency: 'USD',
        });
        expect(tradeSummary.html).toContain('+USD 250,00');
        expect(tradeSummary.html).not.toContain('250.00 MT');
    });

    it('renders CRYPTO_PAYMENT_INITIATED with inline QR CID, wallet address, and copy wallet button', () => {
        const rendered = renderEmailTemplate('CRYPTO_PAYMENT_INITIATED', {
            userName: 'Carlos Silva',
            plan: 'PRO',
            cycle: 'Mensal',
            amountUsd: 15.99,
            cryptoAmount: '15.99',
            cryptoCurrency: 'USDT.TRC20',
            displayName: 'Tether USD (TRC20)',
            network: 'TRON (TRC20)',
            walletAddress: 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE',
            reference: 'TOREX2026111209009876',
            copyWalletUrl: 'https://torexjournal.com/pay/crypto/TOREX2026111209009876?sig=abc123&copy=1',
            checkoutUrl: 'https://torexjournal.com/checkout?cryptoRef=TOREX2026111209009876',
        });

        expect(rendered.inlineQr?.cid).toBe('crypto-payment-qr@torexjournal.com');
        expect(rendered.inlineQr?.data).toBe('TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE');
        expect(rendered.html).toContain('cid:crypto-payment-qr@torexjournal.com');
        expect(rendered.html).toContain('TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE');
        expect(rendered.html).toContain('Copiar ID da Carteira');
    });

    it('renders ADMIN_PAYMENT_RECEIVED with customer identity, USD & local totals, gateway, and /admin/finance link', () => {
        const rendered = renderEmailTemplate('ADMIN_PAYMENT_RECEIVED', {
            customerName: 'Ana Costa',
            customerEmail: 'ana@torex.test',
            plan: 'PREMIUM',
            cycle: 'Anual',
            amountUsd: 240,
            chargedAmount: 17760,
            chargedCurrency: 'MZN',
            paymentMethod: 'mpesa',
            paymentGateway: 'epay',
            reference: 'TOREX-ADM-001',
            transactionKind: 'UPGRADE',
            expiryDate: '2028-01-10T09:00:00.000Z',
            bonusDays: 90,
            paidAt: '2026-12-16T09:00:00.000Z',
        });

        expect(rendered.subject).toContain('PREMIUM');
        expect(rendered.subject).toContain('240.00 USD');
        expect(rendered.html).toContain('ana@torex.test');
        expect(rendered.html).toContain('TOREX-ADM-001');
        expect(rendered.html).toContain('MPESA (EPAY)');
        expect(rendered.html).toContain('Upgrade de plano');
        expect(rendered.html).toContain('+90 dias extras');
        expect(rendered.html).toContain('/admin/finance');
    });

    it.each(allTemplateNames)(
        'renders %s cleanly in English (locale=en) with localized URLs, English footer, and zero clutter',
        (templateName) => {
            const rendered = renderEmailTemplate(
                templateName,
                samplePayloads[templateName] as any,
                { locale: 'en' },
            );

            expect(rendered.subject.length).toBeGreaterThan(10);
            expect(rendered.preheader.length).toBeGreaterThan(10);
            expect(rendered.html).toContain('<html lang="en">');
            expect(rendered.html).toContain('Need help?');
            expect(rendered.html).toContain('Terms');
            expect(rendered.html).toContain('Privacy');
            expect(rendered.text.length).toBeGreaterThan(40);

            expect(rendered.html).not.toContain('href="#"');
            expect(rendered.html).not.toContain('/dashboard/dashboard');
            expect(rendered.html).not.toContain('**');
            expect(rendered.subject).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
        },
    );

    it('uses EN currency & date formatting and English OTP validity text when locale is en', () => {
        const otpEn = renderEmailTemplate(
            'OTP_CODE',
            {
                otp: '112233',
                expiresInMinutes: 5,
                purpose: 'TWO_FACTOR',
            },
            { locale: 'en' },
        );
        expect(otpEn.subject).toContain('Your verification code: 112233');
        expect(otpEn.html).toContain('Valid for 5 minutes');

        const tradeEn = renderEmailTemplate(
            'TRADE_IMPORTED',
            {
                count: 5,
                method: 'FILE',
                profit: 250,
                currency: 'USD',
            },
            { locale: 'en' },
        );
        expect(tradeEn.html).toContain('+USD 250.00');
        expect(tradeEn.html).toContain('https://torexjournal.com/en/trades');

        const weeklyEn = renderEmailTemplate(
            'WEEKLY_SUMMARY',
            samplePayloads.WEEKLY_SUMMARY,
            { locale: 'en' },
        );
        expect(weeklyEn.subject).toContain('Your weekly summary');
        expect(weeklyEn.html).toContain('Net P&amp;L');
    });

    it('renders visible 1-click unsubscribe footer link only when unsubscribeUrl is provided', () => {
        const withUnsubPt = renderEmailTemplate(
            'WEEKLY_SUMMARY',
            samplePayloads.WEEKLY_SUMMARY,
            {
                locale: 'pt',
                unsubscribeUrl: 'https://torexjournal.com/unsubscribe?token=abc',
            },
        );
        expect(withUnsubPt.html).toContain('https://torexjournal.com/unsubscribe?token=abc');
        expect(withUnsubPt.html).toContain('Cancelar subscrição em 1 clique');

        const withUnsubEn = renderEmailTemplate(
            'WEEKLY_SUMMARY',
            samplePayloads.WEEKLY_SUMMARY,
            {
                locale: 'en',
                unsubscribeUrl: 'https://torexjournal.com/en/unsubscribe?token=abc',
            },
        );
        expect(withUnsubEn.html).toContain('https://torexjournal.com/en/unsubscribe?token=abc');
        expect(withUnsubEn.html).toContain('Unsubscribe in 1 click');

        const withoutUnsub = renderEmailTemplate('OTP_CODE', samplePayloads.OTP_CODE, {
            locale: 'en',
        });
        expect(withoutUnsub.html).not.toContain('Unsubscribe in 1 click');
    });

    it('renders FREE_TRIAL_INVITATION persuasively in PT and EN without technical terms', () => {
        const ptInvite = renderEmailTemplate('FREE_TRIAL_INVITATION', {
            userName: 'Carlos Silva',
            pricingUrl: '/dashboard?plans=1',
        });
        expect(ptInvite.subject).toContain('Carlos');
        expect(ptInvite.html).toContain('Escolher meu plano gratuito');
        expect(ptInvite.html.toLowerCase()).not.toContain('campanha');
        expect(ptInvite.html.toLowerCase()).not.toContain('script');

        const enInvite = renderEmailTemplate(
            'FREE_TRIAL_INVITATION',
            {
                userName: 'Alex Morgan',
                pricingUrl: '/dashboard?plans=1',
            },
            { locale: 'en' },
        );
        expect(enInvite.subject).toContain('Alex');
        expect(enInvite.html).toContain('Choose my free plan');
        expect(enInvite.html).toContain('/en/dashboard?plans=1');
    });

    it('uses info@torexjournal.com in institutional footer by default and allows custom supportEmail override', () => {
        const prevMulti = process.env.MAIL_MULTI_SENDER_ENABLED;
        const prevReply = process.env.MAIL_REPLY_TO_SUPPORT;
        const prevSupport = process.env.MAIL_FROM_SUPPORT;
        delete process.env.MAIL_MULTI_SENDER_ENABLED;
        delete process.env.MAIL_REPLY_TO_SUPPORT;
        delete process.env.MAIL_FROM_SUPPORT;
        try {
            const defaultFooter = renderEmailTemplate('WELCOME_EMAIL', {
                userName: 'Carlos Silva',
            });
            expect(defaultFooter.html).toContain('mailto:info@torexjournal.com');
            expect(defaultFooter.html).not.toContain('mailto:support@torexjournal.com');

            const customFooter = renderEmailTemplate(
                'WELCOME_EMAIL',
                { userName: 'Carlos Silva' },
                { supportEmail: 'support@torexjournal.com' },
            );
            expect(customFooter.html).toContain('mailto:support@torexjournal.com');
        } finally {
            if (prevMulti !== undefined) process.env.MAIL_MULTI_SENDER_ENABLED = prevMulti;
            if (prevReply !== undefined) process.env.MAIL_REPLY_TO_SUPPORT = prevReply;
            if (prevSupport !== undefined) process.env.MAIL_FROM_SUPPORT = prevSupport;
        }
    });
});
