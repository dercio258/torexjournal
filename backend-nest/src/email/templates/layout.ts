/**
 * Editorial Email Layout & Composable UI Primitives
 * Aesthetic: Stripe / Linear / Wise inspired — breathable spacing, clean hairlines, zero pill/badge clutter.
 */

import { EmailAccentTone, EmailLocale } from './types';
import { buildAppUrl, escapeHtml, normalizeEmailLocale } from './utils';
import {
    resolveFallbackSender,
    resolveSupportContactEmail,
} from '../email-sender-identity.util';

export const TOREX_LOGO_URL =
    'https://pub-354475384fd04c1e8c075e14e17ed14d.r2.dev/produtos/originals/1790957899791_0521d2dc46a60392_touro_design_1.jpeg';

const ACCENT_COLORS: Record<
    EmailAccentTone,
    { bar: string; text: string; buttonBg: string; softBg: string }
> = {
    slate: {
        bar: '#111827',
        text: '#4B5563',
        buttonBg: '#111827',
        softBg: '#F9FAFB',
    },
    emerald: {
        bar: '#059669',
        text: '#047857',
        buttonBg: '#059669',
        softBg: '#F4FBF8',
    },
    amber: {
        bar: '#D97706',
        text: '#B45309',
        buttonBg: '#111827',
        softBg: '#FFFCF5',
    },
    crimson: {
        bar: '#DC2626',
        text: '#B91C1C',
        buttonBg: '#DC2626',
        softBg: '#FEF7F7',
    },
    blue: {
        bar: '#2563EB',
        text: '#1D4ED8',
        buttonBg: '#111827',
        softBg: '#F7FAFF',
    },
};

export interface InstitutionalLayoutOptions {
    category: string;
    preheader?: string;
    tone?: EmailAccentTone;
    contentHtml: string;
    footerNote?: string;
    locale?: EmailLocale;
    unsubscribeUrl?: string;
    supportEmail?: string;
}

/**
 * Plain-text editorial micro-label (no pill badge, no border box, no ALL-CAPS noise).
 */
export function renderStatusEyebrow(label: string, tone: EmailAccentTone = 'slate'): string {
    if (!label || !label.trim()) return '';
    const palette = ACCENT_COLORS[tone] || ACCENT_COLORS.slate;
    return `
        <p style="margin: 0 0 10px 0; font-size: 12px; font-weight: 600; color: ${palette.text}; line-height: 1.4;">
            ${escapeHtml(label)}
        </p>
    `;
}

export function renderHeading(title: string): string {
    return `<h1 class="h1-title">${escapeHtml(title)}</h1>`;
}

export function renderGreeting(userName?: string, locale: EmailLocale = 'pt'): string {
    const cleanName = userName ? userName.trim() : '';
    const firstName = cleanName ? escapeHtml(cleanName.split(/\s+/)[0] || cleanName) : '';
    if (normalizeEmailLocale(locale) === 'en') {
        return firstName
            ? `<p class="body-p">Hi <strong>${firstName}</strong>,</p>`
            : `<p class="body-p">Hi,</p>`;
    }
    return firstName
        ? `<p class="body-p">Olá <strong>${firstName}</strong>,</p>`
        : `<p class="body-p">Olá,</p>`;
}

export interface KeyValueRow {
    label: string;
    value: string;
    mono?: boolean;
    tone?: 'default' | 'positive' | 'negative' | 'warning' | 'muted';
}

export function renderKeyValueTable(rows: KeyValueRow[]): string {
    const validRows = rows.filter((r) => r.value !== undefined && r.value !== null && r.value !== '');
    if (validRows.length === 0) return '';

    const valueColor = (tone?: KeyValueRow['tone']) => {
        switch (tone) {
            case 'positive':
                return '#047857';
            case 'negative':
                return '#B91C1C';
            case 'warning':
                return '#B45309';
            case 'muted':
                return '#6B7280';
            default:
                return '#111827';
        }
    };

    const renderedRows = validRows
        .map((row, idx) => {
            const borderTop = idx > 0 ? 'border-top: 1px solid #F1F5F9;' : '';
            const fontFamily = row.mono
                ? "font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;"
                : '';
            return `
                <tr>
                    <td style="padding: 12px 0; ${borderTop} color: #6B7280; font-size: 13px; font-weight: 500; vertical-align: middle; width: 42%;">
                        ${escapeHtml(row.label)}
                    </td>
                    <td style="padding: 12px 0; ${borderTop} text-align: right; color: ${valueColor(row.tone)}; font-size: 14px; font-weight: 600; ${fontFamily} vertical-align: middle;">
                        ${escapeHtml(row.value)}
                    </td>
                </tr>
            `;
        })
        .join('');

    return `
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin: 24px 0; border-top: 1px solid #E5E7EB; border-bottom: 1px solid #E5E7EB;">
            ${renderedRows}
        </table>
    `;
}

export function renderVerificationCodeBox(
    code: string,
    validityNote?: string,
    locale: EmailLocale = 'pt',
): string {
    const label =
        normalizeEmailLocale(locale) === 'en'
            ? 'Your verification code'
            : 'Seu código de verificação';
    return `
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin: 24px 0;">
            <tr>
                <td align="center" style="background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 10px; padding: 24px 20px;">
                    <div style="font-size: 12px; font-weight: 600; color: #6B7280; margin-bottom: 10px;">
                        ${label}
                    </div>
                    <div style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #111827; line-height: 1.2;">
                        ${escapeHtml(code)}
                    </div>
                    ${
                        validityNote
                            ? `<div style="margin-top: 12px; font-size: 12px; color: #6B7280;">${escapeHtml(validityNote)}</div>`
                            : ''
                    }
                </td>
            </tr>
        </table>
    `;
}

export interface MetricItem {
    label: string;
    value: string;
    tone?: 'default' | 'positive' | 'negative';
}

export function renderMetricStrip(metrics: MetricItem[]): string {
    if (!metrics.length) return '';
    const widthPct = Math.floor(100 / metrics.length);

    const cells = metrics
        .map((m, idx) => {
            const borderLeft = idx > 0 ? 'border-left: 1px solid #F1F5F9; padding-left: 18px;' : '';
            const color =
                m.tone === 'positive' ? '#059669' : m.tone === 'negative' ? '#DC2626' : '#111827';
            return `
                <td width="${widthPct}%" style="padding: 16px 12px 16px 0; ${borderLeft} text-align: left; vertical-align: top;">
                    <div style="font-size: 12px; font-weight: 500; color: #6B7280; margin-bottom: 6px;">
                        ${escapeHtml(m.label)}
                    </div>
                    <div style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 20px; font-weight: 700; color: ${color}; line-height: 1.2;">
                        ${escapeHtml(m.value)}
                    </div>
                </td>
            `;
        })
        .join('');

    return `
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin: 24px 0; border-top: 1px solid #E5E7EB; border-bottom: 1px solid #E5E7EB;">
            <tr>
                ${cells}
            </tr>
        </table>
    `;
}

export function renderCalloutBox(
    text: string,
    tone: EmailAccentTone = 'slate',
    title?: string,
): string {
    const palette = ACCENT_COLORS[tone] || ACCENT_COLORS.slate;
    return `
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin: 22px 0;">
            <tr>
                <td style="background-color: ${palette.softBg}; border-left: 3px solid ${palette.bar}; border-radius: 6px; padding: 14px 18px;">
                    ${
                        title
                            ? `<div style="font-size: 13px; font-weight: 700; color: #111827; margin-bottom: 5px;">${escapeHtml(title)}</div>`
                            : ''
                    }
                    <div style="font-size: 14px; line-height: 1.6; color: #374151;">
                        ${escapeHtml(text)}
                    </div>
                </td>
            </tr>
        </table>
    `;
}

export interface StepItem {
    title: string;
    description: string;
}

export function renderStepList(heading: string, steps: StepItem[]): string {
    if (!steps.length) return '';
    const rows = steps
        .map((step, index) => {
            const num = String(index + 1);
            const borderTop = index > 0 ? 'border-top: 1px solid #F3F4F6;' : '';
            return `
                <tr>
                    <td style="padding: 12px 12px 12px 0; ${borderTop} width: 22px; vertical-align: top; font-size: 13px; font-weight: 700; color: #059669;">
                        ${num}.
                    </td>
                    <td style="padding: 12px 0; ${borderTop} vertical-align: top; font-size: 14px; line-height: 1.58; color: #374151;">
                        <strong style="color: #111827;">${escapeHtml(step.title)}:</strong> ${escapeHtml(step.description)}
                    </td>
                </tr>
            `;
        })
        .join('');

    return `
        <div style="margin: 24px 0 8px 0;">
            <div style="font-size: 14px; font-weight: 700; color: #111827; margin-bottom: 8px;">
                ${escapeHtml(heading)}
            </div>
            <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="border-top: 1px solid #F3F4F6; border-bottom: 1px solid #F3F4F6;">
                ${rows}
            </table>
        </div>
    `;
}

export function renderActionButton(
    label: string,
    url: string,
    tone: EmailAccentTone = 'slate',
): string {
    const palette = ACCENT_COLORS[tone] || ACCENT_COLORS.slate;
    const bg = palette.buttonBg;
    const safeUrl = escapeHtml(url);
    return `
        <table cellpadding="0" cellspacing="0" role="presentation" style="margin: 26px 0 8px 0;">
            <tr>
                <td align="left" style="border-radius: 8px; background-color: ${bg};">
                    <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 13px 26px; font-size: 14px; font-weight: 600; color: #FFFFFF; text-decoration: none; border-radius: 8px;">
                        ${escapeHtml(label)}
                    </a>
                </td>
            </tr>
        </table>
    `;
}

export function renderUrlFallback(url: string, locale: EmailLocale = 'pt'): string {
    const safeUrl = escapeHtml(url);
    const label =
        normalizeEmailLocale(locale) === 'en'
            ? "If the button doesn't open, copy and paste this link into your browser:"
            : 'Se o botão não abrir, copie e cole este link no navegador:';
    return `
        <p style="margin: 18px 0 0 0; font-size: 12px; line-height: 1.55; color: #6B7280; word-break: break-all;">
            ${label}<br>
            <a href="${safeUrl}" style="color: #111827; text-decoration: underline;">${safeUrl}</a>
        </p>
    `;
}

export function renderInstitutionalLayout(options: InstitutionalLayoutOptions): string {
    const locale = normalizeEmailLocale(options.locale);
    const isEn = locale === 'en';
    const preheaderText = escapeHtml(options.preheader || '');
    const dashboardUrl = escapeHtml(buildAppUrl('/dashboard', undefined, locale));
    const termsUrl = escapeHtml(buildAppUrl('/terms', undefined, locale));
    const privacyUrl = escapeHtml(buildAppUrl('/privacy', undefined, locale));
    const safeUnsubUrl = options.unsubscribeUrl ? escapeHtml(options.unsubscribeUrl) : '';
    const safeSupportEmail = escapeHtml(options.supportEmail || resolveSupportContactEmail());
    const currentYear = new Date().getFullYear();

    // Hidden preheader whitespace padding prevents email clients from pulling body HTML into inbox snippet
    const preheaderPadding = '&zwnj;&nbsp;'.repeat(45);

    return `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'pt'}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="x-apple-disable-message-reformatting">
    <meta name="color-scheme" content="light">
    <meta name="supported-color-schemes" content="light">
    <title>Torex Journal</title>
    <!--[if mso]>
    <style type="text/css">
        table {border-collapse: collapse; border-spacing: 0; margin: 0;}
        div, td {padding: 0;}
        div {margin: 0 !important;}
    </style>
    <![endif]-->
    <style>
        body {
            margin: 0 !important;
            padding: 0 !important;
            background-color: #F6F7F9 !important;
            font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
            color: #111827;
        }
        table {
            border-spacing: 0;
            border-collapse: collapse;
        }
        img {
            border: 0;
            line-height: 100%;
            outline: none;
            text-decoration: none;
        }
        .wrapper-table {
            width: 100% !important;
            background-color: #F6F7F9;
            margin: 0;
            padding: 36px 16px;
        }
        .container-card {
            max-width: 580px;
            width: 100%;
            margin: 0 auto;
            background-color: #FFFFFF;
            border: 1px solid #E5E7EB;
            border-radius: 12px;
            overflow: hidden;
        }
        .header-cell {
            padding: 28px 44px 20px 44px;
            background-color: #FFFFFF;
            border-bottom: 1px solid #F1F5F9;
        }
        .content-cell {
            padding: 32px 44px 40px 44px;
            color: #374151;
            font-size: 15px;
            line-height: 1.65;
        }
        .h1-title {
            margin: 0 0 18px 0;
            color: #111827;
            font-size: 22px;
            font-weight: 700;
            line-height: 1.32;
            letter-spacing: -0.02em;
        }
        .body-p {
            margin: 0 0 16px 0;
            color: #374151;
            font-size: 15px;
            line-height: 1.65;
        }
        .body-p strong, .body-p b {
            color: #111827;
            font-weight: 600;
        }
        .muted-note {
            margin: 20px 0 0 0;
            color: #6B7280;
            font-size: 13px;
            line-height: 1.55;
        }
        .footer-cell {
            background-color: #FFFFFF;
            padding: 22px 44px 30px 44px;
            border-top: 1px solid #F1F5F9;
            font-size: 12px;
            color: #6B7280;
        }
        .footer-nav a {
            color: #4B5563;
            text-decoration: none;
            font-size: 12px;
            font-weight: 500;
        }
        @media screen and (max-width: 600px) {
            .wrapper-table {
                padding: 16px 10px !important;
            }
            .header-cell {
                padding: 22px 22px 16px 22px !important;
            }
            .content-cell {
                padding: 24px 22px 28px 22px !important;
            }
            .footer-cell {
                padding: 20px 22px 24px 22px !important;
            }
            .h1-title {
                font-size: 20px !important;
            }
        }
    </style>
</head>
<body>
    <div class="preheader" style="display: none; max-height: 0; max-width: 0; opacity: 0; overflow: hidden; mso-hide: all; visibility: hidden; font-size: 1px; line-height: 1px; color: #F6F7F9;">
        ${preheaderText}${preheaderPadding}
    </div>
    <table class="wrapper-table" width="100%" cellpadding="0" cellspacing="0" role="presentation">
        <tr>
            <td align="center">
                <table class="container-card" width="580" cellpadding="0" cellspacing="0" role="presentation">
                    <!-- CLEAN HEADER (BRAND ONLY) -->
                    <tr>
                        <td class="header-cell">
                            <table cellpadding="0" cellspacing="0" role="presentation">
                                <tr>
                                    <td style="vertical-align: middle; padding-right: 10px;">
                                        <img src="${TOREX_LOGO_URL}" alt="Torex Journal" width="26" height="26" style="display: block; width: 26px; height: 26px; border-radius: 6px; object-fit: contain;">
                                    </td>
                                    <td style="vertical-align: middle;">
                                        <span style="font-size: 14px; font-weight: 800; letter-spacing: 0.8px; color: #111827;">
                                            TOREX <span style="color: #059669;">JOURNAL</span>
                                        </span>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- BODY -->
                    <tr>
                        <td class="content-cell">
                            ${options.contentHtml}
                        </td>
                    </tr>

                    <!-- HUMANIZED FOOTER -->
                    <tr>
                        <td class="footer-cell">
                            ${
                                options.footerNote
                                    ? `<div style="margin-bottom: 12px; color: #4B5563; line-height: 1.55;">${escapeHtml(options.footerNote)}</div>`
                                    : ''
                            }
                            <div style="margin-bottom: 12px; color: #6B7280; line-height: 1.55;">
                                ${
                                    isEn
                                        ? `Need help? Simply reply to this email or write to <a href="mailto:${safeSupportEmail}" style="color: #111827; text-decoration: underline;">${safeSupportEmail}</a>.`
                                        : `Precisa de ajuda? Basta responder a este e-mail ou escrever para <a href="mailto:${safeSupportEmail}" style="color: #111827; text-decoration: underline;">${safeSupportEmail}</a>.`
                                }
                            </div>
                            <div class="footer-nav" style="margin-bottom: 10px;">
                                <a href="${dashboardUrl}">${isEn ? 'Dashboard' : 'Painel'}</a>
                                <span style="color: #D1D5DB; margin: 0 8px;">&middot;</span>
                                <a href="${termsUrl}">${isEn ? 'Terms' : 'Termos'}</a>
                                <span style="color: #D1D5DB; margin: 0 8px;">&middot;</span>
                                <a href="${privacyUrl}">${isEn ? 'Privacy' : 'Privacidade'}</a>
                            </div>
                            ${
                                safeUnsubUrl
                                    ? `<div style="margin-bottom: 10px; color: #9CA3AF; font-size: 11px; line-height: 1.5;">
                                        ${
                                            isEn
                                                ? `Prefer not to receive these emails? <a href="${safeUnsubUrl}" style="color: #4B5563; text-decoration: underline;">Unsubscribe in 1 click</a>.`
                                                : `Prefere não receber estes e-mails? <a href="${safeUnsubUrl}" style="color: #4B5563; text-decoration: underline;">Cancelar subscrição em 1 clique</a>.`
                                        }
                                    </div>`
                                    : ''
                            }
                            <div style="color: #9CA3AF; font-size: 11px;">
                                &copy; ${currentYear} Torex Journal
                            </div>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>`;
}

/**
 * Backward-compatible BASE_LAYOUT wrapper used by raw fallback messages.
 */
export const BASE_LAYOUT = (content: string, footerExtra: string = ''): string =>
    renderInstitutionalLayout({
        category: '',
        contentHtml: content,
        footerNote: footerExtra || undefined,
    });

export interface PersonalLetterLayoutOptions {
    preheader?: string;
    contentHtml: string;
    senderName: string;
    senderRole?: string;
    senderEmail: string;
    locale?: EmailLocale;
    unsubscribeUrl?: string;
}

/**
 * Minimalist 1-to-1 personal letter layout designed for Gmail Primary Inbox.
 * No promotional header banner, natural human typography, direct reply signature.
 */
export function renderPersonalLetterLayout(options: PersonalLetterLayoutOptions): string {
    const locale = normalizeEmailLocale(options.locale);
    const isEn = locale === 'en';
    const preheaderText = escapeHtml(options.preheader || '');
    const preheaderPadding = '&zwnj;&nbsp;'.repeat(40);
    const safeSenderName = escapeHtml(options.senderName || 'Torex Journal');
    const safeSenderFirstName = escapeHtml(
        String(options.senderName || 'Torex').trim().split(/\s+/)[0] || 'Torex',
    );
    const safeSenderRole = escapeHtml(
        options.senderRole || (isEn ? 'Torex Journal Team' : 'Equipa Torex Journal'),
    );
    const safeSenderEmail = escapeHtml(
        options.senderEmail || resolveFallbackSender().address,
    );
    const safeUnsubUrl = options.unsubscribeUrl ? escapeHtml(options.unsubscribeUrl) : '';

    return `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'pt'}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="color-scheme" content="light">
    <meta name="supported-color-schemes" content="light">
    <title>${safeSenderName} — Torex Journal</title>
    <style>
        body {
            margin: 0 !important;
            padding: 0 !important;
            background-color: #FFFFFF !important;
            font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            -webkit-font-smoothing: antialiased;
            color: #1F2937;
        }
        .body-p {
            margin: 0 0 15px 0;
            font-size: 15px;
            line-height: 1.65;
            color: #1F2937;
        }
        .body-p strong, .body-p b {
            color: #111827;
            font-weight: 600;
        }
        a {
            color: #047857;
        }
        @media screen and (max-width: 600px) {
            .letter-wrap {
                padding: 20px 18px !important;
            }
        }
    </style>
</head>
<body>
    <div style="display: none; max-height: 0; max-width: 0; opacity: 0; overflow: hidden; mso-hide: all; visibility: hidden; font-size: 1px; line-height: 1px;">
        ${preheaderText}${preheaderPadding}
    </div>
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color: #FFFFFF;">
        <tr>
            <td align="left" class="letter-wrap" style="padding: 24px 22px 30px 22px;">
                <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width: 560px;">
                    <tr>
                        <td style="font-size: 15px; line-height: 1.65; color: #1F2937;">
                            ${options.contentHtml}
                            <p class="body-p" style="margin-top: 20px; margin-bottom: 4px;">
                                ${isEn ? 'Thanks,' : 'Obrigado,'}
                            </p>
                            <p class="body-p" style="margin-top: 0; margin-bottom: 18px; color: #111827; font-weight: 600;">
                                ${safeSenderFirstName}
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding-top: 14px; border-top: 1px solid #F1F5F9; font-size: 12px; color: #6B7280; line-height: 1.55;">
                            <div>${safeSenderName} &middot; ${safeSenderRole} &middot; <a href="mailto:${safeSenderEmail}" style="color: #4B5563; text-decoration: none;">${safeSenderEmail}</a></div>
                            ${
                                safeUnsubUrl
                                    ? `<div style="margin-top: 10px; font-size: 11px; color: #9CA3AF;">
                                        ${
                                            isEn
                                                ? `Prefer not to receive these emails? <a href="${safeUnsubUrl}" style="color: #6B7280; text-decoration: underline;">Unsubscribe</a>.`
                                                : `Prefere não receber estes e-mails? <a href="${safeUnsubUrl}" style="color: #6B7280; text-decoration: underline;">Cancelar subscrição</a>.`
                                        }
                                    </div>`
                                    : ''
                            }
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>`;
}
