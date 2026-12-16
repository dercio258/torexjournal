const { chromium } = require('playwright');

(async () => {
  console.log('Iniciando launch...');
  const browser = await chromium.launch({ headless: true });
  console.log('Navegador lançado com sucesso!');
  const page = await browser.newPage();
  console.log('Página criada!');
  await page.goto('https://checkout.epay.co.mz/p/01m41teetdnmth3vb33f90b8se', { waitUntil: 'domcontentloaded' });
  console.log('URL carregada:', page.url());
  await browser.close();
  console.log('Fechado com sucesso!');
})();
