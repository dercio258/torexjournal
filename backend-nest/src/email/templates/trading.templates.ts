/**
 * Trading, Connectivity & Performance Summary Email Templates
 * Covers: MT5_STATUS, TRADE_IMPORTED, WEEKLY_SUMMARY, MONTHLY_SUMMARY
 */

import {
    renderActionButton,
    renderCalloutBox,
    renderGreeting,
    renderHeading,
    renderKeyValueTable,
    renderMetricStrip,
} from './layout';
import { EmailAccentTone, EmailTemplateDefinition, EmailTemplatePayloadMap } from './types';
import {
    buildAppUrl,
    escapeHtml,
    formatCurrency,
    formatInstitutionalDate,
    normalizeEmailLocale,
} from './utils';

export const tradingTemplates: {
    [K in 'MT5_STATUS' | 'TRADE_IMPORTED' | 'WEEKLY_SUMMARY' | 'MONTHLY_SUMMARY']: EmailTemplateDefinition<
        EmailTemplatePayloadMap[K]
    >;
} = {
    MT5_STATUS: {
        category: '',
        tone: (data): EmailAccentTone => {
            if (data.status === 'CONNECTED') return 'emerald';
            if (data.status === 'AUTH_FAILED') return 'crimson';
            return 'amber';
        },
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            if (isEn) {
                if (data.status === 'CONNECTED') {
                    return `MT5 account ${data.mt5Id || ''} connected and syncing — Torex Journal`;
                }
                if (data.status === 'AUTH_FAILED') {
                    return `Action required: login rejected on MT5 account ${data.mt5Id || ''} — Torex Journal`;
                }
                return `Sync paused on MT5 account ${data.mt5Id || ''} — Torex Journal`;
            }
            if (data.status === 'CONNECTED') {
                return `Conta MT5 ${data.mt5Id || ''} conectada e sincronizando — Torex Journal`;
            }
            if (data.status === 'AUTH_FAILED') {
                return `Ação necessária: senha recusada na conta MT5 ${data.mt5Id || ''} — Torex Journal`;
            }
            return `Sincronização pausada na conta MT5 ${data.mt5Id || ''} — Torex Journal`;
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            if (isEn) {
                if (data.status === 'CONNECTED') {
                    return `Your MT5 account ${data.mt5Id || ''} is automatically syncing trades.`;
                }
                if (data.status === 'AUTH_FAILED') {
                    return `The broker rejected login for MT5 account ${data.mt5Id || ''}. Update your investor password.`;
                }
                return `MT5 account ${data.mt5Id || ''} has not sent new signals recently. Please verify the connection.`;
            }
            if (data.status === 'CONNECTED') {
                return `Sua conta MT5 ${data.mt5Id || ''} já está sincronizando trades automaticamente.`;
            }
            if (data.status === 'AUTH_FAILED') {
                return `A corretora recusou o login da conta MT5 ${data.mt5Id || ''}. Atualize sua senha de investidor.`;
            }
            return `A conta MT5 ${data.mt5Id || ''} não envia novos sinais há algum tempo. Vale conferir a ligação.`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const syncUrl = buildAppUrl('/add-trades/mt5-sync', undefined, resolvedLocale);

            if (isEn) {
                if (data.status === 'CONNECTED') {
                    return `
                        ${renderHeading('Your MT5 account is syncing')}
                        ${renderGreeting(data.userName, resolvedLocale)}
                        <p class="body-p">
                            Good news: your MetaTrader 5 connection is active. From now on, every closed trade flows directly into your journal and analytics.
                        </p>
                        ${renderKeyValueTable([
                            { label: 'MT5 Account', value: data.mt5Id, mono: true },
                            ...(data.broker ? [{ label: 'Broker', value: data.broker }] : []),
                            ...(data.server ? [{ label: 'Server', value: data.server, mono: true }] : []),
                            { label: 'Status', value: 'Connected', tone: 'positive' },
                        ])}
                        ${renderActionButton('View connected accounts', syncUrl, 'emerald')}
                    `;
                }

                if (data.status === 'AUTH_FAILED') {
                    return `
                        ${renderHeading('We need updated MT5 credentials')}
                        ${renderGreeting(data.userName, resolvedLocale)}
                        <p class="body-p">
                            Your broker server rejected the login for this MT5 account, so automatic syncing has been paused until the password is updated.
                        </p>
                        ${renderKeyValueTable([
                            { label: 'MT5 Account', value: data.mt5Id, mono: true },
                            ...(data.server ? [{ label: 'Server', value: data.server, mono: true }] : []),
                            { label: 'Status', value: 'Authentication failed', tone: 'negative' },
                            ...(data.reason ? [{ label: 'Detail', value: data.reason }] : []),
                        ])}
                        ${renderCalloutBox(
                            'Verify that your account number, exact broker server name, and read-only investor password are correct.',
                            'crimson',
                        )}
                        ${renderActionButton('Update MT5 credentials', syncUrl, 'crimson')}
                    `;
                }

                return `
                    ${renderHeading('Your MT5 account stopped sending data')}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        We haven't received new signals from this MetaTrader 5 account for a while. If you use our Expert Advisor (EA), confirm the terminal stays open with WebRequest enabled.
                    </p>
                    ${renderKeyValueTable([
                        { label: 'MT5 Account', value: data.mt5Id, mono: true },
                        ...(data.broker ? [{ label: 'Broker', value: data.broker }] : []),
                        ...(data.server ? [{ label: 'Server', value: data.server, mono: true }] : []),
                        { label: 'Status', value: 'No recent signal', tone: 'warning' },
                    ])}
                    ${renderActionButton('Check connection', syncUrl, 'slate')}
                `;
            }

            if (data.status === 'CONNECTED') {
                return `
                    ${renderHeading('Sua conta MT5 está sincronizando')}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        Boa notícia: a ligação com o seu MetaTrader 5 está ativa. A partir de agora, cada operação fechada entra direto no seu diário e nos relatórios.
                    </p>
                    ${renderKeyValueTable([
                        { label: 'Conta MT5', value: data.mt5Id, mono: true },
                        ...(data.broker ? [{ label: 'Corretora', value: data.broker }] : []),
                        ...(data.server ? [{ label: 'Servidor', value: data.server, mono: true }] : []),
                        { label: 'Status', value: 'Conectada', tone: 'positive' },
                    ])}
                    ${renderActionButton('Ver contas conectadas', syncUrl, 'emerald')}
                `;
            }

            if (data.status === 'AUTH_FAILED') {
                return `
                    ${renderHeading('Precisamos atualizar os dados da conta MT5')}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        O servidor da corretora recusou o login da sua conta MT5 e, por isso, a sincronização automática pausou até atualizarmos a senha.
                    </p>
                    ${renderKeyValueTable([
                        { label: 'Conta MT5', value: data.mt5Id, mono: true },
                        ...(data.server ? [{ label: 'Servidor', value: data.server, mono: true }] : []),
                        { label: 'Status', value: 'Senha recusada', tone: 'negative' },
                        ...(data.reason ? [{ label: 'Detalhe', value: data.reason }] : []),
                    ])}
                    ${renderCalloutBox(
                        'Confira se o número da conta, o nome exato do servidor da corretora e a senha de investidor (somente leitura) estão corretos.',
                        'crimson',
                    )}
                    ${renderActionButton('Atualizar credenciais MT5', syncUrl, 'crimson')}
                `;
            }

            return `
                ${renderHeading('Sua conta MT5 parou de enviar dados')}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Faz algum tempo que não recebemos sinal desta conta MetaTrader 5. Se usa o nosso Expert Advisor (EA), confirme se o terminal continua aberto e com WebRequest ativado.
                </p>
                ${renderKeyValueTable([
                    { label: 'Conta MT5', value: data.mt5Id, mono: true },
                    ...(data.broker ? [{ label: 'Corretora', value: data.broker }] : []),
                    ...(data.server ? [{ label: 'Servidor', value: data.server, mono: true }] : []),
                    { label: 'Status', value: 'Sem sinal recente', tone: 'warning' },
                ])}
                ${renderActionButton('Verificar sincronização', syncUrl, 'slate')}
            `;
        },
    },

    TRADE_IMPORTED: {
        category: '',
        tone: 'emerald',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `${data.count || 0} trades added to your journal — Torex Journal`
                : `${data.count || 0} operações adicionadas ao seu diário — Torex Journal`;
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `${data.count || 0} trades are now available in your metrics and reports.`
                : `${data.count || 0} trades já estão disponíveis nas suas métricas e relatórios.`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const tradesUrl = buildAppUrl('/trades', undefined, resolvedLocale);
            const currency = data.currency || 'USD';
            const hasProfit = typeof data.profit === 'number' && !Number.isNaN(data.profit);
            const hasWinLoss =
                typeof data.wins === 'number' && typeof data.losses === 'number';

            const methodLabels: Record<string, string> = isEn
                ? {
                      FILE: 'Report file',
                      EA: 'Expert Advisor (MT5)',
                      AUTO_SYNC: 'Auto-sync',
                      MANUAL: 'Manual entry',
                  }
                : {
                      FILE: 'Arquivo de relatório',
                      EA: 'Expert Advisor (MT5)',
                      AUTO_SYNC: 'Sincronização automática',
                      MANUAL: 'Registro manual',
                  };
            const cleanMethod =
                methodLabels[data.method] || data.method || (isEn ? 'Import' : 'Importação');

            if (isEn) {
                return `
                    ${renderHeading(`${data.count || 0} trades added to your journal`)}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        We just processed your trade import and recalculated all analytics across your dashboard.
                    </p>
                    ${renderKeyValueTable([
                        ...(data.accountName
                            ? [{ label: 'Account', value: data.accountName }]
                            : []),
                        { label: 'Imported trades', value: `${data.count || 0}`, mono: true },
                        { label: 'Source', value: cleanMethod },
                        ...(hasWinLoss
                            ? [
                                  {
                                      label: 'Wins / Losses',
                                      value: `${data.wins}W / ${data.losses}L`,
                                      mono: true,
                                  },
                              ]
                            : []),
                        ...(hasProfit
                            ? [
                                  {
                                      label: 'Batch P&L',
                                      value: formatCurrency(data.profit!, currency, {
                                          showPlusSign: true,
                                          locale: resolvedLocale,
                                      }),
                                      mono: true,
                                      tone: (data.profit! >= 0 ? 'positive' : 'negative') as
                                          | 'positive'
                                          | 'negative',
                                  },
                              ]
                            : []),
                    ])}
                    ${renderActionButton('View trades', tradesUrl, 'slate')}
                `;
            }

            return `
                ${renderHeading(`${data.count || 0} operações adicionadas ao seu diário`)}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Acabamos de processar a sua importação e todas as métricas já foram recalculadas no seu painel.
                </p>
                ${renderKeyValueTable([
                    ...(data.accountName
                        ? [{ label: 'Conta', value: data.accountName }]
                        : []),
                    { label: 'Operações importadas', value: `${data.count || 0}`, mono: true },
                    { label: 'Origem', value: cleanMethod },
                    ...(hasWinLoss
                        ? [
                              {
                                  label: 'Vitórias / Perdas',
                                  value: `${data.wins}W / ${data.losses}L`,
                                  mono: true,
                              },
                          ]
                        : []),
                    ...(hasProfit
                        ? [
                              {
                                  label: 'Resultado do lote',
                                  value: formatCurrency(data.profit!, currency, {
                                      showPlusSign: true,
                                      locale: resolvedLocale,
                                  }),
                                  mono: true,
                                  tone: (data.profit! >= 0 ? 'positive' : 'negative') as
                                      | 'positive'
                                      | 'negative',
                              },
                          ]
                        : []),
                ])}
                ${renderActionButton('Ver operações', tradesUrl, 'slate')}
            `;
        },
    },

    WEEKLY_SUMMARY: {
        category: '',
        tone: 'slate',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const start = formatInstitutionalDate(data.period?.start, resolvedLocale);
            const end = formatInstitutionalDate(data.period?.end, resolvedLocale);
            return isEn
                ? `Your weekly summary (${start} to ${end}) — Torex Journal`
                : `Seu resumo semanal (${start} a ${end}) — Torex Journal`;
        },
        preheader: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const pnl = formatCurrency(data.totalPnL || 0, data.currency || 'USD', {
                showPlusSign: true,
                locale: resolvedLocale,
            });
            return isEn
                ? `This week: ${data.totalTrades} trades, ${Number(data.winRate || 0).toFixed(1)}% win rate, and ${pnl}.`
                : `Nesta semana: ${data.totalTrades} operações, ${Number(data.winRate || 0).toFixed(1)}% de acerto e ${pnl}.`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const reportsUrl = buildAppUrl('/reports', undefined, resolvedLocale);
            const currency = data.currency || 'USD';
            const pnl = Number(data.totalPnL || 0);
            const winRate = Number(data.winRate || 0);
            const startStr = formatInstitutionalDate(data.period?.start, resolvedLocale);
            const endStr = formatInstitutionalDate(data.period?.end, resolvedLocale);

            const lessonsHtml =
                data.topLessons && data.topLessons.length > 0
                    ? `
                    <div style="margin: 24px 0;">
                        <div style="font-size: 13px; font-weight: 700; color: #111827; margin-bottom: 10px;">
                            ${isEn ? 'Most repeated notes in your journal' : 'Notas que mais se repetiram no seu diário'}
                        </div>
                        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="border-top: 1px solid #F1F5F9; border-bottom: 1px solid #F1F5F9;">
                            ${data.topLessons
                                .slice(0, 5)
                                .map((item, idx) => {
                                    const borderTop =
                                        idx > 0 ? 'border-top: 1px solid #F1F5F9;' : '';
                                    return `
                                        <tr>
                                            <td style="padding: 10px 12px 10px 0; ${borderTop} width: 34px; vertical-align: top; font-family: 'SFMono-Regular', Consolas, monospace; font-size: 12px; font-weight: 700; color: #111827;">
                                                ${escapeHtml(String(item.count))}x
                                            </td>
                                            <td style="padding: 10px 0; ${borderTop} font-size: 14px; line-height: 1.55; color: #374151;">
                                                ${escapeHtml(item.lesson)}
                                            </td>
                                        </tr>
                                    `;
                                })
                                .join('')}
                        </table>
                    </div>
                `
                    : '';

            if (isEn) {
                return `
                    ${renderHeading('Your weekly trading summary')}
                    <p style="margin: -10px 0 18px 0; font-size: 13px; color: #6B7280;">
                        Period from ${escapeHtml(startStr)} to ${escapeHtml(endStr)}
                    </p>
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        Here is the objective snapshot of your week. Review both what worked well and what deserves adjustment before the next session:
                    </p>
                    ${renderMetricStrip([
                        {
                            label: 'Net P&L',
                            value: formatCurrency(pnl, currency, {
                                showPlusSign: true,
                                locale: resolvedLocale,
                            }),
                            tone: pnl >= 0 ? 'positive' : 'negative',
                        },
                        {
                            label: 'Win rate',
                            value: `${winRate.toFixed(1)}%`,
                        },
                        {
                            label: 'Trades',
                            value: String(data.totalTrades || 0),
                        },
                    ])}
                    ${lessonsHtml}
                    <p class="body-p">
                        In your full reports you can break down performance by instrument, best trading session, and plan adherence.
                    </p>
                    ${renderActionButton('View full report', reportsUrl, 'slate')}
                `;
            }

            return `
                ${renderHeading('Seu resumo semanal de trading')}
                <p style="margin: -10px 0 18px 0; font-size: 13px; color: #6B7280;">
                    Período de ${escapeHtml(startStr)} a ${escapeHtml(endStr)}
                </p>
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Aqui está o retrato objetivo da sua semana. Vale olhar com calma tanto para os acertos quanto para o que merece ajuste na próxima sessão:
                </p>
                ${renderMetricStrip([
                    {
                        label: 'Resultado líquido',
                        value: formatCurrency(pnl, currency, {
                            showPlusSign: true,
                            locale: resolvedLocale,
                        }),
                        tone: pnl >= 0 ? 'positive' : 'negative',
                    },
                    {
                        label: 'Taxa de acerto',
                        value: `${winRate.toFixed(1)}%`,
                    },
                    {
                        label: 'Operações',
                        value: String(data.totalTrades || 0),
                    },
                ])}
                ${lessonsHtml}
                <p class="body-p">
                    No painel completo você consegue ver a quebra por ativo, melhor horário operacional e aderência ao seu plano.
                </p>
                ${renderActionButton('Ver relatório completo', reportsUrl, 'slate')}
            `;
        },
    },

    MONTHLY_SUMMARY: {
        category: '',
        tone: 'slate',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const start = formatInstitutionalDate(data.period?.start, resolvedLocale);
            const end = formatInstitutionalDate(data.period?.end, resolvedLocale);
            return isEn
                ? `Your monthly recap (${start} to ${end}) — Torex Journal`
                : `Seu balanço mensal (${start} a ${end}) — Torex Journal`;
        },
        preheader: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const pnl = formatCurrency(data.totalPnL || 0, data.currency || 'USD', {
                showPlusSign: true,
                locale: resolvedLocale,
            });
            return isEn
                ? `This month: ${data.totalTrades} trades, ${Number(data.winRate || 0).toFixed(1)}% win rate, and ${pnl}.`
                : `No mês: ${data.totalTrades} operações, ${Number(data.winRate || 0).toFixed(1)}% de acerto e ${pnl}.`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const reportsUrl = buildAppUrl('/reports', undefined, resolvedLocale);
            const currency = data.currency || 'USD';
            const pnl = Number(data.totalPnL || 0);
            const winRate = Number(data.winRate || 0);
            const startStr = formatInstitutionalDate(data.period?.start, resolvedLocale);
            const endStr = formatInstitutionalDate(data.period?.end, resolvedLocale);

            const lessonsHtml =
                data.topLessons && data.topLessons.length > 0
                    ? `
                    <div style="margin: 24px 0;">
                        <div style="font-size: 13px; font-weight: 700; color: #111827; margin-bottom: 10px;">
                            ${isEn ? 'Most frequent notes of the month' : 'Observações mais frequentes do mês'}
                        </div>
                        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="border-top: 1px solid #F1F5F9; border-bottom: 1px solid #F1F5F9;">
                            ${data.topLessons
                                .slice(0, 5)
                                .map((item, idx) => {
                                    const borderTop =
                                        idx > 0 ? 'border-top: 1px solid #F1F5F9;' : '';
                                    return `
                                        <tr>
                                            <td style="padding: 10px 12px 10px 0; ${borderTop} width: 34px; vertical-align: top; font-family: 'SFMono-Regular', Consolas, monospace; font-size: 12px; font-weight: 700; color: #111827;">
                                                ${escapeHtml(String(item.count))}x
                                            </td>
                                            <td style="padding: 10px 0; ${borderTop} font-size: 14px; line-height: 1.55; color: #374151;">
                                                ${escapeHtml(item.lesson)}
                                            </td>
                                        </tr>
                                    `;
                                })
                                .join('')}
                        </table>
                    </div>
                `
                    : '';

            if (isEn) {
                return `
                    ${renderHeading('Your monthly performance recap')}
                    <p style="margin: -10px 0 18px 0; font-size: 13px; color: #6B7280;">
                        Period from ${escapeHtml(startStr)} to ${escapeHtml(endStr)}
                    </p>
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        Another monthly cycle is complete. Review the consolidated metrics for all closed trades in your account below:
                    </p>
                    ${renderMetricStrip([
                        {
                            label: 'Net P&L',
                            value: formatCurrency(pnl, currency, {
                                showPlusSign: true,
                                locale: resolvedLocale,
                            }),
                            tone: pnl >= 0 ? 'positive' : 'negative',
                        },
                        {
                            label: 'Win rate',
                            value: `${winRate.toFixed(1)}%`,
                        },
                        {
                            label: 'Trades',
                            value: String(data.totalTrades || 0),
                        },
                    ])}
                    ${lessonsHtml}
                    <p class="body-p">
                        Compare your progress month-over-month and refine your next-cycle targets directly inside Reports.
                    </p>
                    ${renderActionButton('View full report', reportsUrl, 'slate')}
                `;
            }

            return `
                ${renderHeading('Seu balanço mensal de performance')}
                <p style="margin: -10px 0 18px 0; font-size: 13px; color: #6B7280;">
                    Período de ${escapeHtml(startStr)} a ${escapeHtml(endStr)}
                </p>
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Fechamos mais um ciclo mensal. Confira abaixo os números consolidados das operações encerradas na sua conta:
                </p>
                ${renderMetricStrip([
                    {
                        label: 'Resultado líquido',
                        value: formatCurrency(pnl, currency, {
                            showPlusSign: true,
                            locale: resolvedLocale,
                        }),
                        tone: pnl >= 0 ? 'positive' : 'negative',
                    },
                    {
                        label: 'Taxa de acerto',
                        value: `${winRate.toFixed(1)}%`,
                    },
                    {
                        label: 'Operações',
                        value: String(data.totalTrades || 0),
                    },
                ])}
                ${lessonsHtml}
                <p class="body-p">
                    Compare a evolução frente ao mês anterior e refine seus objetivos para o próximo ciclo diretamente nos relatórios.
                </p>
                ${renderActionButton('Ver relatório completo', reportsUrl, 'slate')}
            `;
        },
    },
};
