/**
 * Billing & Subscription Email Templates
 * Covers: PAYMENT_INITIATED, CRYPTO_PAYMENT_INITIATED, PAYMENT_SUCCESS, PAYMENT_FAILED,
 *         TRIAL_WELCOME, SUBSCRIPTION_EXPIRING, SUBSCRIPTION_EXPIRED, SUBSCRIPTION_CANCELLED, REMARKETING_FOLLOWUP
 */

import {
    renderActionButton,
    renderCalloutBox,
    renderGreeting,
    renderHeading,
    renderKeyValueTable,
    renderStepList,
} from './layout';
import { EmailTemplateDefinition, EmailTemplatePayloadMap } from './types';
import {
    buildAppUrl,
    escapeHtml,
    formatCurrency,
    formatInstitutionalDate,
    normalizeEmailLocale,
} from './utils';

export const CRYPTO_QR_CID = 'crypto-payment-qr@torexjournal.com';

export const billingTemplates: {
    [K in
        | 'PAYMENT_INITIATED'
        | 'CRYPTO_PAYMENT_INITIATED'
        | 'PAYMENT_SUCCESS'
        | 'PAYMENT_FAILED'
        | 'TRIAL_WELCOME'
        | 'SUBSCRIPTION_EXPIRING'
        | 'SUBSCRIPTION_EXPIRED'
        | 'SUBSCRIPTION_CANCELLED'
        | 'REMARKETING_FOLLOWUP'
        | 'ADMIN_PAYMENT_RECEIVED']: EmailTemplateDefinition<EmailTemplatePayloadMap[K]>;
} = {
    PAYMENT_INITIATED: {
        category: '',
        tone: 'amber',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `Action needed to confirm your payment (Ref. ${data.reference}) — Torex Journal`
                : `Falta confirmar o pagamento (Ref. ${data.reference}) — Torex Journal`;
        },
        preheader: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const formattedAmt = formatCurrency(data.amount, data.currency || 'MZN', {
                locale: resolvedLocale,
            });
            return isEn
                ? `Confirm ${formattedAmt} via ${(data.method || '').toUpperCase()} to activate your plan.`
                : `Confirme ${formattedAmt} via ${(data.method || '').toUpperCase()} para ativar o seu plano.`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const currency = data.currency || 'MZN';
            const paymentsUrl = buildAppUrl('/payments', undefined, resolvedLocale);

            if (isEn) {
                return `
                    ${renderHeading('Only one step left to confirm payment')}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        We received your subscription order on <strong>Torex Journal</strong> and initiated the request with your selected payment method.
                    </p>
                    ${renderKeyValueTable([
                        ...(data.plan ? [{ label: 'Selected plan', value: data.plan }] : []),
                        {
                            label: 'Total amount',
                            value: formatCurrency(data.amount, currency, { locale: resolvedLocale }),
                            mono: true,
                        },
                        { label: 'Method', value: (data.method || '').toUpperCase() },
                        { label: 'Reference', value: data.reference, mono: true },
                    ])}
                    ${renderCalloutBox(
                        'Complete the authorization step on your chosen payment method. As soon as it is confirmed, your access is unlocked automatically.',
                        'amber',
                    )}
                    ${renderActionButton('Track payment status', paymentsUrl, 'slate')}
                `;
            }

            return `
                ${renderHeading('Falta apenas confirmar o pagamento')}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Recebemos o seu pedido de assinatura no <strong>Torex Journal</strong> e já enviamos a solicitação para o método selecionado.
                </p>
                ${renderKeyValueTable([
                    ...(data.plan ? [{ label: 'Plano selecionado', value: data.plan }] : []),
                    {
                        label: 'Valor total',
                        value: formatCurrency(data.amount, currency, { locale: resolvedLocale }),
                        mono: true,
                    },
                    { label: 'Método', value: (data.method || '').toUpperCase() },
                    { label: 'Referência', value: data.reference, mono: true },
                ])}
                ${renderCalloutBox(
                    'Se escolheu M-Pesa ou e-Mola, confirme a notificação com o seu PIN no telemóvel. Assim que o pagamento for confirmado, o acesso libera automaticamente.',
                    'amber',
                )}
                ${renderActionButton('Acompanhar pagamento', paymentsUrl, 'slate')}
            `;
        },
    },

    CRYPTO_PAYMENT_INITIATED: {
        category: '',
        tone: 'amber',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `Crypto payment instructions in ${data.cryptoCurrency} (Ref. ${data.reference}) — Torex Journal`
                : `Dados para pagamento em ${data.cryptoCurrency} (Ref. ${data.reference}) — Torex Journal`;
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `Send ${data.cryptoAmount} ${data.cryptoCurrency} on ${data.network}. QR Code and wallet address included.`
                : `Envie ${data.cryptoAmount} ${data.cryptoCurrency} na rede ${data.network}. QR Code e endereço incluídos.`;
        },
        buildInlineQr: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return data.walletAddress
                ? {
                      cid: CRYPTO_QR_CID,
                      data: String(data.walletAddress).trim(),
                      filename: isEn ? 'crypto-payment-qr.png' : 'qrcode-pagamento-cripto.png',
                  }
                : undefined;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const safeWallet = escapeHtml(data.walletAddress);
            const safeExtraId = data.payinExtraId ? escapeHtml(data.payinExtraId) : '';
            const safeCopyUrl = escapeHtml(buildAppUrl(data.copyWalletUrl, undefined, resolvedLocale));
            const safeCheckoutUrl = escapeHtml(buildAppUrl(data.checkoutUrl, undefined, resolvedLocale));
            const safeCryptoCurrency = escapeHtml(data.cryptoCurrency);
            const safeNetwork = escapeHtml(data.network);
            const expiryText = data.expiresAt
                ? (() => {
                      const d = new Date(data.expiresAt);
                      return Number.isNaN(d.getTime())
                          ? escapeHtml(String(data.expiresAt))
                          : d.toLocaleString(isEn ? 'en-US' : 'pt-PT', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                                timeZoneName: 'short',
                            });
                  })()
                : undefined;

            if (isEn) {
                return `
                    ${renderHeading(`Payment in ${data.displayName} is ready`)}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        We generated the deposit address and QR Code below to complete your plan activation. Send the exact amount using the specified network:
                    </p>
                    ${renderKeyValueTable([
                        ...(data.plan ? [{ label: 'Plan', value: data.plan }] : []),
                        ...(data.cycle ? [{ label: 'Cycle', value: data.cycle }] : []),
                        {
                            label: 'USD Equivalent',
                            value: formatCurrency(data.amountUsd, 'USD', { locale: resolvedLocale }),
                            mono: true,
                        },
                        {
                            label: 'Exact amount to send',
                            value: `${data.cryptoAmount} ${data.cryptoCurrency}`,
                            mono: true,
                            tone: 'warning',
                        },
                        { label: 'Currency', value: data.displayName },
                        { label: 'Network', value: data.network, tone: 'positive' },
                        { label: 'Reference', value: data.reference, mono: true },
                        ...(expiryText ? [{ label: 'Quote valid until', value: expiryText, mono: true }] : []),
                    ])}

                    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin: 24px 0; background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 10px; overflow: hidden;">
                        <tr>
                            <td align="center" style="padding: 24px 20px 18px 20px;">
                                <div style="font-size: 12px; font-weight: 600; color: #4B5563; margin-bottom: 14px;">
                                    Payment QR Code (${safeCryptoCurrency})
                                </div>
                                <div style="display: inline-block; padding: 12px; background-color: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 10px;">
                                    <img src="cid:${CRYPTO_QR_CID}" alt="Wallet QR Code ${safeCryptoCurrency}" width="200" height="200" style="display: block; width: 200px; height: 200px;" />
                                </div>
                                <div style="margin-top: 10px; font-size: 12px; color: #6B7280;">
                                    Scan with your wallet (${safeNetwork})
                                </div>
                            </td>
                        </tr>
                        <tr>
                            <td style="padding: 0 20px 22px 20px;">
                                <div style="font-size: 12px; font-weight: 600; color: #4B5563; margin-bottom: 8px; text-align: center;">
                                    Wallet address
                                </div>
                                <div style="background-color: #FFFFFF; border: 1px dashed #9CA3AF; border-radius: 8px; padding: 14px 16px; text-align: center; font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 13px; font-weight: 700; color: #111827; word-break: break-all; -webkit-user-select: all; user-select: all;">
                                    ${safeWallet}
                                </div>
                                ${
                                    safeExtraId
                                        ? `
                                    <div style="margin-top: 12px; background-color: #FFFCF5; border: 1px solid #FDE68A; border-radius: 8px; padding: 10px 14px; text-align: center;">
                                        <div style="font-size: 11px; font-weight: 700; color: #92400E; margin-bottom: 4px;">
                                            Memo / Destination Tag (Required)
                                        </div>
                                        <div style="font-family: 'SFMono-Regular', Consolas, monospace; font-size: 14px; font-weight: 700; color: #78350F; word-break: break-all; -webkit-user-select: all; user-select: all;">
                                            ${safeExtraId}
                                        </div>
                                    </div>
                                `
                                        : ''
                                }
                                <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-top: 16px;">
                                    <tr>
                                        <td align="center">
                                            <a href="${safeCopyUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 12px 24px; background-color: #D97706; color: #FFFFFF; font-size: 13px; font-weight: 600; text-decoration: none; border-radius: 8px;">
                                                Copy Wallet Address
                                            </a>
                                        </td>
                                    </tr>
                                </table>
                                <div style="margin-top: 8px; font-size: 12px; color: #6B7280; text-align: center;">
                                    Tap the button above to copy the address in 1 click.
                                </div>
                            </td>
                        </tr>
                    </table>

                    ${renderCalloutBox(
                        `Send strictly ${data.cryptoAmount} ${data.cryptoCurrency} over the ${data.network} network. Transfers on another network or below the requested amount may delay confirmation. Once validated on-chain, your account activates automatically.`,
                        'amber',
                        'Important before sending',
                    )}

                    <table cellpadding="0" cellspacing="0" role="presentation" style="margin: 22px 0 8px 0;">
                        <tr>
                            <td align="left" style="border-radius: 8px; background-color: #111827;">
                                <a href="${safeCheckoutUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 12px 24px; font-size: 14px; font-weight: 600; color: #FFFFFF; text-decoration: none; border-radius: 8px;">
                                    Track in checkout
                                </a>
                            </td>
                        </tr>
                    </table>
                `;
            }

            return `
                ${renderHeading(`Pagamento em ${data.displayName} pronto para envio`)}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Geramos o endereço e o QR Code abaixo para concluir a ativação do seu plano. Basta enviar o valor exato pela rede indicada:
                </p>
                ${renderKeyValueTable([
                    ...(data.plan ? [{ label: 'Plano', value: data.plan }] : []),
                    ...(data.cycle ? [{ label: 'Ciclo', value: data.cycle }] : []),
                    {
                        label: 'Equivalente em USD',
                        value: formatCurrency(data.amountUsd, 'USD', { locale: resolvedLocale }),
                        mono: true,
                    },
                    {
                        label: 'Valor exato a enviar',
                        value: `${data.cryptoAmount} ${data.cryptoCurrency}`,
                        mono: true,
                        tone: 'warning',
                    },
                    { label: 'Moeda', value: data.displayName },
                    { label: 'Rede (Network)', value: data.network, tone: 'positive' },
                    { label: 'Referência', value: data.reference, mono: true },
                    ...(expiryText ? [{ label: 'Cotação válida até', value: expiryText, mono: true }] : []),
                ])}

                <!-- QR CODE & WALLET ADDRESS -->
                <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin: 24px 0; background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 10px; overflow: hidden;">
                    <tr>
                        <td align="center" style="padding: 24px 20px 18px 20px;">
                            <div style="font-size: 12px; font-weight: 600; color: #4B5563; margin-bottom: 14px;">
                                QR Code de pagamento (${safeCryptoCurrency})
                            </div>
                            <div style="display: inline-block; padding: 12px; background-color: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 10px;">
                                <img src="cid:${CRYPTO_QR_CID}" alt="QR Code da Carteira ${safeCryptoCurrency}" width="200" height="200" style="display: block; width: 200px; height: 200px;" />
                            </div>
                            <div style="margin-top: 10px; font-size: 12px; color: #6B7280;">
                                Escaneie com sua carteira (${safeNetwork})
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 0 20px 22px 20px;">
                            <div style="font-size: 12px; font-weight: 600; color: #4B5563; margin-bottom: 8px; text-align: center;">
                                Endereço da carteira
                            </div>
                            <div style="background-color: #FFFFFF; border: 1px dashed #9CA3AF; border-radius: 8px; padding: 14px 16px; text-align: center; font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 13px; font-weight: 700; color: #111827; word-break: break-all; -webkit-user-select: all; user-select: all;">
                                ${safeWallet}
                            </div>
                            ${
                                safeExtraId
                                    ? `
                                <div style="margin-top: 12px; background-color: #FFFCF5; border: 1px solid #FDE68A; border-radius: 8px; padding: 10px 14px; text-align: center;">
                                    <div style="font-size: 11px; font-weight: 700; color: #92400E; margin-bottom: 4px;">
                                        Memo / Destination Tag (Obrigatório)
                                    </div>
                                    <div style="font-family: 'SFMono-Regular', Consolas, monospace; font-size: 14px; font-weight: 700; color: #78350F; word-break: break-all; -webkit-user-select: all; user-select: all;">
                                        ${safeExtraId}
                                    </div>
                                </div>
                            `
                                    : ''
                            }
                            <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-top: 16px;">
                                <tr>
                                    <td align="center">
                                        <a href="${safeCopyUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 12px 24px; background-color: #D97706; color: #FFFFFF; font-size: 13px; font-weight: 600; text-decoration: none; border-radius: 8px;">
                                            Copiar ID da Carteira
                                        </a>
                                    </td>
                                </tr>
                            </table>
                            <div style="margin-top: 8px; font-size: 12px; color: #6B7280; text-align: center;">
                                Toque no botão acima para copiar o endereço com 1 clique.
                            </div>
                        </td>
                    </tr>
                </table>

                ${renderCalloutBox(
                    `Envie exclusivamente ${data.cryptoAmount} ${data.cryptoCurrency} pela rede ${data.network}. Transferências noutra rede ou abaixo do valor podem atrasar a confirmação. Assim que validar na blockchain, ativamos sua conta automaticamente.`,
                    'amber',
                    'Atenção antes de enviar',
                )}

                <table cellpadding="0" cellspacing="0" role="presentation" style="margin: 22px 0 8px 0;">
                    <tr>
                        <td align="left" style="border-radius: 8px; background-color: #111827;">
                            <a href="${safeCheckoutUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 12px 24px; font-size: 14px; font-weight: 600; color: #FFFFFF; text-decoration: none; border-radius: 8px;">
                                Acompanhar no checkout
                            </a>
                        </td>
                    </tr>
                </table>
            `;
        },
    },

    PAYMENT_SUCCESS: {
        category: '',
        tone: 'emerald',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `All set — your ${data.plan || 'Pro'} plan is active — Torex Journal`
                : `Tudo pronto — seu plano ${data.plan || 'Pro'} está ativo — Torex Journal`;
        },
        preheader: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const expStr = formatInstitutionalDate(data.expiryDate, resolvedLocale);
            return isEn
                ? `Payment confirmed. Your ${data.plan || ''} plan is active until ${expStr}.`
                : `Pagamento confirmado. Seu plano ${data.plan || ''} está liberado até ${expStr}.`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const dashboardUrl = buildAppUrl('/dashboard', undefined, resolvedLocale);

            if (isEn) {
                return `
                    ${renderHeading('All set — your plan is active')}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        We have confirmed your payment and unlocked every feature of your <strong>Torex Journal</strong> plan. Have a disciplined trading session.
                    </p>
                    ${renderKeyValueTable([
                        { label: 'Active plan', value: data.plan, tone: 'positive' },
                        ...(data.cycle ? [{ label: 'Billing cycle', value: data.cycle }] : []),
                        ...(data.amount !== undefined
                            ? [
                                  {
                                      label: 'Amount paid',
                                      value: formatCurrency(data.amount, data.currency || 'USD', {
                                          locale: resolvedLocale,
                                      }),
                                      mono: true,
                                  },
                              ]
                            : []),
                        ...(data.reference
                            ? [{ label: 'Reference', value: data.reference, mono: true }]
                            : []),
                        {
                            label: 'Valid until',
                            value: formatInstitutionalDate(data.expiryDate, resolvedLocale),
                            mono: true,
                        },
                    ])}
                    ${renderActionButton('Open my dashboard', dashboardUrl, 'emerald')}
                `;
            }

            return `
                ${renderHeading('Tudo pronto — seu plano está ativo')}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Confirmamos o seu pagamento e já liberamos todos os recursos do seu plano no <strong>Torex Journal</strong>. Bom retorno às análises.
                </p>
                ${renderKeyValueTable([
                    { label: 'Plano ativo', value: data.plan, tone: 'positive' },
                    ...(data.cycle ? [{ label: 'Ciclo', value: data.cycle }] : []),
                    ...(data.amount !== undefined
                        ? [
                              {
                                  label: 'Valor pago',
                                  value: formatCurrency(data.amount, data.currency || 'MZN', {
                                      locale: resolvedLocale,
                                  }),
                                  mono: true,
                              },
                          ]
                        : []),
                    ...(data.reference
                        ? [{ label: 'Referência', value: data.reference, mono: true }]
                        : []),
                    {
                        label: 'Válido até',
                        value: formatInstitutionalDate(data.expiryDate, resolvedLocale),
                        mono: true,
                    },
                ])}
                ${renderActionButton('Abrir meu painel', dashboardUrl, 'emerald')}
            `;
        },
    },

    PAYMENT_FAILED: {
        category: '',
        tone: 'crimson',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `We couldn't complete your payment (Ref. ${data.reference}) — Torex Journal`
                : `Não conseguimos concluir o pagamento (Ref. ${data.reference}) — Torex Journal`;
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `Transaction ${data.reference} was not confirmed. No amount was charged improperly.`
                : `A transação ${data.reference} não foi confirmada. Nenhum valor foi cobrado indevidamente.`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const pricingUrl = buildAppUrl('/pricing', undefined, resolvedLocale);

            if (isEn) {
                return `
                    ${renderHeading("We couldn't confirm your payment")}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        The payment provider did not authorize this charge, and rest assured nothing was held or debited on your Torex Journal account.
                    </p>
                    ${renderKeyValueTable([
                        ...(data.plan ? [{ label: 'Selected plan', value: data.plan }] : []),
                        { label: 'Reference', value: data.reference, mono: true },
                        {
                            label: 'Reported reason',
                            value:
                                data.reason ||
                                'Authorization timed out, cancelled, or insufficient balance.',
                            tone: 'negative',
                        },
                    ])}
                    <p class="body-p">
                        You can retry in seconds using the same method or choose another option (Card, Apple Pay, PIX, Crypto, or mobile wallet).
                    </p>
                    ${renderActionButton('Try again', pricingUrl, 'slate')}
                `;
            }

            return `
                ${renderHeading('Não conseguimos confirmar o pagamento')}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    A operadora não autorizou esta cobrança, mas pode ficar tranquilo: nada foi debitado ou retido na sua conta Torex Journal.
                </p>
                ${renderKeyValueTable([
                    ...(data.plan ? [{ label: 'Plano escolhido', value: data.plan }] : []),
                    { label: 'Referência', value: data.reference, mono: true },
                    {
                        label: 'Motivo informado',
                        value:
                            data.reason ||
                            'Tempo esgotado, cancelamento no telemóvel ou saldo insuficiente.',
                        tone: 'negative',
                    },
                ])}
                <p class="body-p">
                    Pode tentar novamente em segundos com o mesmo método ou escolher outro (M-Pesa, e-Mola, Cartão, PIX ou Cripto).
                </p>
                ${renderActionButton('Tentar novamente', pricingUrl, 'slate')}
            `;
        },
    },

    TRIAL_WELCOME: {
        category: '',
        tone: 'emerald',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            const days = data.days || 14;
            return isEn
                ? `Your ${days} free days on Torex Journal have started`
                : `Seus ${days} dias grátis no Torex Journal começaram`;
        },
        preheader: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const days = data.days || 14;
            const expStr = formatInstitutionalDate(data.expiryDate, resolvedLocale);
            return isEn
                ? `Enjoy ${days} full days of automated journaling, AI insights, and backtesting until ${expStr}.`
                : `Aproveite ${days} dias completos de diário automático, IA e backtesting até ${expStr}.`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const dashboardUrl = buildAppUrl('/dashboard', data.dashboardUrl, resolvedLocale);

            if (isEn) {
                const planLabel = data.plan || 'Full Trial';
                return `
                    ${renderHeading(`Your ${data.days} days of free access have started`)}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        We unlocked <strong>${escapeHtml(String(data.days))} free days</strong> on your account so you can evaluate Torex Journal with your live trading data.
                    </p>
                    ${renderKeyValueTable([
                        { label: 'Active plan', value: planLabel, tone: 'positive' },
                        { label: 'Duration', value: `${data.days} days` },
                        {
                            label: 'Valid until',
                            value: formatInstitutionalDate(data.expiryDate, resolvedLocale),
                            mono: true,
                        },
                    ])}
                    ${renderStepList('What you can try today', [
                        {
                            title: 'Sync your trades',
                            description:
                                'Connect MetaTrader 5, Deriv, or upload your trading history file.',
                        },
                        {
                            title: 'Backtest strategies',
                            description:
                                'Replay historical 1-second charts and inspect win-rate by asset and session.',
                        },
                        {
                            title: 'Get Torex AI feedback',
                            description:
                                'Spot error patterns, overtrading leaks, and your highest-expectancy hours.',
                        },
                    ])}
                    ${renderActionButton('Explore dashboard', dashboardUrl, 'emerald')}
                `;
            }

            const planLabel = data.plan || 'Avaliação Completa';
            return `
                ${renderHeading(`Seus ${data.days} dias de acesso grátis começaram`)}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Liberamos <strong>${escapeHtml(String(data.days))} dias</strong> sem custos na sua conta para que teste o Torex Journal com as suas operações reais.
                </p>
                ${renderKeyValueTable([
                    { label: 'Plano liberado', value: planLabel, tone: 'positive' },
                    { label: 'Duração', value: `${data.days} dias` },
                    {
                        label: 'Válido até',
                        value: formatInstitutionalDate(data.expiryDate, resolvedLocale),
                        mono: true,
                    },
                ])}
                ${renderStepList('O que você já pode testar hoje', [
                    {
                        title: 'Sincronize suas operações',
                        description:
                            'Ligue sua conta MetaTrader 5, Deriv ou importe seu histórico via ficheiro.',
                    },
                    {
                        title: 'Teste estratégias no Backtest',
                        description:
                            'Simule entradas em replay gráfico de 1 segundo e confira estatísticas por ativo e horário.',
                    },
                    {
                        title: 'Receba feedback da Torex AI',
                        description:
                            'Identifique padrões de erro, overtrading e dias mais lucrativos no seu diário.',
                    },
                ])}
                ${renderActionButton('Explorar o painel', dashboardUrl, 'emerald')}
            `;
        },
    },

    SUBSCRIPTION_EXPIRING: {
        category: '',
        tone: 'amber',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `Your ${data.plan} plan expires in ${data.daysRemaining} day(s) — Torex Journal`
                : `Seu plano ${data.plan} vence em ${data.daysRemaining} dia(s) — Torex Journal`;
        },
        preheader: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const expStr = formatInstitutionalDate(data.expiryDate, resolvedLocale);
            return isEn
                ? `Renew before ${expStr} to keep broker sync and reports running without interruption.`
                : `Renove antes de ${expStr} para manter sua sincronização sem pausas.`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const renewalUrl = buildAppUrl(data.renewalUrl || '/pricing', undefined, resolvedLocale);

            if (isEn) {
                return `
                    ${renderHeading(`Your ${data.plan} plan expires in ${data.daysRemaining} ${data.daysRemaining === 1 ? 'day' : 'days'}`)}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        This is an early reminder so you don't lose automated account syncing or uninterrupted access to your performance reports.
                    </p>
                    ${renderKeyValueTable([
                        { label: 'Current plan', value: data.plan },
                        {
                            label: 'Time remaining',
                            value: `${data.daysRemaining} ${data.daysRemaining === 1 ? 'day' : 'days'}`,
                            tone: 'warning',
                        },
                        {
                            label: 'Expiration date',
                            value: formatInstitutionalDate(data.expiryDate, resolvedLocale),
                            mono: true,
                        },
                    ])}
                    ${renderActionButton('Keep my access active', renewalUrl, 'slate')}
                `;
            }

            return `
                ${renderHeading(`Seu plano ${data.plan} vence em ${data.daysRemaining} ${data.daysRemaining === 1 ? 'dia' : 'dias'}`)}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Queremos avisar com antecedência para que não perca a sincronização automática das suas contas nem o acesso contínuo aos seus relatórios.
                </p>
                ${renderKeyValueTable([
                    { label: 'Plano atual', value: data.plan },
                    {
                        label: 'Tempo restante',
                        value: `${data.daysRemaining} ${data.daysRemaining === 1 ? 'dia' : 'dias'}`,
                        tone: 'warning',
                    },
                    {
                        label: 'Data de vencimento',
                        value: formatInstitutionalDate(data.expiryDate, resolvedLocale),
                        mono: true,
                    },
                ])}
                ${renderActionButton('Manter acesso ativo', renewalUrl, 'slate')}
            `;
        },
    },

    SUBSCRIPTION_EXPIRED: {
        category: '',
        tone: 'amber',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `Your ${data.plan || 'Pro'} plan access has been paused — Torex Journal`
                : `Seu acesso ao plano ${data.plan || 'Pro'} foi pausado — Torex Journal`;
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? 'Your trade history, notes, and statistics are 100% preserved whenever you return.'
                : 'Seu histórico, notas e estatísticas estão 100% guardados para quando quiser voltar.';
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const renewalUrl = buildAppUrl(data.renewalUrl || '/pricing', undefined, resolvedLocale);

            if (isEn) {
                return `
                    ${renderHeading(`Your ${data.plan || 'Pro'} plan access has been paused`)}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        Your billing cycle for the <strong>${escapeHtml(data.plan || 'Pro')}</strong> plan has ended.
                    </p>
                    ${renderKeyValueTable([
                        { label: 'Previous plan', value: data.plan || 'Pro' },
                        ...(data.expiredAt
                            ? [
                                  {
                                      label: 'Ended on',
                                      value: formatInstitutionalDate(data.expiredAt, resolvedLocale),
                                      mono: true,
                                  },
                              ]
                            : []),
                        { label: 'Your data', value: 'History 100% preserved', tone: 'positive' },
                    ])}
                    ${renderCalloutBox(
                        'All of your trades, journal entries, playbooks, and analytics remain safely stored — nothing has been deleted. Choose any plan to pick up right where you left off.',
                        'slate',
                    )}
                    ${renderActionButton('Reactivate my plan', renewalUrl, 'slate')}
                `;
            }

            return `
                ${renderHeading(`Seu acesso ao plano ${data.plan || 'Pro'} foi pausado`)}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    O ciclo do seu plano <strong>${escapeHtml(data.plan || 'Pro')}</strong> chegou ao fim.
                </p>
                ${renderKeyValueTable([
                    { label: 'Plano anterior', value: data.plan || 'Pro' },
                    ...(data.expiredAt
                        ? [
                              {
                                  label: 'Encerrado em',
                                  value: formatInstitutionalDate(data.expiredAt, resolvedLocale),
                                  mono: true,
                              },
                          ]
                        : []),
                    { label: 'Seus dados', value: 'Histórico 100% preservado', tone: 'positive' },
                ])}
                ${renderCalloutBox(
                    'Todos os seus trades, anotações de diário, estratégias e estatísticas continuam guardados com segurança — nada foi apagado. Basta escolher um plano para continuar exatamente de onde parou.',
                    'slate',
                )}
                ${renderActionButton('Reativar meu plano', renewalUrl, 'slate')}
            `;
        },
    },

    SUBSCRIPTION_CANCELLED: {
        category: '',
        tone: 'slate',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? 'Cancellation confirmed — Torex Journal'
                : 'Cancelamento confirmado — Torex Journal';
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `Your ${data.plan || 'Torex Journal'} subscription has been cancelled with no future charges.`
                : `Sua assinatura do plano ${data.plan || 'Torex Journal'} foi cancelada e não haverá novas cobranças.`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const paymentsUrl = buildAppUrl('/payments', undefined, resolvedLocale);

            if (isEn) {
                return `
                    ${renderHeading('Subscription cancelled as requested')}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        We have confirmed the cancellation of your Torex Journal subscription. No further charges will be made to your account.
                    </p>
                    ${renderKeyValueTable([
                        { label: 'Plan', value: data.plan || 'Torex Journal' },
                        {
                            label: 'Effective date',
                            value: formatInstitutionalDate(data.effectiveDate || new Date(), resolvedLocale),
                            mono: true,
                        },
                        ...(data.reason ? [{ label: 'Reason', value: data.reason }] : []),
                    ])}
                    <p class="body-p">
                        Your trade history remains safely preserved should you decide to return in the future.
                    </p>
                    ${renderActionButton('View payment history', paymentsUrl, 'slate')}
                `;
            }

            return `
                ${renderHeading('Assinatura cancelada como solicitado')}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Confirmamos o cancelamento da sua assinatura no Torex Journal. Não haverá nenhuma nova cobrança na sua conta.
                </p>
                ${renderKeyValueTable([
                    { label: 'Plano', value: data.plan || 'Torex Journal' },
                    {
                        label: 'Data efetiva',
                        value: formatInstitutionalDate(data.effectiveDate || new Date(), resolvedLocale),
                        mono: true,
                    },
                    ...(data.reason ? [{ label: 'Motivo', value: data.reason }] : []),
                ])}
                <p class="body-p">
                    O seu histórico de operações continua salvo com segurança caso decida voltar no futuro.
                </p>
                ${renderActionButton('Ver histórico de pagamentos', paymentsUrl, 'slate')}
            `;
        },
    },

    REMARKETING_FOLLOWUP: {
        category: '',
        tone: 'slate',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? 'You are one step away from activating your plan — Torex Journal'
                : 'Ficou a um passo de ativar o seu plano — Torex Journal';
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? 'Your selected plan is still ready to activate in under 1 minute.'
                : 'Sua escolha de plano ainda está disponível para concluir em menos de 1 minuto.';
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const pricingUrl = buildAppUrl(data.pricingUrl || '/pricing', undefined, resolvedLocale);

            if (isEn) {
                return `
                    ${renderHeading('One step left to activate your plan')}
                    ${renderGreeting(data.userName, resolvedLocale)}
                    <p class="body-p">
                        We noticed you recently started checkout${
                            data.plan ? ` for the <strong>${escapeHtml(data.plan)}</strong> plan` : ''
                        }, but the payment wasn't completed.
                    </p>
                    <p class="body-p">
                        Sometimes a mobile prompt times out or a card verification step pauses. Whenever you are ready, you can finish activation via Card, Apple Pay, PIX, Crypto, or mobile wallet using the link below:
                    </p>
                    ${renderActionButton('Resume activation', pricingUrl, 'slate')}
                    <p class="muted-note">
                        If you already completed your payment or decided to wait, please disregard this message.
                    </p>
                `;
            }

            return `
                ${renderHeading('Ficou a um passo de ativar o seu plano')}
                ${renderGreeting(data.userName, resolvedLocale)}
                <p class="body-p">
                    Notamos que iniciou o pagamento${
                        data.plan ? ` do plano <strong>${escapeHtml(data.plan)}</strong>` : ''
                    } recentemente, mas a confirmação não chegou a ser concluída.
                </p>
                <p class="body-p">
                    Às vezes o pedido de PIN expira ou há alguma instabilidade momentânea na operadora. Se ainda quiser continuar, pode concluir por M-Pesa, e-Mola, Cartão, PIX ou Cripto direto pelo link abaixo:
                </p>
                ${renderActionButton('Retomar ativação', pricingUrl, 'slate')}
                <p class="muted-note">
                    Se já concluiu o pagamento ou preferiu aguardar, pode desconsiderar esta mensagem.
                </p>
            `;
        },
    },

    ADMIN_PAYMENT_RECEIVED: {
        category: '',
        tone: 'emerald',
        subject: (data, locale) => {
            if (data.subject) return data.subject;
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `New sale confirmed — ${data.plan || 'PRO'} (${data.cycle || 'Monthly'}) · $${Number(data.amountUsd || 0).toFixed(2)} USD — Torex Journal`
                : `Nova venda confirmada — ${data.plan || 'PRO'} (${data.cycle || 'Mensal'}) · $${Number(data.amountUsd || 0).toFixed(2)} USD — Torex Journal`;
        },
        preheader: (data, locale) => {
            const isEn = normalizeEmailLocale(locale ?? (data as any)?.locale) === 'en';
            return isEn
                ? `Confirmed payment from ${data.customerName || 'Customer'} (${data.customerEmail || ''}) via ${data.paymentMethod || 'gateway'}.`
                : `Pagamento confirmado de ${data.customerName || 'Cliente'} (${data.customerEmail || ''}) via ${data.paymentMethod || 'gateway'}.`;
        },
        renderBody: (data, locale) => {
            const resolvedLocale = normalizeEmailLocale(locale ?? (data as any)?.locale);
            const isEn = resolvedLocale === 'en';
            const adminFinanceUrl = buildAppUrl('/admin/finance', data.adminFinanceUrl, 'pt');
            const kindLabel = isEn
                ? data.transactionKind === 'UPGRADE'
                    ? 'Plan upgrade'
                    : data.transactionKind === 'EXTENSION'
                      ? 'Term extension'
                      : data.transactionKind === 'RENEWAL'
                        ? 'Subscription renewal'
                        : 'New subscription'
                : data.transactionKind === 'UPGRADE'
                  ? 'Upgrade de plano'
                  : data.transactionKind === 'EXTENSION'
                    ? 'Extensão de prazo'
                    : data.transactionKind === 'RENEWAL'
                      ? 'Renovação de assinatura'
                      : 'Nova subscrição';
            const gatewaySuffix = data.paymentGateway
                ? ` (${String(data.paymentGateway).toUpperCase()})`
                : '';
            const bonusSuffix =
                data.bonusDays && data.bonusDays > 0
                    ? isEn
                        ? ` (+${Number(data.bonusDays)} bonus days)`
                        : ` (+${Number(data.bonusDays)} dias extras)`
                    : '';
            const showLocalAmount =
                data.chargedAmount != null &&
                data.chargedCurrency &&
                String(data.chargedCurrency).trim().toUpperCase() !== 'USD';

            return `
                ${renderHeading(isEn ? 'Plan payment confirmed' : 'Pagamento de plano confirmado')}
                <p class="body-p">
                    ${
                        isEn
                            ? `A subscription payment was confirmed for <strong>${escapeHtml(data.customerName || 'Customer')}</strong> (${escapeHtml(data.customerEmail || '-')}).`
                            : `Um pagamento de subscrição foi confirmado com sucesso em nome de <strong>${escapeHtml(data.customerName || 'Cliente')}</strong> (${escapeHtml(data.customerEmail || '-')}).`
                    }
                </p>
                ${renderKeyValueTable([
                    {
                        label: isEn ? 'Customer' : 'Cliente',
                        value: `${data.customerName || (isEn ? 'Customer' : 'Cliente')} (${data.customerEmail || '-'})`,
                    },
                    {
                        label: isEn ? 'Plan / Operation' : 'Plano / Operação',
                        value: `${data.plan} · ${data.cycle} (${kindLabel})`,
                        tone: 'positive',
                    },
                    {
                        label: isEn ? 'Net amount USD' : 'Valor líquido USD',
                        value: formatCurrency(data.amountUsd, 'USD', { locale: resolvedLocale }),
                        tone: 'positive',
                        mono: true,
                    },
                    ...(showLocalAmount
                        ? [
                              {
                                  label: isEn ? 'Charged local amount' : 'Valor cobrado local',
                                  value: formatCurrency(
                                      data.chargedAmount as number,
                                      String(data.chargedCurrency),
                                      { locale: resolvedLocale },
                                  ),
                                  mono: true,
                              },
                          ]
                        : []),
                    {
                        label: isEn ? 'Method / Gateway' : 'Método / Gateway',
                        value: `${String(data.paymentMethod || '-').toUpperCase()}${gatewaySuffix}`,
                    },
                    {
                        label: isEn ? 'Reference' : 'Referência',
                        value: data.reference,
                        mono: true,
                    },
                    {
                        label: isEn ? 'Active until' : 'Vigência até',
                        value: `${formatInstitutionalDate(data.expiryDate, resolvedLocale)}${bonusSuffix}`,
                        mono: true,
                    },
                    {
                        label: isEn ? 'Confirmed at' : 'Confirmado em',
                        value: formatInstitutionalDate(data.paidAt || new Date(), resolvedLocale),
                        mono: true,
                    },
                ])}
                ${renderActionButton(isEn ? 'Open Admin Finance' : 'Abrir Financeiro Admin', adminFinanceUrl, 'emerald')}
            `;
        },
    },
};
