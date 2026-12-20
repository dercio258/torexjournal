import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, 'dist');
const PORT = Number(process.env.MARKETING_PORT || process.env.PORT || 4321);
const HOST = process.env.HOST || '127.0.0.1';
const APP_URL = (process.env.PUBLIC_APP_URL || 'https://app.torexjournal.com').replace(/\/+$/, '');
const SITE_URL = (process.env.PUBLIC_SITE_URL || 'https://torexjournal.com').replace(/\/+$/, '');
const BACKEND_ORIGIN = (process.env.BACKEND_INTERNAL_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.xml', '.txt', '.svg']);

const APP_REDIRECT_PATTERN =
  /^\/(en\/)?(login|register|dashboard|checkout|admin|trades|journal|backtest|torex-ai|reports|profile|configuration|notifications|payments|verify-account|forgot-password|two-factor|privacy|terms|refund-policy|cookies)(\/|$)/i;

function proxyToBackend(req, res) {
  const target = new URL(req.url || '/', BACKEND_ORIGIN);
  const proxyReq = http.request(
    {
      hostname: target.hostname,
      port: target.port || 80,
      path: `${target.pathname}${target.search}`,
      method: req.method,
      headers: {
        ...req.headers,
        'x-forwarded-host': req.headers.host || '',
      },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    },
  );

  proxyReq.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    }
    res.end(JSON.stringify({ statusCode: 502, message: 'Backend upstream unavailable' }));
  });

  req.pipe(proxyReq, { end: true });
}

function resolveStaticFile(pathname) {
  let cleanPath;
  try {
    cleanPath = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  const normalized = path.posix.normalize(cleanPath).replace(/^(\.\.[/\\])+/, '');
  const candidates =
    normalized === '/'
      ? [path.join(DIST_DIR, 'index.html')]
      : [
          path.join(DIST_DIR, normalized),
          path.join(DIST_DIR, `${normalized}.html`),
          path.join(DIST_DIR, normalized, 'index.html'),
        ];

  for (const candidate of candidates) {
    const resolved = path.resolve(candidate);
    if (!resolved.startsWith(DIST_DIR)) continue;
    try {
      const stat = fs.statSync(resolved);
      if (stat.isFile()) return resolved;
    } catch {
      // try next candidate
    }
  }
  return null;
}

const server = http.createServer((req, res) => {
  const rawHost = String(req.headers.host || '').toLowerCase();
  const rawUrl = req.url || '/';

  // Canonical redirect: www.torexjournal.com -> torexjournal.com
  if (rawHost.startsWith('www.')) {
    res.writeHead(301, { Location: `${SITE_URL}${rawUrl}` });
    res.end();
    return;
  }

  const parsedUrl = new URL(rawUrl, SITE_URL);
  const pathname = parsedUrl.pathname;

  // Keep existing /api/* webhooks alive on apex domain via transparent local proxy to NestJS
  if (pathname.startsWith('/api/') || pathname === '/api' || pathname.startsWith('/socket.io/')) {
    proxyToBackend(req, res);
    return;
  }

  // Forward interactive app routes to app.torexjournal.com
  if (APP_REDIRECT_PATTERN.test(pathname)) {
    res.writeHead(302, { Location: `${APP_URL}${rawUrl}` });
    res.end();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const filePath = resolveStaticFile(pathname);
  if (!filePath) {
    const fallback404 = path.join(DIST_DIR, '404.html');
    if (fs.existsSync(fallback404)) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(fallback404).pipe(res);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const isImmutable = pathname.startsWith('/_astro/');
  const isAsset = pathname.startsWith('/assets/') || ext === '.png' || ext === '.jpg' || ext === '.webp';

  const headers = {
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cache-Control': isImmutable
      ? 'public, max-age=31536000, immutable'
      : isAsset
        ? 'public, max-age=2592000'
        : 'public, max-age=300, stale-while-revalidate=600',
  };

  if (req.method === 'HEAD') {
    res.writeHead(200, headers);
    res.end();
    return;
  }

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (COMPRESSIBLE.has(ext) && acceptEncoding.includes('gzip')) {
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(zlib.createGzip()).pipe(res);
    return;
  }

  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Torex Marketing (Astro) listening on http://${HOST}:${PORT} -> App: ${APP_URL}`);
});
