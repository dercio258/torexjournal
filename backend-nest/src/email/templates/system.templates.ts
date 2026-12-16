/**
 * Governance, Risk Alerts & General System Email Templates
 * Covers: SYSTEM_ALERT, GENERAL_NOTIFICATION
 */

import {
    renderActionButton,
    renderCalloutBox,
    renderGreeting,
    renderHeading,
    renderKeyValueTable,
} from './layout';
import { EmailAccentTone, EmailTemplateDefinition, EmailTemplatePayloadMap } from './types';
import { buildAppUrl, escapeHtml, normalizeEmailLocale, renderCleanParagraphs } from './utils';

function resolveAlertTone(rawType?: string): EmailAccentTone {
    const normalized = (rawType || '').toLowerCase();
    if (normalized.includes('risk') || normalized.includes('drawdown') || normalized.includes('loss')) {
        return 'crimson';
    }
    if (normalized.includes('discipline') || normalized.includes('rule') || normalized.includes('warning')) {
        return 'amber';
    }
    if (normalized.includes('psychology') || normalized.includes('mental') || normalized.includes('insight')) {
        return 'blue';
    }
    if (normalized.includes('performance') || normalized.includes('coaching') || normalized.includes('success')) {
        return 'emerald';
    }
    return 'slate';
}

export const systemTemplates: {
    [K in 'SYSTEM_ALERT' | 'GENERAL_NOTIFICATION']: EmailTemplateDefinition<
        EmailTemplatePayloadMap[K]
    >;
} = {
    SYSTEM_ALERT: {
        category: '',
        tone: (data) => resolveAlertTone(data.type),
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `${data.title || 'Account alert'} — Torex Journal`
                : `${data.title || 'Ponto de atenção na sua conta'} — Torex Journal`;
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            const fallback = isEn
                ? 'We recorded an important signal on your account.'
                : 'Registamos um sinal importante na sua conta.';
            return (data.message || data.title || fallback)
                .replace(/\s+/g, ' ')
                .slice(0, 140);
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const tone = resolveAlertTone(data.type);
            const targetUrl = buildAppUrl(data.actionUrl || '/dashboard', undefined, resolvedLocale);
            const buttonLabel =
                data.actionLabel || (isEn ? 'Open dashboard' : 'Abrir painel');

            return `
                ${renderHeading(data.title || (isEn ? 'Important alert on your account' : 'Ponto de atenção na sua conta'))}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    ${
                        isEn
                            ? 'We detected an important event in your trading activity based on your configured profile rules:'
                            : 'Identificamos um evento importante nas suas operações de acordo com as regras definidas no seu perfil:'
                    }
                </p>
                ${renderCalloutBox(data.message || '', tone)}
                ${renderActionButton(buttonLabel, targetUrl, tone)}
            `;
        },
    },

    GENERAL_NOTIFICATION: {
        category: '',
        tone: 'slate',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `${data.title || 'Torex Journal Update'} — Torex Journal`
                : `${data.title || 'Novidade do Torex Journal'} — Torex Journal`;
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            const fallback = isEn
                ? 'You have a new update on Torex Journal.'
                : 'Temos uma atualização para você no Torex Journal.';
            return (data.message || data.title || fallback)
                .replace(/[*👉👈]/g, '')
                .replace(/\s+/g, ' ')
                .slice(0, 140);
        },
        footerNote: (data) => data.footerText,
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const buttonUrl = data.buttonUrl
                ? buildAppUrl(data.buttonUrl, undefined, resolvedLocale)
                : undefined;
            const showSubtitle =
                data.subtitle &&
                data.subtitle.trim() &&
                data.subtitle.trim().toLowerCase() !== (data.title || '').trim().toLowerCase();

            return `
                ${renderHeading(data.title || (isEn ? 'Torex Journal Update' : 'Atualização do Torex Journal'))}
                ${
                    showSubtitle
                        ? `<p style="margin: -10px 0 18px 0; font-size: 13px; color: #6B7280;">${escapeHtml(data.subtitle)}</p>`
                        : ''
                }
                ${renderGreeting(data.userName, resolvedLocale)}
                ${renderCleanParagraphs(data.message || '')}
                ${
                    data.metadata && data.metadata.length > 0
                        ? renderKeyValueTable(
                              data.metadata.map((m) => ({
                                  label: m.label,
                                  value: m.value,
                                  mono: m.mono,
                              })),
                          )
                        : ''
                }
                ${
                    buttonUrl
                        ? renderActionButton(
                              data.buttonLabel || (isEn ? 'Open dashboard' : 'Abrir painel'),
                              buttonUrl,
                              'slate',
                          )
                        : ''
                }
            `;
        },
    },
};
