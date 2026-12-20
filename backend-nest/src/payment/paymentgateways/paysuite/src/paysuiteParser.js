const crypto = require('crypto');

const METHOD_RULES = {
  mpesa: {
    key: 'mpesa',
    paymentType: 'M',
    radioLabelRegex: /M-Pesa/i,
    inputSelector: 'input[id^="mpesa-phone-"]',
    buttonRegex: /Pagar com M-Pesa|Pay with M-Pesa/i,
    prefixRegex: /^8[45]\d{7}$/,
    label: 'M-Pesa',
  },
  emola: {
    key: 'emola',
    paymentType: 'E',
    radioLabelRegex: /E-Mola/i,
    inputSelector: 'input[id^="emola-phone-"]',
    buttonRegex: /Pagar com E-Mola|Pay with E-Mola/i,
    prefixRegex: /^8[67]\d{7}$/,
    label: 'E-Mola',
  },
  mkesh: {
    key: 'mkesh',
    paymentType: 'K',
    radioLabelRegex: /Mkesh/i,
    inputSelector: 'input[id^="mkesh-phone-"]',
    buttonRegex: /Pagar com Mkesh|Pay with Mkesh/i,
    prefixRegex: /^8[23]\d{7}$/,
    label: 'Mkesh',
  },
};

function extractCheckoutId(url) {
  if (!url) return null;
  const match = String(url).match(/\/checkout\/([A-Za-z0-9]+)/);
  return match ? match[1] : null;
}

/**
 * PaySuite enforces letters and spaces only on payer name (`payer_name_invalid`).
 */
function sanitizePayerName(raw) {
  const cleaned = String(raw || '')
    .normalize('NFC')
    .replace(/[^\p{L}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned.length >= 2 ? cleaned : 'Cliente Torex';
}

function normalizeMozPhone(raw) {
  if (!raw) return '';
  let clean = String(raw).replace(/\D/g, '');
  if (clean.startsWith('00258') && clean.length > 9) {
    clean = clean.slice(5);
  } else if (clean.startsWith('258') && clean.length > 9) {
    clean = clean.slice(3);
  }
  if (clean.startsWith('0') && clean.length > 9) {
    clean = clean.slice(1);
  }
  return clean;
}

function resolvePaySuiteMethod(rawMethod) {
  const norm = String(rawMethod || 'mpesa').trim().toLowerCase();
  if (norm === 'e' || norm.includes('emola') || norm.includes('e-mola') || norm.includes('mola')) {
    return METHOD_RULES.emola;
  }
  if (norm === 'k' || norm.includes('mkesh') || norm.includes('m-kesh')) {
    return METHOD_RULES.mkesh;
  }
  return METHOD_RULES.mpesa;
}

function classifyPaySuiteDomState({ url = '', dataPageComponent = '', bodyText = '', alertText = '' } = {}) {
  const lowerUrl = String(url || '').toLowerCase();
  const lowerComp = String(dataPageComponent || '').toLowerCase();
  const lowerBody = String(bodyText || '').toLowerCase();
  const lowerAlert = String(alertText || '').toLowerCase();
  const combinedError = `${lowerAlert} ${lowerBody}`;

  if (
    lowerUrl.includes('/success') ||
    lowerComp === 'checkout/success' ||
    lowerBody.includes('pagamento realizado com sucesso') ||
    lowerBody.includes('payment completed successfully') ||
    lowerBody.includes('your payment was processed successfully') ||
    lowerBody.includes('seu pagamento foi processado com sucesso') ||
    lowerBody.includes('pagamento bem-sucedido') ||
    lowerBody.includes('payment successful! redirecting')
  ) {
    return {
      state: 'paid',
      failureCode: null,
      failureMessage: null,
    };
  }

  if (
    combinedError.includes('tempo de espera excedido') ||
    combinedError.includes('waiting time exceeded') ||
    combinedError.includes('timeout')
  ) {
    return {
      state: 'timeout',
      failureCode: 'customer_timeout',
      failureMessage:
        String(alertText || '').trim() ||
        'O tempo para confirmar o PIN no telemóvel expirou. Tente novamente.',
    };
  }

  const failureMarkers = [
    'pagamento não aprovado',
    'pagamento nao aprovado',
    'payment not approved',
    'erro ao processar pagamento',
    'error processing payment',
    'ocorreu um erro ao processar seu pagamento',
    'an error occurred while processing your payment',
    'não foi possível verificar o status do pagamento',
    'could not verify payment status',
    'cancelado',
    'cancelled',
    'saldo insuficiente',
    'insufficient funds',
  ];

  const matchedFailure = failureMarkers.find((marker) => combinedError.includes(marker));
  if (matchedFailure) {
    let failureCode = 'operator_declined';
    if (matchedFailure.includes('saldo') || matchedFailure.includes('insufficient')) {
      failureCode = 'insufficient_funds';
    } else if (matchedFailure.includes('cancel')) {
      failureCode = 'customer_cancelled';
    } else if (matchedFailure.includes('status')) {
      failureCode = 'status_check_failed';
    }
    return {
      state: 'failed',
      failureCode,
      failureMessage:
        String(alertText || '').trim() ||
        'Pagamento não aprovado ou cancelado. Verifique o saldo/PIN e tente novamente.',
    };
  }

  return {
    state: 'waiting',
    failureCode: null,
    failureMessage: null,
  };
}

function signInternalCallback(secret, rawBody, timestampSec = Math.floor(Date.now() / 1000)) {
  const bodyStr = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody || {});
  const hmac = crypto
    .createHmac('sha256', String(secret || ''))
    .update(`${timestampSec}.${bodyStr}`)
    .digest('hex');
  return `t=${timestampSec},v1=${hmac}`;
}

module.exports = {
  METHOD_RULES,
  extractCheckoutId,
  sanitizePayerName,
  normalizeMozPhone,
  resolvePaySuiteMethod,
  classifyPaySuiteDomState,
  signInternalCallback,
};
