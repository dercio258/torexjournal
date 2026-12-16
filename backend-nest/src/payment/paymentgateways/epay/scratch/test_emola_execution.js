const { BrowserManager } = require('../src/browserManager');

async function test() {
  const manager = new BrowserManager();
  console.log('--- TESTANDO E-MOLA (867792543) ---');

  const result = await manager.fastCheckoutAndSubmit({
    checkout_url: 'https://checkout.epay.co.mz/p/01m41teetdnmth3vb33f90b8se',
    payment_type: 'E', // e-Mola
    buyer_name: 'Teste RatixPay e-Mola',
    buyer_phone: '867792543',
    buyer_email: 'derciomatsope9@gmail.com'
  });

  console.log('\n=========================================');
  console.log('SUCESSO NO TESTE DO E-MOLA:');
  console.log(JSON.stringify(result, null, 2));
  console.log('=========================================\n');
  process.exit(0);
}

test().catch(err => {
  console.error('\n[ERRO NO TESTE E-MOLA]:', err);
  process.exit(1);
});
