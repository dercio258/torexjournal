require('dotenv').config();

class EPayClient {
  /**
   * @param {Object} [config]
   * @param {string} [config.apiKey]
   * @param {string} [config.baseUrl]
   */
  constructor(config = {}) {
    this.apiKey = config.apiKey || process.env.EPAY_API_KEY;
    this.baseUrl = (config.baseUrl || process.env.EPAY_BASE_URL || 'https://checkout.epay.co.mz/api/v1').replace(/\/$/, '');

    if (!this.apiKey) {
      console.warn('[ePayClient] Aviso: EPAY_API_KEY não foi configurada.');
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
      return_url: paymentData.return_url || process.env.DEFAULT_RETURN_URL,
      callback_url: paymentData.callback_url || process.env.DEFAULT_CALLBACK_URL
    };

    console.log(`[ePayClient] Criando pagamento para referência "${payload.external_reference}" no valor de ${payload.amount} ${payload.currency}...`);

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const responseData = await response.json().catch(() => null);

    if (!response.ok) {
      const errorMsg = responseData?.message || response.statusText || 'Erro desconhecido';
      throw new Error(`Falha ao criar pagamento na ePay (${response.status}): ${errorMsg} - Detalhes: ${JSON.stringify(responseData)}`);
    }

    console.log(`[ePayClient] Pagamento criado com sucesso! ID: ${responseData.id}, Status: ${responseData.status}`);
    console.log(`[ePayClient] URL de Checkout: ${responseData.payment_url}`);

    return responseData;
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
