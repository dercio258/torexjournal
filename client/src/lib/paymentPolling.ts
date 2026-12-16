export type PollPaymentMethod =
    | 'mpesa'
    | 'emola'
    | 'card'
    | 'payfast'
    | 'pix'
    | 'crypto'
    | 'mb_way'
    | 'satispay'
    | 'bancontact'
    | 'eps'
    | 'amazon_pay'
    | string;

export interface AdaptivePollDelayParams {
    attempt: number;
    method?: PollPaymentMethod | null;
    elapsedMs?: number;
    serverNextPollAfterMs?: number | null;
    retryAfterMs?: number | null;
    previousDelayMs?: number | null;
}

export interface CallbackFailureDetection {
    isFailed: boolean;
    statusCode: string;
    reason: string;
}

const MIN_POLL_DELAY_MS = 2500;
const MAX_POLL_DELAY_MS = 30000;

export function clampPollDelay(ms: number): number {
    if (!Number.isFinite(ms)) return 5000;
    return Math.min(MAX_POLL_DELAY_MS, Math.max(MIN_POLL_DELAY_MS, Math.round(ms)));
}

/**
 * Computes demand-aware polling delay:
 * - Honors 429 Retry-After / exponential rate-limit backoff first.
 * - Honors backend `nextPollAfterMs` hints when present (`0` means stop).
 * - Otherwise uses elapsed time / attempt count with method-appropriate tiers.
 */
export function computeAdaptivePollDelay(params: AdaptivePollDelayParams): number {
    if (params.retryAfterMs !== undefined && params.retryAfterMs !== null && params.retryAfterMs > 0) {
        const doubledPrev = params.previousDelayMs ? params.previousDelayMs * 2 : 0;
        return clampPollDelay(Math.max(params.retryAfterMs, doubledPrev));
    }

    if (
        params.serverNextPollAfterMs !== undefined &&
        params.serverNextPollAfterMs !== null &&
        Number.isFinite(params.serverNextPollAfterMs)
    ) {
        if (params.serverNextPollAfterMs <= 0) return 0;
        return clampPollDelay(params.serverNextPollAfterMs);
    }

    const elapsedMs = Math.max(
        0,
        params.elapsedMs ?? Math.max(0, params.attempt) * 4000,
    );
    const m = String(params.method || '').trim().toLowerCase();

    if (m === 'mpesa' || m === 'emola' || m === 'mb_way') {
        if (elapsedMs < 45_000) return 3500;
        if (elapsedMs < 120_000) return 5500;
        return 9000;
    }
    if (['card', 'payfast', 'satispay', 'bancontact', 'eps', 'amazon_pay'].includes(m)) {
        if (elapsedMs < 30_000) return 3000;
        if (elapsedMs < 120_000) return 6000;
        return 10000;
    }
    if (m === 'pix') {
        if (elapsedMs < 45_000) return 4000;
        if (elapsedMs < 180_000) return 8000;
        return 12000;
    }
    if (m === 'crypto') {
        if (elapsedMs < 60_000) return 6000;
        if (elapsedMs < 300_000) return 10000;
        return 15000;
    }

    if (elapsedMs < 45_000) return 4000;
    if (elapsedMs < 180_000) return 7500;
    return 12000;
}

/**
 * Extracts rate-limit backoff delay (in ms) from an HTTP 429 Axios error.
 */
export function parseRetryAfterHeader(error: any): number | null {
    const status = error?.response?.status;
    if (status !== 429) return null;

    const headers = error?.response?.headers || {};
    const rawHeader =
        headers['retry-after'] ??
        headers['Retry-After'] ??
        error?.response?.data?.retryAfterMs;

    if (rawHeader !== undefined && rawHeader !== null) {
        const numeric = Number(rawHeader);
        if (Number.isFinite(numeric) && numeric > 0) {
            return numeric < 1000 ? numeric * 1000 : numeric;
        }
        const dateMs = Date.parse(String(rawHeader));
        if (Number.isFinite(dateMs)) {
            const diff = dateMs - Date.now();
            if (diff > 0) return diff;
        }
    }

    return 10_000;
}

const FAILURE_QUERY_VALUES = new Set([
    'failed',
    'fail',
    'cancelled',
    'canceled',
    'expired',
    'error',
    'declined',
    'rejected',
    'timeout',
]);

export function detectCallbackFailureFromSearch(
    searchParams: URLSearchParams,
): CallbackFailureDetection {
    const candidates = [
        searchParams.get('payment_status'),
        searchParams.get('payment_callback'),
        searchParams.get('status'),
    ];
    const cancelledFlag = String(
        searchParams.get('cancelled') || searchParams.get('canceled') || '',
    )
        .trim()
        .toLowerCase();

    const reason = String(
        searchParams.get('payment_reason') ||
            searchParams.get('reason') ||
            searchParams.get('error') ||
            searchParams.get('message') ||
            '',
    ).trim();

    if (cancelledFlag === '1' || cancelledFlag === 'true') {
        return { isFailed: true, statusCode: 'cancelled', reason: reason || 'cancelled' };
    }

    for (const raw of candidates) {
        const norm = String(raw || '').trim().toLowerCase();
        if (norm && FAILURE_QUERY_VALUES.has(norm)) {
            return { isFailed: true, statusCode: norm, reason: reason || norm };
        }
    }

    if (searchParams.get('error')) {
        return { isFailed: true, statusCode: 'error', reason: reason || 'failed' };
    }

    return { isFailed: false, statusCode: '', reason };
}

export function buildCheckoutFailureUrl(params: {
    localizePath?: (path: string) => string;
    subscriptionId?: string;
    method?: string;
    tier?: string;
    cycle?: string;
    reason?: string;
}): string {
    const basePath = params.localizePath ? params.localizePath('/checkout') : '/checkout';
    const qs = new URLSearchParams();
    qs.set('payment_status', 'failed');
    if (params.subscriptionId) qs.set('subscription_id', params.subscriptionId);
    if (params.method) qs.set('method', params.method);
    if (params.tier) qs.set('tier', params.tier);
    if (params.cycle) qs.set('cycle', params.cycle);
    if (params.reason) qs.set('payment_reason', params.reason.slice(0, 220));
    const sep = basePath.includes('?') ? '&' : '?';
    return `${basePath}${sep}${qs.toString()}`;
}

const EPAY_FAILURE_COPY: Record<
    string,
    { pt: { title: string; message: string }; en: { title: string; message: string } }
> = {
    customer_cancelled: {
        pt: {
            title: 'Cancelado no Telemóvel',
            message:
                'Cancelou o pagamento no seu telemóvel. Nenhuma cobrança foi feita — pode tentar novamente quando quiser.',
        },
        en: {
            title: 'Cancelled on Phone',
            message:
                'You cancelled the payment on your phone. No charge was made—you can try again anytime.',
        },
    },
    customer_timeout: {
        pt: {
            title: 'Tempo Limite Expirado',
            message:
                'O tempo para confirmar o PIN no telemóvel expirou. Tente novamente e confirme a notificação USSD.',
        },
        en: {
            title: 'Confirmation Timed Out',
            message:
                'You did not enter your PIN in time on your phone. Please retry and approve the USSD prompt.',
        },
    },
    insufficient_funds: {
        pt: {
            title: 'Saldo Insuficiente',
            message:
                'Saldo insuficiente na sua carteira móvel para concluir este pagamento. Reforce a conta ou escolha outro método.',
        },
        en: {
            title: 'Insufficient Balance',
            message:
                'Insufficient funds in your mobile wallet to complete this payment. Top up or use another method.',
        },
    },
    pin_incorrect: {
        pt: {
            title: 'PIN Incorreto',
            message:
                'O PIN introduzido na carteira está incorreto. Tente novamente com o PIN correto.',
        },
        en: {
            title: 'Incorrect PIN',
            message:
                'The PIN entered for your wallet was incorrect. Please try again with the right PIN.',
        },
    },
    customer_declined: {
        pt: {
            title: 'Recusado na Carteira',
            message:
                'Pagamento recusado pelo cliente ou pela carteira (verifique o saldo, o PIN ou a aprovação no telemóvel).',
        },
        en: {
            title: 'Declined by Wallet',
            message:
                'The payment was declined by your wallet or on your phone (check your balance, PIN, or prompt).',
        },
    },
    duplicate_attempt: {
        pt: {
            title: 'Tentativa Duplicada',
            message:
                'Já existe uma tentativa com este número há menos de 60 segundos. Aguarde um minuto antes de tentar novamente.',
        },
        en: {
            title: 'Duplicate Attempt',
            message:
                'Another payment attempt was made with this number within 60 seconds. Please wait a minute and retry.',
        },
    },
    wallet_not_registered: {
        pt: {
            title: 'Carteira Não Registada',
            message:
                'Este número de telefone não possui uma carteira móvel registada no método selecionado.',
        },
        en: {
            title: 'Wallet Not Registered',
            message:
                'This phone number does not have an active mobile wallet registered for the selected method.',
        },
    },
    wallet_restricted: {
        pt: {
            title: 'Carteira Restrita',
            message:
                'A conta desta carteira móvel tem uma restrição ativa na operadora. Contacte a operadora ou use outro método.',
        },
        en: {
            title: 'Wallet Restricted',
            message:
                'This mobile wallet account currently has an operator restriction. Contact your carrier or choose another method.',
        },
    },
    invalid_phone: {
        pt: {
            title: 'Número Inválido',
            message:
                'O número de telefone informado é inválido. Verifique os 9 dígitos de Moçambique (84/85/86/87) e tente novamente.',
        },
        en: {
            title: 'Invalid Phone Number',
            message:
                'The phone number entered is invalid. Please check your 9-digit number and try again.',
        },
    },
    amount_over_limit: {
        pt: {
            title: 'Valor Acima do Limite',
            message:
                'O valor ultrapassa o teto permitido pela sua carteira móvel. Ajuste o limite ou pague com Cartão.',
        },
        en: {
            title: 'Amount Over Wallet Limit',
            message:
                'The amount exceeds your mobile wallet transaction limit. Please adjust the limit or pay by card.',
        },
    },
    operator_declined: {
        pt: {
            title: 'Recusado pela Operadora',
            message:
                'A transação foi recusada pela operadora móvel. Tente novamente em instantes ou use outro método.',
        },
        en: {
            title: 'Declined by Operator',
            message:
                'The transaction was declined by the mobile operator. Please try again or pick another method.',
        },
    },
    operator_error: {
        pt: {
            title: 'Erro na Operadora',
            message:
                'Ocorreu um erro temporário no sistema da operadora móvel. Pode tentar novamente em alguns segundos.',
        },
        en: {
            title: 'Operator System Error',
            message:
                'A temporary error occurred in the mobile operator system. Please try again shortly.',
        },
    },
    operator_unavailable: {
        pt: {
            title: 'Operadora Indisponível',
            message:
                'A operadora móvel não respondeu a tempo. Por favor, aguarde alguns segundos e tente novamente.',
        },
        en: {
            title: 'Operator Unavailable',
            message:
                'The mobile operator did not respond in time. Please wait a few seconds and try again.',
        },
    },
    unknown: {
        pt: {
            title: 'Motivo Desconhecido',
            message:
                'A operadora não informou o motivo exato da recusa. Tente novamente ou escolha outro método de pagamento.',
        },
        en: {
            title: 'Unknown Failure Reason',
            message:
                'The provider did not report a specific failure reason. Please retry or use another payment method.',
        },
    },
};

export function resolvePaymentFailureCopy(
    reason?: string | null,
    isEn = false,
    failureCode?: string | null,
): { title: string; message: string } {
    const code = String(failureCode || '').trim().toLowerCase();
    if (code && EPAY_FAILURE_COPY[code]) {
        return isEn ? EPAY_FAILURE_COPY[code].en : EPAY_FAILURE_COPY[code].pt;
    }

    const clean = String(reason || '').trim();
    const lower = clean.toLowerCase();

    if (lower && EPAY_FAILURE_COPY[lower]) {
        return isEn ? EPAY_FAILURE_COPY[lower].en : EPAY_FAILURE_COPY[lower].pt;
    }

    if (lower === 'expired' || lower === 'timeout') {
        return isEn
            ? {
                  title: 'Payment Expired',
                  message:
                      'The payment window expired before confirmation. No charge was activated—please try again.',
              }
            : {
                  title: 'Pagamento Expirado',
                  message:
                      'O tempo limite do pagamento expirou antes da confirmação. Nenhum plano foi ativado—tente novamente.',
              };
    }

    if (lower === 'cancelled' || lower === 'canceled') {
        return isEn
            ? {
                  title: 'Payment Cancelled',
                  message:
                      'Your payment was cancelled before completion. You can retry with this method or select another option.',
              }
            : {
                  title: 'Pagamento Cancelado',
                  message:
                      'O pagamento foi cancelado antes da conclusão. Você pode tentar novamente ou escolher outro método.',
              };
    }

    if (lower === 'missing_reference') {
        return isEn
            ? {
                  title: 'Payment Not Confirmed',
                  message:
                      'We could not identify a confirmed payment for this return. Please retry your checkout.',
              }
            : {
                  title: 'Pagamento Não Confirmado',
                  message:
                      'Não foi possível confirmar uma transação válida neste retorno. Tente realizar o pagamento novamente.',
              };
    }

    if (
        clean &&
        !['failed', 'error', 'declined', 'rejected'].includes(lower) &&
        clean.length <= 220
    ) {
        return {
            title: isEn ? 'Payment Unsuccessful' : 'Pagamento Não Sucedido',
            message: clean,
        };
    }

    return isEn
        ? {
              title: 'Payment Unsuccessful',
              message:
                  'Your payment could not be completed or was declined by the provider. Please try again or pick another payment method.',
          }
        : {
              title: 'Pagamento Não Sucedido',
              message:
                  'O pagamento não foi concluído ou foi recusado pela operadora. Tente novamente ou escolha outro método de pagamento.',
          };
}
