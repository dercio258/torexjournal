const http = require('http');
const path = require('path');
const dotenv = require('dotenv');
const { BrowserManager } = require('./browserManager');
const { EPayClient } = require('./epayClient');

// Load microservice .env first, then fallback to backend-nest/.env without overriding
dotenv.config({ path: path.resolve(__dirname, '../.env'), override: false });
dotenv.config({ path: path.resolve(__dirname, '../../../../.env'), override: false });

const browserManager = new BrowserManager();
const epayClient = new EPayClient();

/**
 * Lê e decodifica o corpo da requisição JSON (com suporte resiliente a aspas)
 * @param {http.IncomingMessage} req
 * @returns {Promise<Object>}
 */
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      if (!raw || raw.trim() === '') {
        return resolve({});
      }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        try {
          const sanitized = raw.replace(/'/g, '"');
          resolve(JSON.parse(sanitized));
        } catch {
          reject(new Error(`Corpo da requisição JSON inválido: ${err.message}`));
        }
      }
    });
    req.on('error', reject);
  });
}

/**
 * Envia resposta formatada em JSON
 */
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key'
  });
  res.end(JSON.stringify(data, null, 2));
}

/**
 * Middleware de Autenticação Acessível
 * Suporta:
 * 1. Header: Authorization: Bearer <TOKEN>
 * 2. Header: x-api-key: <TOKEN>
 * 3. Query Param: ?token=<TOKEN> ou ?api_key=<TOKEN>
 */
function authenticate(req, reqUrl) {
  const configuredSecret = (
    process.env.EPAY_API_SECRET_KEY ||
    process.env.API_SECRET_KEY ||
    ''
  ).trim();
  const authDisabled = String(process.env.AUTH_REQUIRED || '').toLowerCase() === 'false';
  const authRequired =
    String(process.env.AUTH_REQUIRED || '').toLowerCase() === 'true' ||
    (!authDisabled && Boolean(configuredSecret));
  if (!authRequired) return true;

  const secretKey = configuredSecret || 'ratixpay_secret_2026';

  let providedToken = null;

  const authHeader = req.headers['authorization'];
  if (authHeader) {
    if (authHeader.startsWith('Bearer ')) {
      providedToken = authHeader.slice(7).trim();
    } else {
      providedToken = authHeader.trim();
    }
  }

  if (!providedToken && req.headers['x-api-key']) {
    providedToken = req.headers['x-api-key'].trim();
  }

  if (!providedToken) {
    providedToken = reqUrl.searchParams.get('token') || reqUrl.searchParams.get('api_key');
  }

  return providedToken === secretKey;
}

const server = http.createServer(async (req, res) => {
  // CORS Preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key'
    });
    return res.end();
  }

  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;
  const method = req.method.toUpperCase();

  try {
    // ------------------------------------------------------------------------
    // HEALTH CHECK & DOCS (Público)
    // ------------------------------------------------------------------------
    if (method === 'GET' && pathname === '/') {
      return sendJson(res, 200, {
        service: 'RatixPay - ePay High Performance Checkout API',
        version: '2.0.0',
        auth_required: process.env.AUTH_REQUIRED === 'true',
        endpoints: {
          'POST /api/v1/checkout': 'Recebe pedido, preenche e submete no Playwright (Retorna 201 Created)',
          'POST /api/auth/verify': 'Valida se o token de autenticação está correto',
          'POST /browser/checkout': 'Alias compatível para preenchimento de checkout',
          'GET  /browser/status/:id': 'Consulta o status de uma sessão ativa',
          'GET  /browser/sessions': 'Lista sessões ativas'
        }
      });
    }

    // ------------------------------------------------------------------------
    // ENDPOINT DE VERIFICAÇÃO DE AUTENTICAÇÃO
    // ------------------------------------------------------------------------
    if ((method === 'GET' || method === 'POST') && pathname === '/api/auth/verify') {
      const isAuth = authenticate(req, reqUrl);
      if (!isAuth) {
        return sendJson(res, 401, {
          authenticated: false,
          error: 'Não autorizado',
          message: 'Token inválido ou ausente. Use Authorization: Bearer <API_SECRET_KEY> ou x-api-key.'
        });
      }
      return sendJson(res, 200, {
        authenticated: true,
        message: 'Autenticação bem-sucedida! Pronto para processar pagamentos.'
      });
    }

    // ------------------------------------------------------------------------
    // VERIFICAÇÃO DE AUTENTICAÇÃO PARA AS DEMAIS ROTAS DA API
    // ------------------------------------------------------------------------
    if (!authenticate(req, reqUrl)) {
      return sendJson(res, 401, {
        error: 'Não autorizado',
        message: 'Acesso negado. Forneça o header "Authorization: Bearer <seu_token>" ou "x-api-key: <seu_token>".',
        dica: 'A chave configurada no .env é API_SECRET_KEY.'
      });
    }

    // ------------------------------------------------------------------------
    // POST /api/v1/checkout & POST /browser/checkout (FLUXO ULTRA-RÁPIDO)
    // Preenche formulário, submete e responde 201 Created com transaction_id
    // ------------------------------------------------------------------------
    if (method === 'POST' && (pathname === '/api/v1/checkout' || pathname === '/browser/checkout')) {
      const body = await readJsonBody(req);
      let checkoutUrl = body.checkout_url;
      let createdPaymentId = body.payment_id || body.id || null;

      // Se o usuário não enviou checkout_url mas enviou dados completos de pagamento, cria na ePay automaticamente!
      if (!checkoutUrl && body.amount) {
        console.log('[API] checkout_url não informada. Criando cobrança na ePay API primeiro...');
        const orderRef = body.external_reference || `order-${Date.now().toString().slice(-4)}`;
        const payment = await epayClient.createPayment({
          amount: body.amount,
          currency: body.currency || 'MZN',
          description: body.description || 'Pagamento Torex Journal',
          external_reference: orderRef,
          customer_email: body.buyer_email || body.customer_email,
          customer_name: body.buyer_name || body.customer_name,
          customer_phone: body.buyer_phone || body.customer_phone,
          payment_type: body.payment_type || 'M',
          callback_url: body.callback_url,
          return_url: body.return_url,
        });
        const paymentData = payment?.data && typeof payment.data === 'object' ? payment.data : payment;
        createdPaymentId = paymentData?.id || paymentData?.payment_id || payment?.id || createdPaymentId;
        checkoutUrl = paymentData?.payment_url || paymentData?.checkout_url || payment?.payment_url || payment?.checkout_url;
      }

      if (!checkoutUrl) {
        return sendJson(res, 400, {
          error: 'Parâmetro inválido',
          message: 'Você deve fornecer "checkout_url" ou os dados para gerar o pagamento ("amount", "description").'
        });
      }

      // Executa no Playwright mantendo a página de checkout aberta até a confirmação
      const waitConfirmation = body.wait_for_confirmation === true || reqUrl.searchParams.get('wait') === 'true';
      const result = await browserManager.fastCheckoutAndSubmit({
        checkout_url: checkoutUrl,
        payment_type: body.payment_type || 'M', // 'M' = M-Pesa
        buyer_name: body.buyer_name || body.customer_name || process.env.DEFAULT_BUYER_NAME,
        buyer_phone: body.buyer_phone || body.customer_phone || process.env.DEFAULT_BUYER_PHONE,
        buyer_email: body.buyer_email || body.customer_email || process.env.DEFAULT_BUYER_EMAIL,
        wait_for_confirmation: waitConfirmation
      });

      const resolvedTxId = createdPaymentId || result.transaction_id;

      // Retorna 201 CREATED mantendo o cliente no checkout da Torex Journal (sem redirecionamento de link)
      return sendJson(res, 201, {
        status: 'success',
        statusCode: 201,
        payment_id: resolvedTxId,
        transaction_id: resolvedTxId,
        browser_transaction_id: result.transaction_id || null,
        external_reference: body.external_reference || null,
        message: 'Formulário preenchido e pagamento submetido com sucesso. Aguardando confirmação no telemóvel.',
        payment_type: result.payment_type,
        customer: result.customer,
        duration_ms: result.duration_ms,
        waiting_pin: Boolean(result.waiting_pin),
        confirmed_on_page: Boolean(result.confirmed_on_page),
        submitted_at: result.submitted_at
      });
    }

    // ------------------------------------------------------------------------
    // POST /browser/create (Compatibilidade)
    // ------------------------------------------------------------------------
    if (method === 'POST' && pathname === '/browser/create') {
      const body = await readJsonBody(req);
      const session = await browserManager.createSession(body);
      return sendJson(res, 201, session);
    }

    // ------------------------------------------------------------------------
    // POST /browser/execute (Compatibilidade)
    // ------------------------------------------------------------------------
    if (method === 'POST' && pathname === '/browser/execute') {
      const body = await readJsonBody(req);
      const result = await browserManager.executeAction(body);
      return sendJson(res, 200, result);
    }

    // ------------------------------------------------------------------------
    // GET /browser/status/:id (Compatibilidade)
    // ------------------------------------------------------------------------
    if (method === 'GET' && pathname.startsWith('/browser/status/')) {
      const id = pathname.replace('/browser/status/', '').trim();
      const status = browserManager.getStatus(id);
      return sendJson(res, 200, status);
    }

    // ------------------------------------------------------------------------
    // POST /browser/close/:id (Compatibilidade)
    // ------------------------------------------------------------------------
    if (method === 'POST' && pathname.startsWith('/browser/close/')) {
      const id = pathname.replace('/browser/close/', '').trim();
      const result = await browserManager.closeSession(id);
      return sendJson(res, 200, result);
    }

    // ------------------------------------------------------------------------
    // GET /browser/sessions
    // ------------------------------------------------------------------------
    if (method === 'GET' && pathname === '/browser/sessions') {
      const sessions = browserManager.listSessions();
      return sendJson(res, 200, { count: sessions.length, sessions });
    }

    // ------------------------------------------------------------------------
    // POST /epay/payments (Criação direta na API ePay)
    // ------------------------------------------------------------------------
    if (method === 'POST' && pathname === '/epay/payments') {
      const body = await readJsonBody(req);
      const payment = await epayClient.createPayment(body);
      return sendJson(res, 201, payment);
    }

    // 404
    return sendJson(res, 404, {
      error: `Rota não encontrada: ${method} ${pathname}`
    });

  } catch (err) {
    console.error(`[Servidor] Erro na rota ${method} ${pathname}:`, err.message);
    const statusCode = err.message.includes('não encontrada') ? 404 : 500;
    return sendJson(res, statusCode, {
      error: err.message,
      path: pathname,
      method: method
    });
  }
});

function resolveMicroservicePort() {
  const candidates = [process.env.EPAY_LOCAL_PORT];

  if (process.env.EPAY_LOCAL_API_URL) {
    try {
      const parsed = new URL(process.env.EPAY_LOCAL_API_URL);
      if (parsed.port) {
        candidates.push(parsed.port);
      }
    } catch {
      // ignore invalid URL
    }
  }

  candidates.push(process.env.EPAY_PORT);

  for (const raw of candidates) {
    const parsed = Number(raw);
    if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
      return parsed;
    }
  }

  return 3009;
}

const PORT = resolveMicroservicePort();

if (require.main === module) {
  server.listen(PORT, () => {
    const authDisabled = String(process.env.AUTH_REQUIRED || '').toLowerCase() === 'false';
    const authEnabled =
      String(process.env.AUTH_REQUIRED || '').toLowerCase() === 'true' ||
      (!authDisabled && Boolean(process.env.EPAY_API_SECRET_KEY || process.env.API_SECRET_KEY));
    console.log(`\n=============================================================`);
    console.log(`🚀 TorexJournal / ePay - API de Automação Fluida (Playwright v2)`);
    console.log(`📡 Servidor rodando em: http://localhost:${PORT}`);
    console.log(`🔑 Autenticação: ${authEnabled ? 'ATIVADA' : 'DESATIVADA'}`);
    console.log(`=============================================================\n`);
    console.log(`Rotas disponíveis:`);
    console.log(`  POST http://localhost:${PORT}/api/v1/checkout   (Preenche, Submete e Retorna 201)`);
    console.log(`  GET  http://localhost:${PORT}/api/auth/verify   (Validação de Token)`);
    console.log(`  POST http://localhost:${PORT}/browser/checkout  (Alias)`);
    console.log(`  GET  http://localhost:${PORT}/browser/sessions\n`);

    // Pré-aquece o navegador Chromium
    browserManager.warmup();
  });
}

module.exports = { server, browserManager };
