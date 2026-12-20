const path = require('path');
const http = require('http');
const https = require('https');
const {
  extractCheckoutId,
  sanitizePayerName,
  normalizeMozPhone,
  resolvePaySuiteMethod,
  classifyPaySuiteDomState,
  signInternalCallback,
} = require('./paysuiteParser');
const { PaySuiteSessionStore } = require('./sessionStore');

function loadPlaywright() {
  try {
    return require('playwright');
  } catch {
    return require(path.resolve(__dirname, '../../epay/node_modules/playwright'));
  }
}

const COMPLETED_TTL_MS = 30 * 60 * 1000; // 30 min cache
const PAYSUITE_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PAYSUITE_REVERB_WS_URL =
  'wss://ws.paysuite.tech/app/3wcugibemiv1t13q2z4q?protocol=7&client=js&version=8.4.0&flash=false';

const PAYSUITE_HTTPS_AGENT = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 15000,
  maxSockets: 25,
  maxFreeSockets: 10,
  timeout: 30000,
  family: 4,
});

function parseRateLimitRemaining(headers = {}) {
  const raw = headers['x-ratelimit-remaining'];
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function openReverbPaymentWatcher(checkoutId, { maxReconnects = 3 } = {}) {
  const cleanId = String(checkoutId || '').trim();
  let ws = null;
  let pingTimer = null;
  let reconnectTimer = null;
  let closed = false;
  let subscribed = false;
  let reconnectAttempts = 0;
  let bufferedEvent = null;
  let handler = null;

  const clearTimers = () => {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const emitTerminal = (ev) => {
    if (closed) return;
    if (handler) {
      handler(ev);
    } else if (!bufferedEvent) {
      bufferedEvent = ev;
    }
  };

  const close = () => {
    if (closed) return;
    closed = true;
    subscribed = false;
    clearTimers();
    if (ws) {
      try {
        ws.close();
      } catch {}
      ws = null;
    }
  };

  const connect = () => {
    if (closed || !cleanId || typeof WebSocket !== 'function') return;
    try {
      const socket = new WebSocket(PAYSUITE_REVERB_WS_URL);
      ws = socket;

      socket.addEventListener('message', (event) => {
        if (closed || ws !== socket) return;
        try {
          const raw = typeof event.data === 'string' ? event.data : String(event.data || '');
          const frame = parseJsonSafe(raw);
          if (!frame) return;
          const eventName = String(frame.event || '');

          if (eventName === 'pusher:connection_established') {
            reconnectAttempts = 0;
            socket.send(
              JSON.stringify({
                event: 'pusher:subscribe',
                data: { channel: `payment.${cleanId}` },
              }),
            );
            // Optimistically mark subscribed only after subscribe frame is sent;
            // subscription_succeeded will keep it true.
            subscribed = true;
            console.log(`[PaySuite WS] Subscribing to payment.${cleanId}`);
            if (pingTimer) clearInterval(pingTimer);
            pingTimer = setInterval(() => {
              try {
                if (!closed && ws === socket && socket.readyState === 1) {
                  socket.send(JSON.stringify({ event: 'pusher:ping', data: {} }));
                }
              } catch {}
            }, 25000);
            pingTimer.unref?.();
            return;
          }

          if (eventName === 'pusher_internal:subscription_succeeded') {
            subscribed = true;
            console.log(`[PaySuite WS] Subscribed to payment.${cleanId}`);
            return;
          }

          if (eventName === 'pusher:error') {
            const errData =
              typeof frame.data === 'string' ? parseJsonSafe(frame.data) : frame.data;
            console.warn(
              `[PaySuite WS] Pusher error on payment.${cleanId}: ${JSON.stringify(errData || {})}`,
            );
            return;
          }

          if (!eventName.includes('PaymentStatusUpdated')) return;
          const eventData =
            typeof frame.data === 'string' ? parseJsonSafe(frame.data) : frame.data;
          const wsStatus = String(eventData?.status || '').trim().toLowerCase();
          console.log(`[PaySuite WS] PaymentStatusUpdated for ${cleanId}: status=${wsStatus}`);

          if (wsStatus === 'completed' || wsStatus === 'paid' || wsStatus === 'approved') {
            emitTerminal({ status: 'paid', source: 'reverb_ws' });
          } else if (
            wsStatus === 'failed' ||
            wsStatus === 'cancelled' ||
            wsStatus === 'expired'
          ) {
            emitTerminal({
              status: 'failed',
              source: 'reverb_ws',
              failureCode: 'operator_declined',
              failureMessage: 'Pagamento não aprovado pela operadora.',
            });
          }
        } catch {}
      });

      const handleDisconnect = () => {
        if (ws !== socket) return;
        subscribed = false;
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        ws = null;
        if (closed || reconnectAttempts >= maxReconnects) return;
        reconnectAttempts += 1;
        const delayMs = 1000 * Math.pow(2, reconnectAttempts - 1);
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          connect();
        }, delayMs);
        reconnectTimer.unref?.();
      };

      socket.addEventListener('close', handleDisconnect);
      socket.addEventListener('error', () => {
        // close event handles backoff reconnect; HTTP 302 polling remains active
      });
    } catch {}
  };

  connect();

  return {
    setHandler(fn) {
      handler = typeof fn === 'function' ? fn : null;
      if (handler && bufferedEvent) {
        const ev = bufferedEvent;
        bufferedEvent = null;
        handler(ev);
      }
    },
    isSubscribed() {
      return subscribed;
    },
    getBufferedEvent() {
      return bufferedEvent;
    },
    close,
  };
}

function httpsIpv4Request(urlStr, { method = 'GET', headers = {}, body = null, timeoutMs = 20000 } = {}) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(urlStr);
    } catch (err) {
      return reject(err);
    }
    const payload =
      body === null || body === undefined
        ? null
        : typeof body === 'string'
          ? body
          : JSON.stringify(body);
    const reqHeaders = {
      'user-agent': PAYSUITE_USER_AGENT,
      'accept-language': 'pt-PT,pt;q=0.9,en;q=0.8',
      ...(payload !== null ? { 'content-length': Buffer.byteLength(payload) } : {}),
      ...headers,
    };
    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: `${parsed.pathname}${parsed.search}`,
        method,
        headers: reqHeaders,
        agent: PAYSUITE_HTTPS_AGENT,
        family: 4,
        timeout: timeoutMs,
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode || 0,
            headers: res.headers || {},
            rateLimitRemaining: parseRateLimitRemaining(res.headers),
            setCookies: Array.isArray(res.headers['set-cookie'])
              ? res.headers['set-cookie']
              : res.headers['set-cookie']
                ? [res.headers['set-cookie']]
                : [],
            text: data,
          });
        });
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error(`Timeout after ${timeoutMs}ms on ${method} ${parsed.pathname}`));
    });
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

function updateCookieJar(jar, setCookies = []) {
  for (const sc of setCookies) {
    const [pair] = String(sc || '').split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) {
      jar[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
    }
  }
  return jar;
}

function serializeCookieJar(jar = {}) {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function extractInertiaDataPage(html = '') {
  const m = String(html).match(/data-page="([^"]+)"/);
  if (!m) return null;
  try {
    const decoded = m[1]
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&#039;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

function extractCsrfMeta(html = '') {
  const m = String(html).match(/<meta\s+name="csrf-token"\s+content="([^"]+)"/i);
  return m ? m[1] : null;
}

function parseJsonSafe(text = '') {
  if (!text || typeof text !== 'string') return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function checkBaseCheckoutRedirect(checkoutId, timeoutMs = 12000) {
  return new Promise((resolve) => {
    const cleanId = String(checkoutId || '').trim();
    if (!cleanId) {
      return resolve({ paid: false, statusCode: 0, location: null });
    }
    const req = https.request(
      {
        hostname: 'paysuite.tech',
        port: 443,
        path: `/checkout/${encodeURIComponent(cleanId)}`,
        method: 'GET',
        agent: PAYSUITE_HTTPS_AGENT,
        family: 4,
        timeout: timeoutMs,
        headers: {
          'user-agent': PAYSUITE_USER_AGENT,
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      },
      (res) => {
        const statusCode = res.statusCode || 0;
        const location = res.headers.location ? String(res.headers.location) : null;
        const rateLimitRemaining = parseRateLimitRemaining(res.headers);
        res.resume();
        const isSuccessRedirect =
          statusCode >= 300 &&
          statusCode < 400 &&
          Boolean(location && location.toLowerCase().includes('/success'));
        resolve({ paid: isSuccessRedirect, statusCode, location, rateLimitRemaining });
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error(`Timeout after ${timeoutMs}ms`));
    });
    req.on('error', (err) => {
      resolve({
        paid: false,
        statusCode: 0,
        location: null,
        rateLimitRemaining: null,
        error: err.message,
      });
    });
    req.end();
  });
}

function postJsonWithTimeout(targetUrl, payloadObj, headers = {}, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch (err) {
      return reject(err);
    }
    const bodyStr = JSON.stringify(payloadObj);
    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(bodyStr),
          ...headers,
        },
        timeout: timeoutMs,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve({ status: res.statusCode || 0, body: data });
        });
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error(`Callback timeout after ${timeoutMs}ms`));
    });
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
}

class PaySuiteBrowserManager {
  constructor(options = {}) {
    this.sessions = new Map();
    this.completedSessions = new Map();
    this.sharedBrowser = null;
    this.isLaunching = false;
    this.lastRateLimitRemaining = null;
    this.sessionStore = new PaySuiteSessionStore(options.stateFilePath);
    this.sessionStore.load();
    this.sessionStore.prune(COMPLETED_TTL_MS);
    for (const item of this.sessionStore.listCompleted()) {
      if (item && item.checkout_id) {
        this.completedSessions.set(item.checkout_id, item);
      }
    }
  }

  getMaxConcurrentPages() {
    const n = Number(process.env.PAYSUITE_MAX_CONCURRENT_PAGES || 10);
    return Number.isInteger(n) && n > 0 ? n : 10;
  }

  getMonitorTimeoutMs() {
    const n = Number(process.env.PAYSUITE_MONITOR_TIMEOUT_MS || 180000);
    return Number.isFinite(n) && n >= 15000 ? n : 180000;
  }

  getEngine() {
    const raw = String(process.env.PAYSUITE_ENGINE || 'http').trim().toLowerCase();
    return raw === 'playwright' ? 'playwright' : 'http';
  }

  getApiSecretKey() {
    return String(
      process.env.PAYSUITE_API_SECRET_KEY || process.env.API_SECRET_KEY || '',
    ).trim();
  }

  async getSharedBrowser() {
    if (this.sharedBrowser && this.sharedBrowser.isConnected()) {
      return this.sharedBrowser;
    }
    if (this.isLaunching) {
      while (this.isLaunching) {
        await new Promise((r) => setTimeout(r, 100));
      }
      if (this.sharedBrowser && this.sharedBrowser.isConnected()) {
        return this.sharedBrowser;
      }
    }

    this.isLaunching = true;
    try {
      const { chromium } = loadPlaywright();
      const headless = process.env.HEADLESS !== 'false';
      console.log(
        `[PaySuiteBrowserManager] Launching persistent Chromium (headless: ${headless})...`,
      );
      this.sharedBrowser = await chromium.launch({
        headless,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
        ],
      });
      this.sharedBrowser.on('disconnected', () => {
        console.warn('[PaySuiteBrowserManager] Shared Chromium disconnected.');
        this.sharedBrowser = null;
      });
      return this.sharedBrowser;
    } finally {
      this.isLaunching = false;
    }
  }

  async warmup() {
    if (this.getEngine() !== 'playwright') {
      console.log('⚡ [PaySuite] Direct IPv4 Keep-Alive HTTP + Reverb engine ready!');
      await this.recoverPendingSessions();
      return;
    }
    try {
      await this.getSharedBrowser();
      console.log('⚡ [PaySuiteBrowserManager] Chromium warmed up and ready!');
    } catch (err) {
      console.warn('[PaySuiteBrowserManager] Warmup skipped:', err.message);
    }
    await this.recoverPendingSessions();
  }

  async recoverPendingSessions() {
    const pendingList = this.sessionStore.listPending();
    if (!pendingList.length) return 0;

    let recovered = 0;
    for (const rec of pendingList) {
      const checkoutId = String(rec?.checkoutId || '').trim();
      if (!checkoutId || this.sessions.has(checkoutId) || this.completedSessions.has(checkoutId)) {
        continue;
      }

      const session = {
        id: checkoutId,
        checkoutId,
        engine: 'http_direct',
        paysuiteReference: rec.paysuiteReference || null,
        externalReference: rec.externalReference || null,
        callbackUrl: rec.callbackUrl || '',
        checkoutUrl: rec.checkoutUrl || `https://paysuite.tech/checkout/${checkoutId}`,
        currentUrl: rec.checkoutUrl || `https://paysuite.tech/checkout/${checkoutId}`,
        method: rec.method || 'mpesa',
        paymentType: rec.paymentType || 'M',
        amount: Number(rec.amount || 0),
        currency: rec.currency || 'MZN',
        status: 'waiting_pin',
        failureCode: null,
        failureMessage: null,
        context: null,
        page: null,
        reverbWatcher: null,
        submittedAt: rec.submittedAt || new Date().toISOString(),
        completedAt: null,
      };

      const check = await checkBaseCheckoutRedirect(checkoutId);
      if (check.rateLimitRemaining !== null) {
        this.lastRateLimitRemaining = check.rateLimitRemaining;
      }
      if (check.paid) {
        console.log(
          `[PaySuite Recovery] Checkout ${checkoutId} confirmed PAID via HTTP ${check.statusCode} -> ${check.location}`,
        );
        this.sessions.set(checkoutId, session);
        await this.finalizeSession(session, 'paid', { source: 'recovered_http_302' });
        recovered += 1;
        continue;
      }

      const remainingMs = Math.max(0, Number(rec.expiresAt || 0) - Date.now());
      if (remainingMs < 3000) {
        console.log(`[PaySuite Recovery] Checkout ${checkoutId} expired while offline.`);
        this.sessions.set(checkoutId, session);
        await this.finalizeSession(session, 'timeout', {
          source: 'recovered_timeout',
          failureCode: 'customer_timeout',
          failureMessage: 'O tempo para confirmar o PIN no telemóvel expirou. Tente novamente.',
        });
        recovered += 1;
        continue;
      }

      console.log(
        `[PaySuite Recovery] Resuming monitor for ${checkoutId} (${Math.round(remainingMs / 1000)}s remaining).`,
      );
      this.sessions.set(checkoutId, session);
      session.monitorPromise = this.monitorDirectSession(session, { maxWaitMs: remainingMs });
      recovered += 1;
    }

    if (recovered > 0) {
      console.log(`[PaySuite Recovery] Processed ${recovered} pending session(s).`);
    }
    return recovered;
  }

  pruneCompletedSessions() {
    const now = Date.now();
    for (const [id, item] of this.completedSessions.entries()) {
      if (now - item.cachedAt > COMPLETED_TTL_MS) {
        this.completedSessions.delete(id);
      }
    }
    this.sessionStore.prune(COMPLETED_TTL_MS);
  }

  async sendInternalCallbackWithRetry(callbackUrl, payload) {
    if (!callbackUrl) return;
    const secret = this.getApiSecretKey();
    const rawBody = JSON.stringify(payload);
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const sigHeader = secret ? signInternalCallback(secret, rawBody) : '';
        const res = await postJsonWithTimeout(
          callbackUrl,
          payload,
          sigHeader ? { 'x-paysuite-internal-signature': sigHeader } : {},
          10000,
        );
        if (res.status >= 200 && res.status < 300) {
          console.log(
            `[PaySuiteCallback] Delivered ${payload.event} for ${payload.checkout_id} (status=${res.status})`,
          );
          return;
        }
        console.warn(
          `[PaySuiteCallback] Attempt ${attempt} returned HTTP ${res.status} for ${payload.checkout_id}`,
        );
      } catch (err) {
        console.warn(
          `[PaySuiteCallback] Attempt ${attempt} failed for ${payload.checkout_id}: ${err.message}`,
        );
      }
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 2000));
      }
    }
  }

  async initiatePermanentLinkCheckout(options = {}) {
    if (this.getEngine() !== 'playwright') {
      return this.initiateDirectHttpCheckout(options);
    }

    this.pruneCompletedSessions();
    if (this.sessions.size >= this.getMaxConcurrentPages()) {
      throw new Error(
        `Limite de sessões PaySuite simultâneas atingido (${this.getMaxConcurrentPages()}). Tente novamente em instantes.`,
      );
    }

    const startTime = Date.now();
    const paymentLinkUrl = String(
      options.payment_link_url ||
        process.env.PAYSUITE_PAYMENT_LINK_URL ||
        'https://paysuite.tech/l/xawkeo6mgiik',
    ).trim();
    const amount = Number(options.amount);
    if (!Number.isFinite(amount) || amount < 1) {
      throw new Error('Valor inválido para pagamento PaySuite (mínimo 1 MZN).');
    }

    const methodInfo = resolvePaySuiteMethod(options.method || options.payment_type);
    const billingPhone = normalizeMozPhone(
      options.billing_phone || options.buyer_phone || options.customer_phone,
    );
    if (!methodInfo.prefixRegex.test(billingPhone)) {
      throw new Error(
        `Número ${methodInfo.label} inválido (${billingPhone}). Informe 9 dígitos válidos de Moçambique.`,
      );
    }

    const buyerName = sanitizePayerName(
      options.buyer_name || options.customer_name || process.env.DEFAULT_BUYER_NAME,
    );
    const rawEmail = String(
      options.buyer_email ||
        options.customer_email ||
        process.env.DEFAULT_BUYER_EMAIL ||
        'billing@torexjournal.com',
    ).trim();
    const buyerEmail = rawEmail.includes('@') ? rawEmail : 'billing@torexjournal.com';
    const externalReference = options.external_reference || null;
    const callbackUrl = String(
      options.callback_url || process.env.PAYSUITE_CALLBACK_URL || '',
    ).trim();

    const browser = await this.getSharedBrowser();
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      ignoreHTTPSErrors: true,
    });
    await context.route(
      '**/*.{png,jpg,jpeg,gif,webp,svg,woff,woff2,ttf,otf,ico,mp4,webm}',
      (route) => route.abort(),
    );
    await context.route(
      '**/{google-analytics,analytics,googletagmanager,facebook,hotjar}**',
      (route) => route.abort(),
    );

    const page = await context.newPage();

    try {
      console.log(
        `[PaySuite] Opening permanent link ${paymentLinkUrl} for ${amount} MZN (${methodInfo.label})...`,
      );
      try {
        await page.goto(paymentLinkUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
      } catch (navErr) {
        const msg = String(navErr?.message || navErr);
        if (/timeout/i.test(msg)) {
          console.warn(`[PaySuite] Initial navigation timed out, retrying once: ${msg}`);
          await page.goto(paymentLinkUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
        } else {
          throw navErr;
        }
      }
      const amountInput = page.locator('#payment-link-amount, input[name="amount"]').first();
      await amountInput.waitFor({ state: 'visible', timeout: 20000 });
      await amountInput.fill(String(Number(amount.toFixed(2))));

      // Step 1 -> Step 2 redirect (/checkout/<ULID>)
      await Promise.all([
        page.waitForURL(/\/checkout\/[A-Za-z0-9]+/, { timeout: 30000 }),
        page.locator('button[type="submit"]').first().click(),
      ]);

      const checkoutUrl = page.url();
      const checkoutId = extractCheckoutId(checkoutUrl);
      if (!checkoutId) {
        throw new Error(`Não foi possível obter o ID do checkout PaySuite a partir de ${checkoutUrl}.`);
      }

      // Attach Reverb WebSocket listener early (socket connects on Checkout/Show mount)
      let bufferedWsEvent = null;
      let activeWsCallback = null;
      page.on('websocket', (ws) => {
        ws.on('framereceived', ({ payload }) => {
          try {
            if (typeof payload !== 'string' || !payload.includes('PaymentStatusUpdated')) return;
            const frame = JSON.parse(payload);
            const eventName = String(frame?.event || '');
            if (!eventName.includes('PaymentStatusUpdated')) return;
            const eventData =
              typeof frame.data === 'string' ? JSON.parse(frame.data) : frame.data;
            const wsStatus = String(eventData?.status || '').trim().toLowerCase();
            if (wsStatus === 'completed' || wsStatus === 'paid' || wsStatus === 'approved') {
              console.log(`[PaySuite WS] Reverb confirmed PAID for ${checkoutId}`);
              const ev = { status: 'paid', source: 'reverb_ws' };
              if (activeWsCallback) activeWsCallback(ev);
              else bufferedWsEvent = ev;
            } else if (wsStatus === 'failed' || wsStatus === 'cancelled' || wsStatus === 'expired') {
              console.log(`[PaySuite WS] Reverb reported ${wsStatus} for ${checkoutId}`);
              const ev = {
                status: 'failed',
                source: 'reverb_ws',
                failureCode: 'operator_declined',
                failureMessage: 'Pagamento não aprovado pela operadora.',
              };
              if (activeWsCallback) activeWsCallback(ev);
              else bufferedWsEvent = ev;
            }
          } catch {}
        });
      });

      // Extract payment.reference from Inertia data-page if available
      const paysuiteReference = await page
        .evaluate(() => {
          try {
            const raw = document.getElementById('app')?.getAttribute('data-page');
            if (!raw) return null;
            return JSON.parse(raw)?.props?.payment?.reference || null;
          } catch {
            return null;
          }
        })
        .catch(() => null);
      if (paysuiteReference) {
        console.log(`[PaySuite] Checkout ${checkoutId} created (ref=${paysuiteReference}).`);
      }

      // Step 2: Fill ONLY Nome and E-mail (leave confirmation phone empty as requested!)
      const nameInput = page.locator('input[autocomplete="name"], input[id^="payer-name-"]').first();
      await nameInput.waitFor({ state: 'visible', timeout: 25000 });
      await nameInput.fill(buyerName);

      const emailInput = page.locator('input[autocomplete="email"], input[id^="payer-email-"]').first();
      await emailInput.waitFor({ state: 'visible', timeout: 10000 });
      await emailInput.fill(buyerEmail);
      await emailInput.blur();

      // Select payment method radio card
      const radioCard = page.locator('button[role="radio"]').filter({ hasText: methodInfo.radioLabelRegex }).first();
      await radioCard.waitFor({ state: 'visible', timeout: 15000 });
      await radioCard.click();

      // Fill billing phone inside the selected payment method panel
      const billingPhoneInput = page.locator(methodInfo.inputSelector).first();
      await billingPhoneInput.waitFor({ state: 'visible', timeout: 15000 });
      await billingPhoneInput.fill(billingPhone);

      // Wait for pay button to enable and click
      const payButton = page
        .locator('main button:not([role="radio"])')
        .filter({ hasText: methodInfo.buttonRegex })
        .first();
      await payButton.waitFor({ state: 'visible', timeout: 10000 });

      const enabledHandle = await page
        .waitForFunction(
          (regexSource) => {
            const rx = new RegExp(regexSource, 'i');
            const btn = Array.from(document.querySelectorAll('main button:not([role="radio"])')).find(
              (b) => rx.test(b.innerText || ''),
            );
            return Boolean(btn && !btn.disabled);
          },
          methodInfo.buttonRegex.source,
          { timeout: 10000 },
        )
        .catch(() => null);

      if (!enabledHandle) {
        const hintText = await page
          .evaluate(() =>
            Array.from(document.querySelectorAll('main p, main [role="alert"]'))
              .map((el) => el.innerText.trim())
              .filter(Boolean)
              .join(' | '),
          )
          .catch(() => '');
        throw new Error(
          `Botão de pagamento ${methodInfo.label} não ficou ativo na PaySuite.${hintText ? ` Detalhe: ${hintText}` : ''}`,
        );
      }

      // Capture /contact (storeContactUrl) and POST /checkout/<ULID> (processPaymentUrl) responses
      let checkoutHttpError = null;
      const onSubmitResponse = async (res) => {
        try {
          const req = res.request();
          if (req.method() !== 'POST') return;
          const url = res.url();
          if (!url.includes(`/checkout/${checkoutId}`)) return;
          const status = res.status();
          const isContact = url.includes('/contact');
          const label = isContact ? 'storeContact' : 'processPayment';
          const bodyText = await res.text().catch(() => '');
          let parsed = null;
          try {
            parsed = bodyText ? JSON.parse(bodyText) : null;
          } catch {}
          console.log(
            `[PaySuite] ${label} HTTP ${status} for ${checkoutId}${status >= 400 ? `: ${bodyText.slice(0, 300)}` : ''}`,
          );
          if (status >= 400) {
            const errMsg =
              parsed?.message ||
              parsed?.error ||
              (parsed?.errors ? Object.values(parsed.errors).flat().join(' ') : '') ||
              `PaySuite ${label} respondeu HTTP ${status}.`;
            checkoutHttpError = { label, status, message: errMsg, body: parsed || bodyText.slice(0, 300) };
          }
        } catch {}
      };
      page.on('response', onSubmitResponse);

      try {
        await payButton.click({ noWaitAfter: true });
        await page.waitForTimeout(2500);
      } finally {
        page.off('response', onSubmitResponse);
      }

      if (checkoutHttpError) {
        await context.close().catch(() => {});
        throw new Error(checkoutHttpError.message);
      }

      // Check immediate success/rejection state right after click
      const initialEval = await this.inspectPageState(page);
      if (initialEval.state === 'failed' || initialEval.state === 'timeout') {
        await context.close().catch(() => {});
        throw new Error(initialEval.failureMessage || 'PaySuite recusou a solicitação de pagamento.');
      }

      const durationMs = Date.now() - startTime;
      const session = {
        id: checkoutId,
        checkoutId,
        paysuiteReference,
        externalReference,
        callbackUrl,
        checkoutUrl,
        currentUrl: page.url(),
        method: methodInfo.key,
        paymentType: methodInfo.paymentType,
        amount,
        currency: 'MZN',
        buyerName,
        buyerEmail,
        billingPhoneMasked: `***${billingPhone.slice(-4)}`,
        status: initialEval.state === 'paid' ? 'paid' : 'waiting_pin',
        failureCode: null,
        failureMessage: null,
        context,
        page,
        _getBufferedWsEvent: () => bufferedWsEvent,
        _setWsCallback: (cb) => {
          activeWsCallback = cb;
        },
        submittedAt: new Date().toISOString(),
        completedAt: null,
      };

      this.sessions.set(checkoutId, session);

      if (initialEval.state === 'paid') {
        await this.finalizeSession(session, 'paid', { source: 'immediate_dom' });
      } else if (bufferedWsEvent) {
        if (bufferedWsEvent.status === 'paid') {
          await this.finalizeSession(session, 'paid', { source: 'reverb_ws' });
        } else {
          await context.close().catch(() => {});
          this.sessions.delete(checkoutId);
          throw new Error(bufferedWsEvent.failureMessage || 'Pagamento não aprovado pela operadora.');
        }
      } else {
        session.monitorPromise = this.monitorSession(session);
      }

      if (options.wait_for_confirmation && session.monitorPromise) {
        await session.monitorPromise;
      }

      return {
        status: session.status === 'paid' ? 'paid' : 'success',
        checkout_id: checkoutId,
        paysuite_reference: paysuiteReference,
        payment_id: checkoutId,
        transaction_id: checkoutId,
        external_reference: externalReference,
        payment_type: methodInfo.paymentType,
        method: methodInfo.key,
        amount,
        currency: 'MZN',
        waiting_pin: session.status === 'waiting_pin',
        confirmed_on_page: session.status === 'paid',
        duration_ms: durationMs,
        submitted_at: session.submittedAt,
        message:
          session.status === 'paid'
            ? 'Pagamento confirmado com sucesso!'
            : 'Pedido enviado para o seu telemóvel. Confirme o PIN para concluir.',
      };
    } catch (err) {
      console.error(`[PaySuite] Checkout initiation failed: ${err.message}`);
      await context.close().catch(() => {});
      throw err;
    }
  }

  async inspectPageState(page) {
    const snap = await page
      .evaluate(() => {
        const app = document.getElementById('app');
        let dataPageComponent = '';
        if (app) {
          try {
            const raw = app.getAttribute('data-page');
            if (raw) dataPageComponent = JSON.parse(raw).component || '';
          } catch {}
        }
        const bodyText = document.body ? document.body.innerText : '';
        const alertNodes = Array.from(
          document.querySelectorAll('[role="alert"], .text-red-600, .text-red-700, .bg-red-50, .swal2-html-container'),
        );
        const alertText = alertNodes
          .map((n) => (n.innerText || '').trim())
          .filter(Boolean)
          .join(' ');
        return {
          url: window.location.href,
          dataPageComponent,
          bodyText,
          alertText,
        };
      })
      .catch(() => null);

    if (!snap) {
      return { state: 'waiting', failureCode: null, failureMessage: null };
    }
    return classifyPaySuiteDomState(snap);
  }

  async initiateDirectHttpCheckout(options = {}) {
    this.pruneCompletedSessions();
    if (this.sessions.size >= this.getMaxConcurrentPages()) {
      throw new Error(
        `Limite de sessões PaySuite simultâneas atingido (${this.getMaxConcurrentPages()}). Tente novamente em instantes.`,
      );
    }

    const startTime = Date.now();
    const paymentLinkUrl = String(
      options.payment_link_url ||
        process.env.PAYSUITE_PAYMENT_LINK_URL ||
        'https://paysuite.tech/l/xawkeo6mgiik',
    ).trim();
    const amount = Number(options.amount);
    if (!Number.isFinite(amount) || amount < 1) {
      throw new Error('Valor inválido para pagamento PaySuite (mínimo 1 MZN).');
    }

    const methodInfo = resolvePaySuiteMethod(options.method || options.payment_type);
    const billingPhone = normalizeMozPhone(
      options.billing_phone || options.buyer_phone || options.customer_phone,
    );
    if (!methodInfo.prefixRegex.test(billingPhone)) {
      throw new Error(
        `Número ${methodInfo.label} inválido (${billingPhone}). Informe 9 dígitos válidos de Moçambique.`,
      );
    }

    const buyerName = sanitizePayerName(
      options.buyer_name || options.customer_name || process.env.DEFAULT_BUYER_NAME,
    );
    const rawEmail = String(
      options.buyer_email ||
        options.customer_email ||
        process.env.DEFAULT_BUYER_EMAIL ||
        'billing@torexjournal.com',
    ).trim();
    const buyerEmail = rawEmail.includes('@') ? rawEmail : 'billing@torexjournal.com';
    const externalReference = options.external_reference || null;
    const callbackUrl = String(
      options.callback_url || process.env.PAYSUITE_CALLBACK_URL || '',
    ).trim();

    const origin = new URL(paymentLinkUrl).origin;
    const jar = {};

    // Step A: GET permanent payment link
    console.log(
      `[PaySuite Direct] Opening ${paymentLinkUrl} for ${amount} MZN (${methodInfo.label})...`,
    );
    const r1 = await httpsIpv4Request(paymentLinkUrl, {
      method: 'GET',
      headers: {
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      timeoutMs: 25000,
    });
    updateCookieJar(jar, r1.setCookies);
    const dp1 = extractInertiaDataPage(r1.text);
    const csrf1 = extractCsrfMeta(r1.text);

    if (r1.statusCode !== 200) {
      throw new Error(`PaySuite link permanente respondeu HTTP ${r1.statusCode}.`);
    }
    if (dp1?.props?.unavailable) {
      throw new Error(
        dp1?.props?.copy?.unavailable ||
          'Este link de pagamento PaySuite não está a aceitar pagamentos.',
      );
    }

    // Step B: POST amount to create /checkout/<ULID>
    const xsrf1 = jar['XSRF-TOKEN'] ? decodeURIComponent(jar['XSRF-TOKEN']) : null;
    const r2 = await httpsIpv4Request(paymentLinkUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'text/html, application/xhtml+xml',
        'x-inertia': 'true',
        'x-inertia-version': dp1?.version || '',
        'x-requested-with': 'XMLHttpRequest',
        ...(csrf1 ? { 'x-csrf-token': csrf1 } : {}),
        ...(xsrf1 ? { 'x-xsrf-token': xsrf1 } : {}),
        cookie: serializeCookieJar(jar),
        origin,
        referer: paymentLinkUrl,
      },
      body: { amount: String(Number(amount.toFixed(2))) },
      timeoutMs: 25000,
    });
    updateCookieJar(jar, r2.setCookies);

    const rawLocation = r2.headers.location || r2.headers['x-inertia-location'] || '';
    const checkoutUrl = rawLocation ? new URL(rawLocation, paymentLinkUrl).toString() : '';
    const checkoutId = extractCheckoutId(checkoutUrl);
    if (!checkoutUrl || !checkoutId) {
      throw new Error(
        `PaySuite não devolveu checkout ULID (HTTP ${r2.statusCode}). Resposta: ${r2.text.slice(0, 240)}`,
      );
    }

    // Step C: GET /checkout/<ULID> to read signed URLs and reference
    const r3 = await httpsIpv4Request(checkoutUrl, {
      method: 'GET',
      headers: {
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        cookie: serializeCookieJar(jar),
        referer: paymentLinkUrl,
      },
      timeoutMs: 25000,
    });
    updateCookieJar(jar, r3.setCookies);
    const dp3 = extractInertiaDataPage(r3.text);
    const csrf3 = extractCsrfMeta(r3.text) || csrf1;

    const storeContactUrl = dp3?.props?.storeContactUrl || null;
    const processPaymentUrl = dp3?.props?.processPaymentUrl || null;
    const paysuiteReference = dp3?.props?.payment?.reference || null;
    const contactLocked = Boolean(dp3?.props?.contactLocked);

    console.log(
      `[PaySuite Direct] Checkout ${checkoutId} created (ref=${paysuiteReference || 'n/a'}, contactLocked=${contactLocked}).`,
    );

    if (!processPaymentUrl) {
      throw new Error(
        `PaySuite checkout ${checkoutId} não forneceu processPaymentUrl (HTTP ${r3.statusCode}).`,
      );
    }

    // Open Reverb WebSocket watcher BEFORE dispatching storeContact / processPayment
    // so no PaymentStatusUpdated event (paid or failed) is ever missed.
    const reverbWatcher = openReverbPaymentWatcher(checkoutId);
    let sessionHandedOff = false;

    const buildPostHeaders = () => {
      const xsrf = jar['XSRF-TOKEN'] ? decodeURIComponent(jar['XSRF-TOKEN']) : null;
      return {
        'content-type': 'application/json',
        accept: 'application/json',
        'x-requested-with': 'XMLHttpRequest',
        ...(csrf3 ? { 'x-csrf-token': csrf3 } : {}),
        ...(xsrf ? { 'x-xsrf-token': xsrf } : {}),
        cookie: serializeCookieJar(jar),
        origin,
        referer: checkoutUrl,
      };
    };

    try {
      // Step D: Save payer contact (ONLY name + email, leaving confirmation phone empty)
      if (!contactLocked && storeContactUrl) {
        const rContact = await httpsIpv4Request(storeContactUrl, {
          method: 'POST',
          headers: buildPostHeaders(),
          body: {
            payer: {
              name: buyerName,
              contact: { email: buyerEmail },
            },
          },
          timeoutMs: 20000,
        });
        updateCookieJar(jar, rContact.setCookies);
        if (rContact.rateLimitRemaining !== null) {
          this.lastRateLimitRemaining = rContact.rateLimitRemaining;
        }
        const parsedContact = parseJsonSafe(rContact.text);
        console.log(
          `[PaySuite Direct] storeContact HTTP ${rContact.statusCode} for ${checkoutId}`,
        );
        if (rContact.statusCode >= 400) {
          const errMsg =
            parsedContact?.message ||
            parsedContact?.error ||
            (parsedContact?.errors
              ? Object.values(parsedContact.errors).flat().join(' ')
              : '') ||
            `PaySuite storeContact respondeu HTTP ${rContact.statusCode}: ${rContact.text.slice(0, 240)}`;
          throw new Error(errMsg);
        }
      }

      // Step E: Trigger mobile money payment (M-Pesa / E-Mola / Mkesh)
      const rPay = await httpsIpv4Request(processPaymentUrl, {
        method: 'POST',
        headers: buildPostHeaders(),
        body: {
          method: methodInfo.key,
          payer: { phone: billingPhone },
        },
        timeoutMs: 30000,
      });
      updateCookieJar(jar, rPay.setCookies);
      if (rPay.rateLimitRemaining !== null) {
        this.lastRateLimitRemaining = rPay.rateLimitRemaining;
      }
      const parsedPay = parseJsonSafe(rPay.text);
      console.log(
        `[PaySuite Direct] processPayment HTTP ${rPay.statusCode} for ${checkoutId}: ${rPay.text.slice(0, 300)}`,
      );
      if (rPay.statusCode >= 400) {
        const errMsg =
          parsedPay?.message ||
          parsedPay?.error ||
          (parsedPay?.errors ? Object.values(parsedPay.errors).flat().join(' ') : '') ||
          `PaySuite processPayment respondeu HTTP ${rPay.statusCode}: ${rPay.text.slice(0, 240)}`;
        throw new Error(errMsg);
      }

      const durationMs = Date.now() - startTime;
      // IMPORTANT: PaySuite returns { status: "success", message: "Payment initiated", data: [] }
      // when the USSD push is dispatched — that means WAITING_PIN, NOT paid!
      // Only trust an explicit completed/paid/approved payment status (or Reverb WS / HTTP 302 -> /success).
      const rawPayStatus = String(parsedPay?.data?.status || '').trim().toLowerCase();
      const rawPayMessage = String(parsedPay?.message || '').trim().toLowerCase();
      const immediatePaid =
        ['paid', 'completed', 'approved'].includes(rawPayStatus) &&
        !rawPayMessage.includes('initiated') &&
        !rawPayMessage.includes('iniciado') &&
        !rawPayMessage.includes('pending');

      const submittedAt = new Date().toISOString();
      const session = {
        id: checkoutId,
        checkoutId,
        engine: 'http_direct',
        paysuiteReference,
        externalReference,
        callbackUrl,
        checkoutUrl,
        currentUrl: checkoutUrl,
        method: methodInfo.key,
        paymentType: methodInfo.paymentType,
        amount,
        currency: 'MZN',
        buyerName,
        buyerEmail,
        billingPhoneMasked: `***${billingPhone.slice(-4)}`,
        status: immediatePaid ? 'paid' : 'waiting_pin',
        failureCode: null,
        failureMessage: null,
        processHttpStatus: rPay.statusCode,
        processPaymentResponse: parsedPay || rPay.text.slice(0, 300),
        reverbWatcher,
        context: null,
        page: null,
        submittedAt,
        completedAt: null,
      };

      this.sessions.set(checkoutId, session);
      sessionHandedOff = true;

      if (!immediatePaid) {
        this.sessionStore.upsertPending({
          checkoutId,
          paysuiteReference,
          externalReference,
          callbackUrl,
          checkoutUrl,
          method: methodInfo.key,
          paymentType: methodInfo.paymentType,
          amount,
          currency: 'MZN',
          submittedAt,
          expiresAt: Date.now() + this.getMonitorTimeoutMs(),
        });
      }

      if (immediatePaid) {
        await this.finalizeSession(session, 'paid', { source: 'process_response' });
      } else {
        session.monitorPromise = this.monitorDirectSession(session);
      }

      if (options.wait_for_confirmation && session.monitorPromise) {
        await session.monitorPromise;
      }

      return {
        status: session.status === 'paid' ? 'paid' : 'success',
        engine: 'http_direct',
        checkout_id: checkoutId,
        paysuite_reference: paysuiteReference,
        payment_id: checkoutId,
        transaction_id: checkoutId,
        external_reference: externalReference,
        payment_type: methodInfo.paymentType,
        method: methodInfo.key,
        amount,
        currency: 'MZN',
        waiting_pin: session.status === 'waiting_pin',
        confirmed_on_page: session.status === 'paid',
        process_http_status: rPay.statusCode,
        process_response: parsedPay || rPay.text.slice(0, 300),
        duration_ms: durationMs,
        submitted_at: session.submittedAt,
        message:
          session.status === 'paid'
            ? 'Pagamento confirmado com sucesso!'
            : 'Pedido enviado para o seu telemóvel. Confirme o PIN para concluir.',
      };
    } catch (err) {
      if (!sessionHandedOff) {
        reverbWatcher.close();
      }
      throw err;
    }
  }

  monitorDirectSession(session, { maxWaitMs: customMaxWaitMs } = {}) {
    const { checkoutId } = session;
    const maxWaitMs = Number.isFinite(customMaxWaitMs) && customMaxWaitMs > 0
      ? customMaxWaitMs
      : this.getMonitorTimeoutMs();
    const reverbWatcher = session.reverbWatcher || openReverbPaymentWatcher(checkoutId);
    session.reverbWatcher = reverbWatcher;

    return new Promise((resolve) => {
      let resolved = false;
      let pollTimer = null;
      let checkingRedirect = false;

      const cleanup = () => {
        if (pollTimer) {
          clearTimeout(pollTimer);
          pollTimer = null;
        }
        clearTimeout(timeoutTimer);
        reverbWatcher.close();
      };
      session._cleanup = cleanup;

      const done = async (status, details = {}) => {
        if (resolved) return;
        resolved = true;
        cleanup();
        await this.finalizeSession(session, status, details);
        resolve({ status, checkoutId, ...details });
      };

      // 1. Reverb WebSocket (primary real-time channel; consumes zero HTTP rate limit)
      reverbWatcher.setHandler((ev) => {
        if (ev.status === 'paid') {
          void done('paid', { source: ev.source || 'reverb_ws' });
        } else if (ev.status === 'failed') {
          void done('failed', {
            source: ev.source || 'reverb_ws',
            failureCode: ev.failureCode || 'operator_declined',
            failureMessage: ev.failureMessage || 'Pagamento não aprovado pela operadora.',
          });
        }
      });

      // 2. Adaptive anti-429 HTTP 302 Guard polling (recursive setTimeout)
      const computePollIntervalMs = () => {
        const wsActive = reverbWatcher.isSubscribed();
        const rlLow =
          this.lastRateLimitRemaining !== null && this.lastRateLimitRemaining < 15;
        if (wsActive && rlLow) return 12000;
        if (wsActive) return 9000;
        if (rlLow) return 6000;
        return 3000;
      };

      const scheduleNextPoll = () => {
        if (resolved) return;
        const delayMs = computePollIntervalMs();
        pollTimer = setTimeout(async () => {
          pollTimer = null;
          if (resolved || checkingRedirect) {
            scheduleNextPoll();
            return;
          }
          checkingRedirect = true;
          try {
            const check = await checkBaseCheckoutRedirect(checkoutId);
            if (check.rateLimitRemaining !== null) {
              this.lastRateLimitRemaining = check.rateLimitRemaining;
            }
            if (!resolved && check.paid) {
              console.log(
                `[PaySuite Direct] HTTP ${check.statusCode} -> ${check.location} confirmed PAID for ${checkoutId}`,
              );
              void done('paid', { source: 'http_302_guard' });
              return;
            }
          } finally {
            checkingRedirect = false;
          }
          scheduleNextPoll();
        }, delayMs);
        pollTimer.unref?.();
      };
      scheduleNextPoll();

      // 3. Hard monitor timeout
      const timeoutTimer = setTimeout(() => {
        console.warn(`[PaySuite Direct] Timeout reached (${maxWaitMs}ms) for ${checkoutId}`);
        void done('timeout', {
          source: 'timeout',
          failureCode: 'customer_timeout',
          failureMessage: 'O tempo para confirmar o PIN no telemóvel expirou. Tente novamente.',
        });
      }, maxWaitMs);
      timeoutTimer.unref?.();
    });
  }

  async finalizeSession(session, status, details = {}) {
    if (session._finalized) return;
    session._finalized = true;

    session.status = status;
    session.failureCode = details.failureCode || null;
    session.failureMessage = details.failureMessage || null;
    session.completedAt = new Date().toISOString();
    session.currentUrl = session.page ? session.page.url() : session.currentUrl;

    const snapshot = {
      checkout_id: session.checkoutId,
      paysuite_reference: session.paysuiteReference || null,
      transaction_id: session.checkoutId,
      external_reference: session.externalReference,
      status,
      raw_status: status,
      source: details.source || details.method || null,
      method: session.method,
      payment_type: session.paymentType,
      amount: session.amount,
      currency: session.currency,
      failure_code: session.failureCode,
      failure_message: session.failureMessage,
      submitted_at: session.submittedAt,
      completed_at: session.completedAt,
      current_url: session.currentUrl,
      cachedAt: Date.now(),
    };
    this.completedSessions.set(session.checkoutId, snapshot);
    this.sessionStore.upsertCompleted(snapshot);
    session.reverbWatcher?.close();

    if (session.callbackUrl) {
      const event = status === 'paid' ? 'payment.paid' : 'payment.failed';
      await this.sendInternalCallbackWithRetry(session.callbackUrl, {
        event,
        ...snapshot,
      });
    }

    const closeDelayMs = status === 'paid' ? 5000 : 2000;
    const timer = setTimeout(async () => {
      try {
        session.reverbWatcher?.close();
        session._cleanup?.();
        await session.page?.close().catch(() => {});
        await session.context?.close().catch(() => {});
      } finally {
        this.sessions.delete(session.checkoutId);
      }
    }, closeDelayMs);
    timer.unref?.();
  }

  monitorSession(session) {
    const { page, checkoutId } = session;
    const maxWaitMs = this.getMonitorTimeoutMs();

    return new Promise((resolve) => {
      let resolved = false;
      const done = async (status, details = {}) => {
        if (resolved) return;
        resolved = true;
        clearInterval(pollTimer);
        clearTimeout(timeoutTimer);
        await this.finalizeSession(session, status, details);
        resolve({ status, checkoutId, ...details });
      };

      page.on('framenavigated', (frame) => {
        if (frame === page.mainFrame()) {
          const url = frame.url();
          if (url.toLowerCase().includes('/success')) {
            console.log(`[PaySuite Monitor] Success redirect detected for ${checkoutId}`);
            void done('paid', { source: 'redirect' });
          }
        }
      });

      page.on('response', async (res) => {
        try {
          const url = res.url();
          if (!url.includes('paysuite.tech') || url.includes('/build/assets/')) return;
          const ct = res.headers()['content-type'] || '';
          if (!ct.includes('json')) return;
          const text = await res.text().catch(() => '');
          if (!text) return;
          const lower = text.toLowerCase();
          if (
            lower.includes('"component":"checkout\\/success"') ||
            lower.includes('"component":"checkout/success"') ||
            lower.includes('"status":"paid"') ||
            lower.includes('"status":"completed"') ||
            lower.includes('"status":"approved"')
          ) {
            console.log(`[PaySuite Monitor] JSON response confirmed PAID for ${checkoutId}`);
            void done('paid', { source: 'network_json' });
          } else if (
            lower.includes('"status":"failed"') ||
            lower.includes('"status":"cancelled"') ||
            lower.includes('"status":"expired"')
          ) {
            void done('failed', {
              source: 'network_json',
              failureCode: 'operator_declined',
              failureMessage: 'Pagamento não aprovado pela operadora.',
            });
          }
        } catch {}
      });

      // Wire into early-attached Reverb WebSocket listener (socket connects on Checkout/Show mount)
      const handleWsEvent = (ev) => {
        if (ev.status === 'paid') {
          void done('paid', { source: ev.source });
        } else if (ev.status === 'failed') {
          void done('failed', {
            source: ev.source,
            failureCode: ev.failureCode,
            failureMessage: ev.failureMessage,
          });
        }
      };
      if (typeof session._setWsCallback === 'function') {
        session._setWsCallback(handleWsEvent);
        const earlyEv = typeof session._getBufferedWsEvent === 'function' ? session._getBufferedWsEvent() : null;
        if (earlyEv) {
          handleWsEvent(earlyEv);
        }
      }

      let pollTick = 0;
      let checkingRedirect = false;
      const pollTimer = setInterval(async () => {
        if (resolved) return;
        pollTick += 1;
        const evalResult = await this.inspectPageState(page);
        if (evalResult.state === 'paid') {
          console.log(`[PaySuite Monitor] DOM confirmed PAID for ${checkoutId}`);
          void done('paid', { source: 'dom' });
          return;
        }
        if (evalResult.state === 'failed' || evalResult.state === 'timeout') {
          console.log(`[PaySuite Monitor] DOM detected ${evalResult.state} for ${checkoutId}`);
          void done(evalResult.state, { source: 'dom', ...evalResult });
          return;
        }
        // Every 5 ticks (~6s), check GET /checkout/<ULID> for official server-side 302 -> /success
        if (pollTick % 5 === 0 && !checkingRedirect) {
          checkingRedirect = true;
          try {
            const redirectCheck = await checkBaseCheckoutRedirect(checkoutId);
            if (!resolved && redirectCheck.paid) {
              console.log(
                `[PaySuite Monitor] HTTP ${redirectCheck.statusCode} -> ${redirectCheck.location} confirmed PAID for ${checkoutId}`,
              );
              void done('paid', { source: 'http_302_guard' });
            }
          } finally {
            checkingRedirect = false;
          }
        }
      }, 1200);

      const timeoutTimer = setTimeout(() => {
        console.warn(`[PaySuite Monitor] Timeout reached (${maxWaitMs}ms) for ${checkoutId}`);
        void done('timeout', {
          source: 'timeout',
          failureCode: 'customer_timeout',
          failureMessage: 'O tempo para confirmar o PIN no telemóvel expirou. Tente novamente.',
        });
      }, maxWaitMs);
      timeoutTimer.unref?.();
    });
  }

  /**
   * Authoritative server-side verification for PaySuite checkout status.
   * NOTE: GET /checkout/<ULID>/success returns HTTP 200 even for UNPAID checkouts!
   * Only GET /checkout/<ULID> (without /success, no redirects) returns:
   *   - HTTP 200 when pending/unpaid
   *   - HTTP 302 -> /checkout/<ULID>/success when PAID.
   */
  async probeSuccessUrl(checkoutId) {
    const cleanId = String(checkoutId || '').trim();
    if (!cleanId) return null;
    const check = await checkBaseCheckoutRedirect(cleanId);
    if (check.paid) {
      const snapshot = {
        checkout_id: cleanId,
        transaction_id: cleanId,
        status: 'paid',
        raw_status: 'paid',
        source: 'http_302_guard',
        failure_code: null,
        failure_message: null,
        completed_at: new Date().toISOString(),
        cachedAt: Date.now(),
      };
      this.completedSessions.set(cleanId, snapshot);
      this.sessionStore.upsertCompleted(snapshot);
      return snapshot;
    }
    return null;
  }

  async getStatus(checkoutId, { probeIfUnknown = false } = {}) {
    this.pruneCompletedSessions();
    const cleanId = String(checkoutId || '').trim();
    const active = this.sessions.get(cleanId);
    if (active) {
      return {
        checkout_id: active.checkoutId,
        paysuite_reference: active.paysuiteReference || null,
        engine: active.engine || 'playwright',
        transaction_id: active.checkoutId,
        external_reference: active.externalReference,
        status: active.status,
        raw_status: active.status,
        method: active.method,
        amount: active.amount,
        currency: active.currency,
        failure_code: active.failureCode,
        failure_message: active.failureMessage,
        submitted_at: active.submittedAt,
        completed_at: active.completedAt,
      };
    }

    const completed = this.completedSessions.get(cleanId);
    if (completed) {
      const { cachedAt: _omit, ...rest } = completed;
      return rest;
    }

    if (probeIfUnknown) {
      const probed = await this.probeSuccessUrl(cleanId);
      if (probed) {
        const { cachedAt: _omit, ...rest } = probed;
        return rest;
      }
    }

    return null;
  }

  async closeSession(checkoutId) {
    const cleanId = String(checkoutId || '').trim();
    const active = this.sessions.get(cleanId);
    this.sessionStore.removePending(cleanId);
    if (!active) return { id: cleanId, status: 'not_found' };
    active.reverbWatcher?.close();
    active._cleanup?.();
    await active.page?.close().catch(() => {});
    await active.context?.close().catch(() => {});
    this.sessions.delete(cleanId);
    return { id: cleanId, status: 'closed' };
  }

  listSessions() {
    return Array.from(this.sessions.values()).map((s) => ({
      id: s.checkoutId,
      paysuite_reference: s.paysuiteReference || null,
      engine: s.engine || 'playwright',
      external_reference: s.externalReference,
      status: s.status,
      method: s.method,
      amount: s.amount,
      submitted_at: s.submittedAt,
    }));
  }
}

module.exports = {
  PaySuiteBrowserManager,
  PAYSUITE_HTTPS_AGENT,
  checkBaseCheckoutRedirect,
  openReverbPaymentWatcher,
};
