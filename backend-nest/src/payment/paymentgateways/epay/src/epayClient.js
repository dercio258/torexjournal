const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env'), override: false });
dotenv.config({ path: path.resolve(__dirname, '../../../../.env'), override: false });

class EPayClient {
  /**
   * @param {Object} [config]
   * @param {string} [config.apiKey]
   * @param {string} [config.baseUrl]
   */
  constructor(config = {}) {
    this.apiKey = config.apiKey || process.env.EPAY_SECRET_KEY || process.env.EPAY_API_KEY;
    this.baseUrl = (config.baseUrl || process.env.EPAY_BASE_URL || 'https://checkout.epay.co.mz/api/v1').replace(/\/$/, '');

    if (!this.apiKey) {
      console.warn('[ePayClient] Aviso: EPAY_SECRET_KEY / EPAY_API_KEY não foi configurada.');
    }
  }

  /**
   * Cria uma sessão de pagamento na ePay
   * @param {Object} paymentData
   * @param {number} paymentData.amount - Valor da cobrança (ex: 2 ou 100)
   * @param {string} [paymentData.currency="MZN"] - Moeda (padrão: MZN)
   * @param {string} paymentData.description - Descrição do item/serviço
   * @param {string} paymentData.external_reference - Referência do pedido no RatixPay (ex: order-1042)
   * @param {string} [paymentData.customer_email] - E-mail do cliente
   * @param {string} [paymentData.return_url] - URL de redirecionamento após pagamento
   * @param {string} [paymentData.callback_url] - Webhook URL para receber notificações de status
   * @returns {Promise<Object>} Resposta da API ePay contendo id, status, payment_url, etc.
   */
  async createPayment(paymentData) {
    const url = `${this.baseUrl}/payments`;

    const payload = {
      amount: paymentData.amount,
      currency: paymentData.currency || process.env.DEFAULT_CURRENCY || 'MZN',
      description: paymentData.description,
      external_reference: paymentData.external_reference,
      customer_email: paymentData.customer_email || process.env.DEFAULT_BUYER_EMAIL,
      ...(paymentData.customer_name ? { customer_name: paymentData.customer_name } : {}),
      ...(paymentData.customer_phone ? { customer_phone: paymentData.customer_phone } : {}),
      ...(paymentData.payment_type ? { payment_type: paymentData.payment_type } : {}),
    };

    const callbackCandidate = String(
      paymentData.callback_url ||
        process.env.EPAY_CALLBACK_URL ||
        process.env.DEFAULT_CALLBACK_URL ||
        '',
    ).trim();
    if (callbackCandidate.startsWith('https://')) {
      payload.callback_url = callbackCandidate;
    }

    const returnCandidate = String(
      paymentData.return_url ||
        process.env.EPAY_RETURN_URL ||
        process.env.DEFAULT_RETURN_URL ||
        '',
    ).trim();
    if (returnCandidate.startsWith('https://')) {
      payload.return_url = returnCandidate;
    }

    console.log(`[ePayClient] Criando pagamento para referência "${payload.external_reference}" no valor de ${payload.amount} ${payload.currency}...`);

    const headers = {
      'Authorization': `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (payload.external_reference) {
      headers['Idempotency-Key'] = String(payload.external_reference);
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });

    const responseData = await response.json().catch(() => null);

    if (!response.ok) {
      const errorMsg = responseData?.message || response.statusText || 'Erro desconhecido';
      throw new Error(`Falha ao criar pagamento na ePay (${response.status}): ${errorMsg} - Detalhes: ${JSON.stringify(responseData)}`);
    }

    const normalized = responseData?.data && typeof responseData.data === 'object'
      ? responseData.data
      : responseData;

    console.log(`[ePayClient] Pagamento criado com sucesso! ID: ${normalized?.id || normalized?.payment_id}, Status: ${normalized?.status}`);

    return normalized;
  }

  /**
   * Consulta o status de um pagamento pelo ID
   * @param {string} paymentId
   * @returns {Promise<Object>}
   */
  async getPayment(paymentId) {
    const url = `${this.baseUrl}/payments/${paymentId}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Accept': 'application/json'
      }
    });

    const responseData = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(`Falha ao consultar pagamento ${paymentId} (${response.status}): ${JSON.stringify(responseData)}`);
    }

    return responseData;
  }
}

module.exports = { EPayClient };
