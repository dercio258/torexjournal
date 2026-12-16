const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
require('dotenv').config();

class BrowserManager {
  constructor() {
    /** @type {Map<string, Object>} */
    this.sessions = new Map();
    this.sharedBrowser = null;
    this.isLaunching = false;
    this.screenshotDir = path.resolve(process.env.SCREENSHOT_DIR || './screenshots');
  }

  /**
   * Obtém uma instância persistente (aquecida) do Chromium para máxima velocidade
   */
  async getSharedBrowser() {
    if (this.sharedBrowser && this.sharedBrowser.isConnected()) {
      return this.sharedBrowser;
    }

    if (this.isLaunching) {
      // Aguarda lançamento concorrente
      while (this.isLaunching) {
        await new Promise(r => setTimeout(r, 100));
      }
      if (this.sharedBrowser && this.sharedBrowser.isConnected()) {
        return this.sharedBrowser;
      }
    }

    this.isLaunching = true;
    try {
      const headless = process.env.HEADLESS !== 'false';
      console.log(`[BrowserManager] Inicializando navegador Playwright persistente (headless: ${headless})...`);

      this.sharedBrowser = await chromium.launch({
        headless: headless,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu'
        ]
      });

      this.sharedBrowser.on('disconnected', () => {
        console.warn('[BrowserManager] Navegador persistente desconectado. Será recriado na próxima requisição.');
        this.sharedBrowser = null;
      });

      return this.sharedBrowser;
    } finally {
      this.isLaunching = false;
    }
  }

  /**
   * Pré-aquece o navegador na inicialização do servidor
   */
  async warmup() {
    try {
      await this.getSharedBrowser();
      console.log('⚡ [BrowserManager] Chromium persistente aquecido e pronto!');
    } catch (e) {
      console.warn('⚠️ [BrowserManager] Falha no pré-aquecimento do navegador:', e.message);
    }
  }

  generateSessionId() {
    return `sess_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  }

  /**
   * Extrai o ID da transação da ePay a partir da URL do checkout
   * Exemplo: https://checkout.epay.co.mz/p/01m41teetdnmth3vb33f90b8se -> 01m41teetdnmth3vb33f90b8se
   */
  extractTransactionId(url) {
    if (!url) return null;
    const match = url.match(/\/p\/([a-zA-Z0-9]+)/);
    return match ? match[1] : null;
  }

  /**
   * FLUXO ULTRA-RÁPIDO & FLUIDO:
   * Abre o checkout, preenche os dados, clica em submeter e retorna imediatamente o ID da transação
   * Sem overhead de screenshots, com reutilização do Chromium e contextos isolados.
   */
  async fastCheckoutAndSubmit(options = {}) {
    const startTime = Date.now();
    const {
      checkout_url,
      payment_type = 'M', // 'M' = M-Pesa, 'E' = E-Mola
      buyer_name = process.env.DEFAULT_BUYER_NAME || 'Teste RatixPay',
      buyer_phone = process.env.DEFAULT_BUYER_PHONE || '843357697',
      buyer_email = process.env.DEFAULT_BUYER_EMAIL || 'cliente@exemplo.com'
    } = options;

    if (!checkout_url) {
      throw new Error('Parâmetro "checkout_url" é obrigatório.');
    }

    const transactionId = this.extractTransactionId(checkout_url);
    const browser = await this.getSharedBrowser();

    // Cria contexto isolado e leve
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      ignoreHTTPSErrors: true
    });

    // Bloquear ativos pesados desnecessários para acelerar o carregamento em até 10x
    await context.route('**/*.{png,jpg,jpeg,gif,webp,svg,woff,woff2,ttf,otf,ico,mp4,webm}', route => route.abort());
    await context.route('**/{google-analytics,analytics,googletagmanager,facebook,hotjar}**', route => route.abort());

    const page = await context.newPage();

    // Normaliza tipo de pagamento (M = M-Pesa, E = e-Mola)
    const normType = String(payment_type).trim().toUpperCase();
    const isEmola = normType === 'E' || normType.includes('EMOLA') || normType.includes('E-MOLA') || normType.includes('MOLA');
    const selectedType = isEmola ? 'E' : 'M';
    const paymentLabel = isEmola ? 'e-Mola' : 'M-Pesa';

    try {
      console.log(`[FastCheckout] Acessando ${checkout_url} (Transação: ${transactionId})...`);

      // 1. Carregamento ultra-rápido: navega com waitUntil 'commit' e aguarda campos essenciais
      try {
        await page.goto(checkout_url, { waitUntil: 'commit', timeout: 18000 });
      } catch (commitErr) {
        console.warn(`⚠️ [FastCheckout] Aviso na navegação direta (${commitErr.message}), tentando domcontentloaded...`);
        await page.goto(checkout_url, { waitUntil: 'domcontentloaded', timeout: 25000 });
      }

      // Aguarda formulário ficar disponível
      await page.locator('#buyer_phone, input[name="payment_type"]').first().waitFor({ state: 'attached', timeout: 15000 });

      // 2. Seleciona o método de pagamento (M-Pesa 'M' ou e-Mola 'E')
      console.log(`[FastCheckout] Selecionando método de pagamento: ${paymentLabel} (value: "${selectedType}")...`);
      const labelSelector = `label.method-option:has(input[value="${selectedType}"])`;
      const radioSelector = `input[name="payment_type"][value="${selectedType}"]`;

      const label = page.locator(labelSelector);
      if (await label.count() > 0) {
        await label.first().click();
      } else {
        const radio = page.locator(radioSelector);
        await radio.waitFor({ state: 'attached', timeout: 8000 });
        await radio.check({ force: true });
      }

      // 3. Preenchimento instantâneo dos dados
      await page.locator('#buyer_name').fill(buyer_name);
      await page.locator('#buyer_phone').fill(buyer_phone);
      await page.locator('#buyer_email').fill(buyer_email);

      // 4. Submissão do formulário (Clica em Finalizar compra)
      console.log(`[FastCheckout] Submetendo pagamento para telefone ${buyer_phone}...`);
      const payButton = page.locator('button.pay-btn, button[type="submit"]').first();
      await payButton.waitFor({ state: 'visible', timeout: 6000 });

      // Aguarda resposta da rede da ePay (/pay) e clique simultâneo sem travar navegação
      const [payResponse] = await Promise.all([
        page.waitForResponse(
          res => res.url().includes('/pay') || res.status() === 200 || res.status() === 302,
          { timeout: 15000 }
        ).catch(() => null),
        payButton.click({ noWaitAfter: true })
      ]);

      // Breve estabilização para confirmação e redirecionamento inicial do gateway
      await page.waitForTimeout(3000);
      const finalUrl = page.url();
      const finalTransactionId = this.extractTransactionId(finalUrl) || transactionId;
      const durationMs = Date.now() - startTime;

      // Verificar se o gateway retornou mensagem de erro no corpo da página
      const pageText = await page.evaluate(() => document.body ? document.body.innerText : '').catch(() => '');
      if (pageText.includes('Método de pagamento indisponível')) {
        console.warn(`⚠️ [FastCheckout] ePay recusou o método: "Método de pagamento indisponível."`);
        await context.close().catch(() => {});
        throw new Error(`O método de pagamento selecionado (${paymentLabel}) está indisponível na ePay no momento.`);
      }

      console.log(`[FastCheckout] Pedido submetido à ePay com sucesso em ${durationMs}ms! Transação: ${finalTransactionId}`);
      console.log(`ℹ️ [FastCheckout] A página de checkout da ePay será MANTIDA ABERTA até a confirmação do pagamento.`);

      // Registra a sessão ativa com o contexto e página ABERTOS
      const session = {
        id: finalTransactionId,
        transactionId: finalTransactionId,
        context,
        page,
        status: 'waiting_pin',
        checkoutUrl: checkout_url,
        currentUrl: finalUrl,
        paymentType: paymentLabel,
        buyerPhone: buyer_phone,
        submittedAt: new Date().toISOString()
      };
      this.sessions.set(finalTransactionId, session);

      // Inicia o monitoramento contínuo: NUNCA fecha o checkout antes de ter confirmação de pagamento
      const monitorPromise = this.monitorCheckoutPageConfirmation(session);
      session.monitorPromise = monitorPromise;

      // Se wait_for_confirmation for explicitamente solicitado, aguarda até confirmar
      if (options.wait_for_confirmation) {
        console.log(`⏳ [FastCheckout] Aguardando confirmação síncrona na página da ePay...`);
        const confirmResult = await monitorPromise;
        return {
          status: confirmResult.status === 'paid' ? 'success' : confirmResult.status,
          transaction_id: finalTransactionId,
          checkout_url,
          current_url: page.url(),
          payment_type: paymentLabel,
          customer: {
            name: buyer_name,
            phone: buyer_phone,
            email: buyer_email
          },
          duration_ms: Date.now() - startTime,
          confirmed_on_page: confirmResult.status === 'paid',
          submitted_at: session.submittedAt
        };
      }

      // Por padrão: responde imediatamente para que o frontend da RatixPay exiba o modal com o temporizador (01:08)
      // ENQUANTO o navegador Playwright mantém a página da ePay 100% ABERTA e ativa esperando o PIN e confirmação!
      return {
        status: 'success',
        transaction_id: finalTransactionId,
        checkout_url,
        current_url: finalUrl,
        payment_type: payment_type === 'M' ? 'M-Pesa' : (payment_type === 'E' ? 'E-Mola' : payment_type),
        customer: {
          name: buyer_name,
          phone: buyer_phone,
          email: buyer_email
        },
        network_status: payResponse ? payResponse.status() : 200,
        duration_ms: durationMs,
        waiting_pin: true,
        submitted_at: session.submittedAt
      };

    } catch (err) {
      // Em caso de erro na navegação ou preenchimento inicial, fecha o contexto
      console.error(`❌ [FastCheckout] Erro na submissão do checkout: ${err.message}`);
      await context.close().catch(() => {});
      throw err;
    }
  }

  /**
   * Monitora a página de checkout da ePay até que o pagamento seja confirmado
   * NUNCA fecha a página antes de detectar a confirmação, cancelamento ou timeout seguro.
   */
  async monitorCheckoutPageConfirmation(session) {
    const { page, context, transactionId, checkoutUrl } = session;
    const maxWaitMs = 180000; // 3 minutos (tempo máximo de espera pelo PIN no telemóvel)
    const startTime = Date.now();

    console.log(`👁️ [ePay Checkout Monitor] Iniciando monitoramento contínuo da página para transação: ${transactionId}`);
    console.log(`ℹ️ [ePay Checkout Monitor] A página permanecerá ABERTA aguardando o cliente digitar o PIN no telemóvel...`);

    return new Promise((resolve) => {
      let isResolved = false;

      const finish = async (status, details = {}) => {
        if (isResolved) return;
        isResolved = true;
        clearInterval(pollInterval);
        clearTimeout(timeoutTimer);

        session.status = status;
        session.completedAt = new Date().toISOString();
        session.durationMs = Date.now() - startTime;

        if (status === 'paid') {
          console.log(`🎉 [ePay Checkout Monitor] PAGAMENTO CONFIRMADO COM SUCESSO NA PÁGINA DE CHECKOUT! (Transação: ${transactionId}, Duração: ${session.durationMs}ms)`);
          
          // Manter a página aberta por mais 8 segundos para garantir que qualquer redirecionamento,
          // script de tracking da ePay ou webhook em segundo plano seja concluído com êxito
          setTimeout(async () => {
            console.log(`🧹 [ePay Checkout Monitor] Fechando página e contexto após confirmação total (${transactionId}).`);
            try {
              await page.close().catch(() => {});
              await context.close().catch(() => {});
              this.sessions.delete(transactionId);
            } catch {}
          }, 8000);

        } else {
          console.log(`⚠️ [ePay Checkout Monitor] Monitoramento encerrado com status "${status}" (${transactionId}):`, details);
          setTimeout(async () => {
            try {
              await page.close().catch(() => {});
              await context.close().catch(() => {});
              this.sessions.delete(transactionId);
            } catch {}
          }, 3000);
        }

        resolve({
          status,
          transaction_id: transactionId,
          duration_ms: session.durationMs,
          ...details
        });
      };

      // 1. Escuta respostas de rede da página da ePay (status/polling interno da ePay)
      const responseListener = async (response) => {
        try {
          const resUrl = response.url();
          if (resUrl.includes('/status') || resUrl.includes('/check') || resUrl.includes('/verify') || resUrl.includes('/pay') || resUrl.includes('/payments/')) {
            const body = await response.text().catch(() => '');
            if (body) {
              const bodyLower = body.toLowerCase();
              if (bodyLower.includes('"paid"') || bodyLower.includes('"completed"') || bodyLower.includes('"success":true') || bodyLower.includes('"pago"')) {
                console.log(`🎯 [ePay Checkout Monitor] Resposta de rede da ePay confirmou pagamento: ${resUrl}`);
                finish('paid', { method: 'network_response', url: resUrl });
              }
            }
          }
        } catch {}
      };
      page.on('response', responseListener);

      // 2. Escuta eventos de navegação / redirecionamento da página
      page.on('framenavigated', (frame) => {
        if (frame === page.mainFrame()) {
          const navUrl = frame.url();
          if (!navUrl.includes('/p/') || navUrl.includes('status=paid') || navUrl.includes('status=success') || navUrl.includes('sucesso') || navUrl.includes('obrigado')) {
            console.log(`🎯 [ePay Checkout Monitor] Redirecionamento de sucesso detectado: ${navUrl}`);
            finish('paid', { method: 'redirect', current_url: navUrl });
          }
        }
      });

      // 3. Verificação periódica do DOM e da URL a cada 1500ms
      const pollInterval = setInterval(async () => {
        if (isResolved) return;

        try {
          const currentUrl = page.url();
          if (!currentUrl.includes('/p/') || currentUrl.includes('status=paid') || currentUrl.includes('status=success') || currentUrl.includes('sucesso') || currentUrl.includes('concluido')) {
            console.log(`🎯 [ePay Checkout Monitor] URL atual indica sucesso: ${currentUrl}`);
            finish('paid', { method: 'url_check', current_url: currentUrl });
            return;
          }

          const domCheck = await page.evaluate(() => {
            const rawText = document.body ? document.body.innerText : '';
            const text = rawText.toLowerCase();
            
            const isSuccess = 
              text.includes('pagamento confirmado') ||
              text.includes('pagamento efetuado') ||
              text.includes('pago com sucesso') ||
              text.includes('transação concluída') ||
              text.includes('obrigado pelo seu pagamento') ||
              text.includes('obrigado pelo pagamento') ||
              text.includes('status: pago') ||
              text.includes('status: paid') ||
              text.includes('status: aprovado') ||
              Boolean(document.querySelector('.payment-success, .success-badge, .alert-success, [data-status="paid"], [data-status="PAID"], .paid'));

            const isFailed = 
              text.includes('pagamento não concluído') ||
              text.includes('pagamento cancelado') ||
              text.includes('pagamento falhou') ||
              text.includes('tempo limite') ||
              text.includes('pagamento expirado') ||
              text.includes('recusado') ||
              text.includes('rejeitado') ||
              text.includes('transação cancelada') ||
              Boolean(document.querySelector('.payment-failed, .alert-danger, [data-status="failed"], [data-status="FAILED"], .cancelled, .badge.failed'));

            let failureReason = '';
            if (isFailed) {
              const hintEl = document.querySelector('.hint, .errors, .alert-danger, .error-message');
              if (hintEl) {
                failureReason = hintEl.innerText.trim();
              }
            }

            return { isSuccess, isFailed, failureReason };
          }).catch(() => null);

          if (domCheck?.isSuccess) {
            console.log(`🎯 [ePay Checkout Monitor] Texto de confirmação de pagamento encontrado no DOM da página!`);
            finish('paid', { method: 'dom_content' });
            return;
          }

          if (domCheck?.isFailed) {
            const reasonMsg = domCheck.failureReason ? ` Motivo: "${domCheck.failureReason}"` : '';
            console.log(`❌ [ePay Checkout Monitor] Falha ou cancelamento detectado no DOM da página.${reasonMsg}`);
            finish('failed', { method: 'dom_failure', reason: domCheck.failureReason });
            return;
          }

        } catch (err) {
          // Ignora se a página estiver em transição
        }
      }, 1500);

      // 4. Timeout máximo de segurança (3 minutos)
      const timeoutTimer = setTimeout(() => {
        console.warn(`⏳ [ePay Checkout Monitor] Tempo limite de espera na página da ePay atingido (180s) para transação ${transactionId}.`);
        finish('timeout', { message: 'Tempo limite de 3 minutos atingido aguardando confirmação no telemóvel.' });
      }, maxWaitMs);
    });
  }

  /**
   * Sessão manual (para backward compatibility com /browser/checkout)
   */
  async createSession(options = {}) {
    const sessionId = options.id || this.generateSessionId();
    const browser = await this.getSharedBrowser();

    const context = await browser.newContext({
      viewport: options.viewport || { width: 1280, height: 800 }
    });
    const page = await context.newPage();

    const session = {
      id: sessionId,
      context,
      page,
      status: 'idle',
      currentUrl: null,
      createdAt: new Date().toISOString(),
      lastActivity: new Date().toISOString(),
      history: [{ action: 'create', timestamp: new Date().toISOString() }],
      screenshots: []
    };

    this.sessions.set(sessionId, session);
    return {
      id: sessionId,
      status: session.status,
      message: 'Sessão do navegador criada com sucesso'
    };
  }

  getSession(sessionId) {
    if ((!sessionId || sessionId === 'latest' || sessionId === 'sess_id_aqui' || sessionId === 'COLOQUE_O_ID_AQUI') && this.sessions.size > 0) {
      const activeSessions = Array.from(this.sessions.values());
      return activeSessions[activeSessions.length - 1];
    }

    const session = this.sessions.get(sessionId);
    if (!session) {
      const available = Array.from(this.sessions.keys()).join(', ') || 'nenhuma';
      throw new Error(`Sessão "${sessionId}" não encontrada. Sessões ativas: [${available}].`);
    }
    return session;
  }

  async handleCheckout(data = {}) {
    // Se o cliente quer apenas submissão fluida direta, direciona para o fastCheckoutAndSubmit
    if (data.auto_submit !== false && process.env.ENABLE_SCREENSHOTS !== 'true') {
      return await this.fastCheckoutAndSubmit(data);
    }

    // Modo detalhado/manual
    let sessionId = data.id;
    if (!sessionId || !this.sessions.has(sessionId)) {
      const created = await this.createSession({ viewport: data.viewport });
      sessionId = created.id;
    }

    const session = this.getSession(sessionId);
    session.lastActivity = new Date().toISOString();
    session.status = 'processing';

    const {
      checkout_url,
      payment_type = 'M',
      buyer_name = process.env.DEFAULT_BUYER_NAME || 'Teste RatixPay',
      buyer_phone = process.env.DEFAULT_BUYER_PHONE || '843357697',
      buyer_email = process.env.DEFAULT_BUYER_EMAIL || 'cliente@exemplo.com',
      auto_submit = true
    } = data;

    const { page } = session;
    await page.goto(checkout_url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    session.currentUrl = page.url();

    const paymentSelector = `input[name="payment_type"][value="${payment_type}"]`;
    await page.waitForSelector(paymentSelector, { timeout: 10000 });
    await page.locator(paymentSelector).check({ force: true });

    await page.fill('#buyer_name', buyer_name);
    await page.fill('#buyer_phone', buyer_phone);
    await page.fill('#buyer_email', buyer_email);

    const transactionId = this.extractTransactionId(checkout_url);

    if (auto_submit) {
      const submitButton = page.locator('button.pay-btn, button[type="submit"]');
      await submitButton.first().click();
      await page.waitForTimeout(2000);
      session.currentUrl = page.url();
      session.status = 'submitted';
    } else {
      session.status = 'filled';
    }

    return {
      id: sessionId,
      status: session.status,
      transaction_id: transactionId,
      current_url: session.currentUrl,
      submitted: Boolean(auto_submit)
    };
  }

  async executeAction(data = {}) {
    const { id, action = 'submit', selector, timeout = 10000 } = data;
    const session = this.getSession(id);
    const { page } = session;
    session.lastActivity = new Date().toISOString();

    if (action === 'submit' || action === 'pay') {
      const targetSelector = selector || 'button.pay-btn, button[type="submit"]';
      const btn = page.locator(targetSelector);
      await btn.first().click({ timeout });
      await page.waitForTimeout(2000);
      session.currentUrl = page.url();
      session.status = 'submitted';

      return {
        id: session.id,
        status: 'submitted',
        transaction_id: this.extractTransactionId(session.currentUrl),
        current_url: session.currentUrl
      };
    }

    return { id: session.id, status: 'executed', action };
  }

  getStatus(sessionId) {
    const session = this.getSession(sessionId);
    return {
      id: session.id,
      status: session.status,
      transaction_id: this.extractTransactionId(session.currentUrl),
      current_url: session.currentUrl,
      created_at: session.createdAt,
      last_activity: session.lastActivity
    };
  }

  async closeSession(sessionId) {
    const session = this.getSession(sessionId);
    if (session.page) await session.page.close().catch(() => {});
    if (session.context) await session.context.close().catch(() => {});
    this.sessions.delete(sessionId);
    return { id: sessionId, status: 'closed' };
  }

  listSessions() {
    return Array.from(this.sessions.values()).map(s => ({
      id: s.id,
      status: s.status,
      current_url: s.currentUrl
    }));
  }
}

module.exports = { BrowserManager };
