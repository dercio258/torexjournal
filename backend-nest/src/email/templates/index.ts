/**
 * Unified Institutional Email Template Registry (18 Situations)
 * Torex Journal
 */

import { authTemplates } from './auth.templates';
import { billingTemplates } from './billing.templates';
import {
    BASE_LAYOUT,
    renderInstitutionalLayout,
    renderPersonalLetterLayout,
    TOREX_LOGO_URL,
} from './layout';
import { lifecycleTemplates } from './lifecycle.templates';
import { systemTemplates } from './system.templates';
import { tradingTemplates } from './trading.templates';
import {
    EmailAccentTone,
    EmailLocale,
    EmailRenderOptions,
    EmailTemplateData,
    EmailTemplateDefinition,
    EmailTemplateName,
    EmailTemplatePayload,
    EmailTemplatePayloadMap,
    OtpPurpose,
    RenderedEmail,
} from './types';
import { htmlToPlainText, normalizeEmailLocale } from './utils';
import { resolveFallbackSender } from '../email-sender-identity.util';

export {
    BASE_LAYOUT,
    TOREX_LOGO_URL,
    EmailAccentTone,
    EmailLocale,
    EmailRenderOptions,
    EmailTemplateData,
    EmailTemplateDefinition,
    EmailTemplateName,
    EmailTemplatePayload,
    EmailTemplatePayloadMap,
    OtpPurpose,
    RenderedEmail,
};
export * from './utils';
export * from './layout';

export const EmailTemplateRegistry: {
    [K in EmailTemplateName]: EmailTemplateDefinition<EmailTemplatePayloadMap[K]>;
} = {
    ...authTemplates,
    ...billingTemplates,
    ...tradingTemplates,
    ...systemTemplates,
    ...lifecycleTemplates,
};

/**
 * Renders an institutional email template into `{ subject, preheader, html, text }`.
 */
export function renderEmailTemplate<K extends EmailTemplateName>(
    template: K,
    data: EmailTemplatePayload<K>,
    options: EmailRenderOptions = {},
): RenderedEmail {
    const registry = EmailTemplateRegistry as Record<string, EmailTemplateDefinition<any>>;
    const def = registry[template];
    if (!def) {
        throw new Error(`Email template "${String(template)}" is not registered.`);
    }

    const safeData = (data || {}) as EmailTemplatePayload<K>;
    const locale: EmailLocale = normalizeEmailLocale(options.locale ?? safeData.locale);
    const unsubscribeUrl = options.unsubscribeUrl ?? safeData.unsubscribeUrl;
    const tone: EmailAccentTone =
        typeof def.tone === 'function' ? def.tone(safeData) : def.tone || 'slate';
    const subject = def.subject(safeData, locale);
    const preheader = def.preheader(safeData, locale);
    const contentHtml = def.renderBody(safeData, locale);
    const footerNote = def.footerNote ? def.footerNote(safeData, locale) : undefined;

    const html =
        template === 'PERSONAL_OUTREACH_EMAIL'
            ? renderPersonalLetterLayout({
                  preheader,
                  contentHtml,
                  senderName: String((safeData as any)?.senderName || 'Dércio Matsope'),
                  senderRole: (safeData as any)?.senderRole
                      ? String((safeData as any).senderRole)
                      : undefined,
                  senderEmail: String(
                      (safeData as any)?.senderEmail || resolveFallbackSender().address,
                  ),
                  locale,
                  unsubscribeUrl,
              })
            : renderInstitutionalLayout({
                  category: def.category,
                  preheader,
                  tone,
                  contentHtml,
                  footerNote,
                  locale,
                  unsubscribeUrl,
                  supportEmail: options.supportEmail,
              });

    const text = htmlToPlainText(html);
    const inlineQr = def.buildInlineQr ? def.buildInlineQr(safeData, locale) : undefined;

    return {
        subject,
        preheader,
        html,
        text,
        ...(inlineQr ? { inlineQr } : {}),
    };
}

/**
 * Backward-compatible HTML render map (`Templates[name](data)` -> HTML string)
 */
export const Templates: {
    [K in EmailTemplateName]: (
        data: EmailTemplatePayload<K>,
        options?: EmailRenderOptions,
    ) => string;
} = Object.keys(EmailTemplateRegistry).reduce((acc, key) => {
    const name = key as EmailTemplateName;
    acc[name] = (data: any, options?: EmailRenderOptions) =>
        renderEmailTemplate(name, data, options).html;
    return acc;
}, {} as any);

/**
 * Backward-compatible Subject generator map (`TemplateSubjects[name](data)` -> subject string)
 */
export const TemplateSubjects: {
    [K in EmailTemplateName]: (
        data: Partial<EmailTemplatePayload<K>>,
        locale?: EmailLocale,
    ) => string;
} = Object.keys(EmailTemplateRegistry).reduce((acc, key) => {
    const registry = EmailTemplateRegistry as Record<string, EmailTemplateDefinition<any>>;
    acc[key] = (data: any, locale?: EmailLocale) => {
        const resolvedLocale = normalizeEmailLocale(locale ?? data?.locale);
        return registry[key].subject((data || {}) as any, resolvedLocale);
    };
    return acc;
}, {} as any);
