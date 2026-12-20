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
    renderStepList,
} from './layout';
import { EmailTemplateDefinition, EmailTemplatePayloadMap } from './types';
import { buildAppUrl, normalizeEmailLocale, renderCleanParagraphs } from './utils';

export const lifecycleTemplates: {
    [K in
        | 'LIFECYCLE_REENGAGEMENT'
        | 'BEHAVIORAL_TRIGGER_EMAIL'
        | 'FREE_TRIAL_INVITATION'
        | 'PERSONAL_OUTREACH_EMAIL']: EmailTemplateDefinition<EmailTemplatePayloadMap[K]>;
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

    FREE_TRIAL_INVITATION: {
        category: '',
        tone: 'emerald',
        subject: (data, locale) => {
            if (data.subject) return String(data.subject).trim();
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            const firstName = String(data.userName || '').trim().split(/\s+/)[0];
            if (isEn) {
                return firstName
                    ? `${firstName}, unlock any Torex Journal plan for free today`
                    : 'A personal invitation: try any Torex Journal plan for free';
            }
            return firstName
                ? `${firstName}, você já pode testar qualquer plano do Torex gratuitamente`
                : 'Convite especial: escolha qualquer plano do Torex Journal gratuitamente';
        },
        preheader: (_data, locale) => {
            const isEn = normalizeEmailLocale(locale) === 'en';
            return isEn
                ? 'Choose Basic, Pro, or Premium in 1 click with zero charge today.'
                : 'Escolha entre Básico, Pro ou Premium em 1 clique, sem pagar nada hoje.';
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const targetUrl = buildAppUrl(
                data.pricingUrl || '/dashboard?plans=1',
                undefined,
                resolvedLocale,
            );

            if (isEn) {
                return `
                    ${renderHeading('Choose any Torex Journal plan to try for free')}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        We noticed you registered on <strong>Torex Journal</strong>, but you haven't activated a plan or claimed your free trial yet.
                    </p>
                    <p class="body-p">
                        So you can experience the entire workspace with zero commitment, your account has an open invitation to activate <strong>any plan for free today</strong> — Basic, Pro, or Premium — with one click and <strong>$0.00 charged today</strong>.
                    </p>
                    ${renderStepList('What unlocks immediately when you choose your plan:', [
                        {
                            title: 'Automatic Trade Sync',
                            description: 'Connect MT5, Deriv, cTrader, or import CSV/Excel statements in seconds.',
                        },
                        {
                            title: 'Live Edge & Risk Metrics',
                            description: 'Spot your best trading hours, winning pairs, drawdown, and emotional leaks.',
                        },
                        {
                            title: 'Torex AI Coach & Backtesting',
                            description: 'Get direct feedback on your real executions and practice setups on historical charts.',
                        },
                    ])}
                    ${renderActionButton('Choose my free plan', targetUrl, 'emerald')}
                    <p class="muted-note">
                        Activation takes under 15 seconds. Pick the plan you want and start reviewing your sessions right away.
                    </p>
                `;
            }

            return `
                ${renderHeading('Você já pode ativar qualquer plano gratuitamente')}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Notamos que já tem conta no <strong>Torex Journal</strong>, mas ainda não experimentou nenhum plano nem utilizou o seu período gratuito.
                </p>
                <p class="body-p">
                    Queremos que sinta na prática a diferença de acompanhar os seus trades com dados reais. Por isso, deixamos disponível um convite para ativar <strong>qualquer plano gratuitamente hoje</strong> — Básico, Pro ou Premium — em 1 clique e com <strong>custo zero hoje</strong>.
                </p>
                ${renderStepList('O que é liberado na hora após escolher o seu plano:', [
                    {
                        title: 'Sincronização Automática',
                        description: 'Conecte MetaTrader 5, Deriv ou suba extratos CSV/Excel em poucos segundos.',
                    },
                    {
                        title: 'Diagnóstico de Consistência',
                        description: 'Veja exatamente em que horários e ativos você lucra mais — e onde está perdendo sem perceber.',
                    },
                    {
                        title: 'Torex AI & Backtesting',
                        description: 'Converse com uma IA treinada nos seus próprios trades e teste estratégias no gráfico.',
                    },
                ])}
                ${renderActionButton('Escolher meu plano gratuito', targetUrl, 'emerald')}
                <p class="muted-note">
                    Leva menos de 15 segundos: basta escolher o plano que prefere e entrar direto no painel.
                </p>
            `;
        },
    },

    PERSONAL_OUTREACH_EMAIL: {
        category: '',
        tone: 'emerald',
        subject: (data, locale) => {
            if (data.subject) return String(data.subject).trim();
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            const firstName = String(data.userName || '').trim().split(/\s+/)[0];
            if (isEn) {
                return firstName
                    ? `Quick note from ${data.senderName}, ${firstName}`
                    : `Quick note from ${data.senderName} at Torex Journal`;
            }
            return firstName
                ? `Uma nota rápida, ${firstName}`
                : `Uma nota rápida de ${data.senderName}`;
        },
        preheader: (data) =>
            String(data.message || data.headline || '')
                .replace(/\s+/g, ' ')
                .slice(0, 140),
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const targetUrl = data.ctaUrl
                ? buildAppUrl(data.ctaUrl, undefined, resolvedLocale)
                : '';
            const buttonLabel =
                data.ctaLabel || (isEn ? 'Open Torex Journal' : 'Abrir o Torex Journal');
            const greeting = renderGreeting(data.userName, resolvedLocale);
            const ctaBlock =
                targetUrl && buttonLabel
                    ? `<p class="body-p" style="margin-top: 14px;">
                        <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" style="color: #047857; font-size: 15px; font-weight: 600; text-decoration: underline;">${buttonLabel} &rarr;</a>
                    </p>`
                    : '';
            return `
                ${greeting}
                ${renderCleanParagraphs(data.message || '')}
                ${ctaBlock}
            `;
        },
    },
};
