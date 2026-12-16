/**
 * Lifecycle Re-engagement & Behavioral Trigger Email Templates
 * Covers: LIFECYCLE_REENGAGEMENT, BEHAVIORAL_TRIGGER_EMAIL
 */

import {
    renderActionButton,
    renderCalloutBox,
    renderGreeting,
    renderHeading,
    renderKeyValueTable,
    renderStatusEyebrow,
} from './layout';
import { EmailTemplateDefinition, EmailTemplatePayloadMap } from './types';
import { buildAppUrl, normalizeEmailLocale, renderCleanParagraphs } from './utils';

export const lifecycleTemplates: {
    [K in 'LIFECYCLE_REENGAGEMENT' | 'BEHAVIORAL_TRIGGER_EMAIL']: EmailTemplateDefinition<
        EmailTemplatePayloadMap[K]
    >;
} = {
    LIFECYCLE_REENGAGEMENT: {
        category: '',
        tone: (data) => data.tone || 'blue',
        subject: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            const fallback = isEn
                ? 'Your Torex Journal workspace is waiting for you'
                : 'Seu diário no Torex Journal está à sua espera';
            return String(data.subject || data.headline || fallback)
                .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
                .trim();
        },
        preheader: (data) =>
            String(data.message || data.headline || '')
                .replace(/\s+/g, ' ')
                .slice(0, 140),
        footerNote: (data) => data.footerNote,
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const tone = data.tone || 'blue';
            const targetUrl = buildAppUrl(data.ctaUrl || '/dashboard', undefined, resolvedLocale);
            const buttonLabel =
                data.ctaLabel || (isEn ? 'Open my dashboard' : 'Abrir meu painel');

            return `
                ${data.eyebrow ? renderStatusEyebrow(data.eyebrow, tone) : ''}
                ${renderHeading(data.headline || (isEn ? 'Take back control of your sessions' : 'Retome o controle das suas sessões'))}
                ${renderGreeting(data.userName, resolvedLocale)}
                ${renderCleanParagraphs(data.message || '')}
                ${
                    data.metrics && data.metrics.length > 0
                        ? renderKeyValueTable(
                              data.metrics.map((m) => ({
                                  label: m.label,
                                  value: m.value,
                                  mono: m.mono,
                              })),
                          )
                        : ''
                }
                ${renderActionButton(buttonLabel, targetUrl, tone)}
            `;
        },
    },

    BEHAVIORAL_TRIGGER_EMAIL: {
        category: '',
        tone: (data) => data.tone || 'amber',
        subject: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            const fallback = isEn
                ? 'A discipline check before your next entry — Torex Journal'
                : 'Um ponto de disciplina para a sua próxima entrada — Torex Journal';
            return String(data.subject || data.headline || fallback)
                .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
                .trim();
        },
        preheader: (data) =>
            String(data.callout || data.message || data.headline || '')
                .replace(/\s+/g, ' ')
                .slice(0, 140),
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const tone = data.tone || 'amber';
            const targetUrl = buildAppUrl(data.ctaUrl || '/trades', undefined, resolvedLocale);
            const buttonLabel =
                data.ctaLabel || (isEn ? 'Review trades' : 'Rever operações');

            return `
                ${data.eyebrow ? renderStatusEyebrow(data.eyebrow, tone) : ''}
                ${renderHeading(data.headline || (isEn ? 'An important signal in your recent trades' : 'Um sinal importante nas suas últimas operações'))}
                ${renderGreeting(data.userName, resolvedLocale)}
                ${renderCleanParagraphs(data.message || '')}
                ${data.callout ? renderCalloutBox(data.callout, tone) : ''}
                ${
                    data.metrics && data.metrics.length > 0
                        ? renderKeyValueTable(
                              data.metrics.map((m) => ({
                                  label: m.label,
                                  value: m.value,
                                  mono: m.mono,
                              })),
                          )
                        : ''
                }
                ${renderActionButton(buttonLabel, targetUrl, tone)}
            `;
        },
    },
};
