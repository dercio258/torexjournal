const http = require('http');
const path = require('path');
const dotenv = require('dotenv');
const { PaySuiteBrowserManager } = require('./paysuiteBrowserManager');

dotenv.config({ path: path.resolve(__dirname, '../.env'), override: false });
dotenv.config({ path: path.resolve(__dirname, '../../../../.env'), override: false });

const browserManager = new PaySuiteBrowserManager();

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw || !raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error(`Corpo JSON inválido: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key',
  });
  res.end(JSON.stringify(data));
}

function authenticate(req, reqUrl) {
  const configuredSecret = String(
    process.env.PAYSUITE_API_SECRET_KEY || process.env.API_SECRET_KEY || '',
  ).trim();
  const authDisabled = String(process.env.AUTH_REQUIRED || '').toLowerCase() === 'false';
  const authRequired =
    String(process.env.AUTH_REQUIRED || '').toLowerCase() === 'true' ||
    (!authDisabled && Boolean(configuredSecret));
  if (!authRequired) return true;

  const secretKey = configuredSecret || 'torex_paysuite_secret';
  let token = null;
  const authHeader = req.headers['authorization'];
  if (authHeader) {
    token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
  }
  if (!token && req.headers['x-api-key']) {
    token = String(req.headers['x-api-key']).trim();
  }
  if (!token) {
    token = reqUrl.searchParams.get('token') || reqUrl.searchParams.get('api_key');
  }
  return token === secretKey;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key',
    });
    return res.end();
  }

  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;
  const method = req.method.toUpperCase();

  try {
    if (method === 'GET' && pathname === '/') {
      return sendJson(res, 200, {
        service: 'Torex Journal - PaySuite Playwright Checkout Service',
        version: '1.0.0',
        active_sessions: browserManager.listSessions().length,
        endpoints: {
          'POST /api/v1/checkout': 'Abre link permanente PaySuite, preenche valor/dados/método e monitora confirmação',
          'GET  /api/v1/status/:id': 'Consulta status atual ou verifica /success após restart',
          'GET  /browser/sessions': 'Lista sessões ativas',
          'POST /browser/close/:id': 'Encerra uma sessão ativa',
        },
      });
    }

    if ((method === 'GET' || method === 'POST') && pathname === '/api/auth/verify') {
      const ok = authenticate(req, reqUrl);
      return sendJson(res, ok ? 200 : 401, { authenticated: ok });
    }

    if (!authenticate(req, reqUrl)) {
      return sendJson(res, 401, {
        error: 'Não autorizado',
        message: 'Forneça Authorization: Bearer <PAYSUITE_API_SECRET_KEY> ou x-api-key.',
      });
    }

    if (method === 'POST' && (pathname === '/api/v1/checkout' || pathname === '/browser/checkout')) {
      const body = await readJsonBody(req);
      const result = await browserManager.initiatePermanentLinkCheckout(body);
      return sendJson(res, 201, result);
    }

    if (
      method === 'GET' &&
      (pathname.startsWith('/api/v1/status/') || pathname.startsWith('/browser/status/'))
    ) {
      const id = pathname.replace(/^\/(api\/v1|browser)\/status\//, '').trim();
      const probe = reqUrl.searchParams.get('probe') !== 'false';
      const status = await browserManager.getStatus(id, { probeIfUnknown: probe });
      if (!status) {
        return sendJson(res, 404, { error: 'Sessão PaySuite não encontrada', checkout_id: id });
      }
      return sendJson(res, 200, status);
    }

    if (method === 'GET' && pathname === '/browser/sessions') {
      const sessions = browserManager.listSessions();
      return sendJson(res, 200, { count: sessions.length, sessions });
    }

    if (method === 'POST' && pathname.startsWith('/browser/close/')) {
      const id = pathname.replace('/browser/close/', '').trim();
      const closed = await browserManager.closeSession(id);
      return sendJson(res, 200, closed);
    }

    return sendJson(res, 404, { error: `Rota não encontrada: ${method} ${pathname}` });
  } catch (err) {
    console.error(`[PaySuite Server] Error on ${method} ${pathname}:`, err.message);
    return sendJson(res, 500, { error: err.message, path: pathname });
  }
});

const port = Number(process.env.PAYSUITE_LOCAL_PORT || 3010) || 3010;
server.listen(port, () => {
  console.log(`🚀 [PaySuite Playwright] Listening on http://localhost:${port}`);
  void browserManager.warmup();
});
