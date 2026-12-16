const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

/**
 * Automação de Checkout da ePay via Playwright
 * @param {Object} options
 * @param {string} options.checkoutUrl - URL de pagamento gerada pela ePay (ex: https://checkout.epay.co.mz/p/...)
 * @param {string} [options.paymentType='M'] - Tipo de pagamento: 'M' para M-Pesa, 'E' para E-Mola, etc.
 * @param {string} [options.buyerName] - Nome completo do comprador
 * @param {string} [options.buyerPhone] - Número de telefone (ex: 843357697 ou 85xxxxxxx)
 * @param {string} [options.buyerEmail] - E-mail do cliente
 * @param {boolean} [options.headless] - Se deve rodar sem interface gráfica
 * @param {boolean} [options.autoSubmit] - Se deve clicar em 'Finalizar compra'
 * @param {number} [options.waitForTimeout=4000] - Tempo de espera em ms antes de fechar o navegador
 * @returns {Promise<Object>} Resultado da automação
 */
async function automateCheckout(options = {}) {
  const {
    checkoutUrl,
    paymentType = 'M',
    buyerName = process.env.DEFAULT_BUYER_NAME || 'Teste RatixPay',
    buyerPhone = process.env.DEFAULT_BUYER_PHONE || '843357697',
    buyerEmail = process.env.DEFAULT_BUYER_EMAIL || 'cliente@exemplo.com',
    headless = process.env.HEADLESS === 'true',
    autoSubmit = process.env.AUTO_SUBMIT_PAYMENT === 'true',
    waitForTimeout = 4000
  } = options;

  if (!checkoutUrl) {
    throw new Error('[Playwright] A "checkoutUrl" é obrigatória para executar a automação.');
  }

  // Cria pasta de screenshots caso não exista
  const screenshotDir = path.resolve(process.env.SCREENSHOT_DIR || './screenshots');
  if (!fs.existsSync(screenshotDir)) {
    fs.mkdirSync(screenshotDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  console.log(`[Playwright] Iniciando navegador (headless: ${headless})...`);

  const browser = await chromium.launch({
    headless: headless
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 }
  });

  const page = await context.newPage();

  const results = {
    checkoutUrl,
    buyerName,
    buyerPhone,
    buyerEmail,
    paymentType,
    autoSubmit,
    screenshots: {}
  };

  try {
    console.log(`[Playwright] Acessando URL de checkout: ${checkoutUrl}`);
    await page.goto(checkoutUrl, { waitUntil: 'networkidle', timeout: 30000 });

    // 1. Selecionar Método de Pagamento (ex: M-Pesa 'M')
    console.log(`[Playwright] Selecionando método de pagamento (tipo: ${paymentType})...`);
    const paymentSelector = `input[name="payment_type"][value="${paymentType}"]`;
    await page.waitForSelector(paymentSelector, { timeout: 10000 });
    await page.locator(paymentSelector).check();

    // 2. Preencher formulário de identificação
    console.log('[Playwright] Preenchendo dados do comprador...');
    await page.waitForSelector('#buyer_name', { timeout: 5000 });
    await page.fill('#buyer_name', buyerName);

    await page.waitForSelector('#buyer_phone', { timeout: 5000 });
    await page.fill('#buyer_phone', buyerPhone);

    await page.waitForSelector('#buyer_email', { timeout: 5000 });
    await page.fill('#buyer_email', buyerEmail);

    console.log('[Playwright] Formulário preenchido com sucesso!');

    // Screenshot do checkout preenchido
    const filledScreenshotPath = path.join(screenshotDir, `checkout-preenchido-${timestamp}.png`);
    await page.screenshot({
      path: filledScreenshotPath,
      fullPage: true
    });
    results.screenshots.filled = filledScreenshotPath;
    console.log(`[Playwright] Captura salva: ${filledScreenshotPath}`);

    // 3. Submissão (Finalizar compra)
    if (autoSubmit) {
      console.log('[Playwright] ATENÇÃO: autoSubmit=true. Clicando no botão "Finalizar compra"...');
      const submitButton = page.locator('button.pay-btn, button[type="submit"]');
      await submitButton.first().waitFor({ state: 'visible', timeout: 5000 });
      await submitButton.first().click();

      console.log('[Playwright] Botão clicado! Aguardando resposta do checkout / ePay...');
      
      // Espera por navegação, resposta na rede ou mudança de estado
      try {
        await page.waitForLoadState('networkidle', { timeout: 15000 });
      } catch {
        console.log('[Playwright] Aguardando estabilização da página...');
      }

      await page.waitForTimeout(3000);

      // Screenshot pós-envio
      const submittedScreenshotPath = path.join(screenshotDir, `checkout-submetido-${timestamp}.png`);
      await page.screenshot({
        path: submittedScreenshotPath,
        fullPage: true
      });
      results.screenshots.submitted = submittedScreenshotPath;
      results.currentUrl = page.url();
      console.log(`[Playwright] Captura pós-submissão salva: ${submittedScreenshotPath}`);
      console.log(`[Playwright] URL final da página: ${results.currentUrl}`);
    } else {
      console.log('[Playwright] Modo seguro: AUTO_SUBMIT_PAYMENT é false. O clique final NÃO foi acionado.');
      await page.waitForTimeout(waitForTimeout);
    }

    results.success = true;
    return results;

  } catch (error) {
    console.error(`[Playwright] Erro durante a automação: ${error.message}`);
    // Tenta salvar screenshot do erro
    try {
      const errorScreenshotPath = path.join(screenshotDir, `checkout-erro-${timestamp}.png`);
      await page.screenshot({ path: errorScreenshotPath, fullPage: true });
      results.screenshots.error = errorScreenshotPath;
    } catch {}
    results.success = false;
    results.error = error.message;
    throw error;
  } finally {
    console.log('[Playwright] Fechando navegador...');
    await browser.close();
  }
}

module.exports = { automateCheckout };
