require('dotenv').config();
const { EPayClient } = require('./epayClient');
const { automateCheckout } = require('./checkoutAutomation');

async function run() {
  const args = process.argv.slice(2);
  let checkoutUrl = args.find(arg => arg.startsWith('http://') || arg.startsWith('https://'));

  console.log('==================================================');
  console.log('   RatixPay / ePay Checkout Automation (Playwright)');
  console.log('==================================================\n');

  try {
    const client = new EPayClient();

    // Se nenhuma URL de checkout foi fornecida diretamente no terminal, cria um pagamento via API
    if (!checkoutUrl) {
      const orderRef = `order-${Date.now().toString().slice(-4)}`;
      console.log(`[Fluxo] Nenhuma URL informada. Gerando novo pagamento na ePay (${orderRef})...`);

      const payment = await client.createPayment({
        amount: 2, // 2 MZN para teste
        currency: 'MZN',
        description: 'Teste de Integração Playwright RatixPay',
        external_reference: orderRef,
        customer_email: process.env.DEFAULT_BUYER_EMAIL || 'cliente@exemplo.com'
      });

      checkoutUrl = payment.payment_url;
      console.log(`[Fluxo] Pagamento gerado com sucesso!`);
      console.log(`[Fluxo] ID: ${payment.id}`);
      console.log(`[Fluxo] URL: ${checkoutUrl}\n`);
    } else {
      console.log(`[Fluxo] Usando URL de checkout existente: ${checkoutUrl}\n`);
    }

    // Executa a automação no Playwright
    console.log('[Fluxo] Iniciando automação com Playwright...');
    const result = await automateCheckout({
      checkoutUrl,
      paymentType: 'M', // M-Pesa
      buyerName: process.env.DEFAULT_BUYER_NAME || 'Teste RatixPay',
      buyerPhone: process.env.DEFAULT_BUYER_PHONE || '843357697',
      buyerEmail: process.env.DEFAULT_BUYER_EMAIL || 'cliente@exemplo.com',
      autoSubmit: process.env.AUTO_SUBMIT_PAYMENT === 'true',
      headless: process.env.HEADLESS === 'true'
    });

    console.log('\n==================================================');
    console.log('   Automação concluída com sucesso!');
    console.log('==================================================');
    console.log(`- Status: ${result.success ? 'OK' : 'Falha'}`);
    if (result.screenshots.filled) {
      console.log(`- Screenshot preenchido: ${result.screenshots.filled}`);
    }
    if (result.screenshots.submitted) {
      console.log(`- Screenshot finalizado: ${result.screenshots.submitted}`);
    }
    console.log('==================================================\n');

  } catch (err) {
    console.error('\n[ERRO NO FLUXO]:', err.message);
    process.exit(1);
  }
}

run();
