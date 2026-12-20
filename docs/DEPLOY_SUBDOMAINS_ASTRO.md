# Deploy da Arquitetura Dual-Domain com Cloudflare Tunnel + PM2

Esta arquitetura separa completamente:
- **`https://torexjournal.com`** (`marketing/` na porta `4321`): site institucional e páginas de SEO em **Astro** (HTML puro, carregamento instantâneo, sitemap automático).
- **`https://app.torexjournal.com`** (`backend-nest/` + `client/dist` na porta `3000`): aplicação SaaS **React + PWA** (Login, Registo, Dashboard, Backtesting, Torex AI, Checkout, Admin, WebSockets e API NestJS).

---

## 1. Configurar no Cloudflare Zero Trust (Dashboard) — **Zero Nginx**

No painel **Cloudflare Zero Trust → Networks → Tunnels → [Seu Túnel] → Public Hostname**, adicione/ajuste os **3 hostnames**:

| Subdomain | Domain | Service | O que serve |
| --- | --- | --- | --- |
| `app` | `torexjournal.com` | `http://127.0.0.1:3000` | React SPA + PWA + API NestJS + Socket.IO + Bull Board |
| *(vazio)* | `torexjournal.com` | `http://127.0.0.1:4321` | Site Astro SEO (`marketing/server.mjs`) |
| `www` | `torexjournal.com` | `http://127.0.0.1:4321` | Redirect 301 automático para `https://torexjournal.com` |

> O próprio Cloudflare cria automaticamente o registo DNS `CNAME` (`app.torexjournal.com` → `<tunnel-id>.cfargotunnel.com`) e o certificado SSL/HTTPS — sem precisar de Nginx nem Certbot!
>
> Se gere o túnel via ficheiro local (`~/.cloudflared/config.yml`), veja o modelo pronto em `docs/cloudflared-config.example.yml`.

---

## 2. Variáveis `.env` no `backend-nest/.env`

```env
NODE_ENV=production
FRONTEND_URL=https://app.torexjournal.com
BASE_URL=https://app.torexjournal.com
MARKETING_URL=https://torexjournal.com
CORS_ALLOWED_ORIGINS=https://torexjournal.com,https://www.torexjournal.com,https://app.torexjournal.com
TRUST_PROXY=true
```

> **Webhooks & Cookies:**
> - Os cookies seguros `__Host-torex_at` e `__Host-torex_admin` ficam isolados em `app.torexjournal.com`.
> - O `marketing/server.mjs` (porta `4321`) encaminha automaticamente `/api/*` e `/socket.io/*` para `http://127.0.0.1:3000`, pelo que webhooks já configurados em `https://torexjournal.com/api/webhook/*` (ePay, Stripe, DebitoPay, NOWPayments) continuam a funcionar sem interrupção.
> - Rotas interativas acessadas no domínio raiz (`/login`, `/register`, `/dashboard`, `/checkout`, `/admin`) são redirecionadas automaticamente (`302`) para `https://app.torexjournal.com/...`.

---

## 3. Build e PM2 na VPS

```bash
# 1. Site SEO (Astro)
cd /var/www/torexjournal.com/marketing
npm install
npm run build
pm2 start server.mjs --name "torex-marketing" --env production || pm2 restart torex-marketing

# 2. App SaaS + PWA (React + Vite — servido pelo próprio NestJS/Fastify na porta 3000)
cd /var/www/torexjournal.com/client
npm install
npm run build

# 3. Backend (NestJS + BullMQ + Bull Board + OpenAPI)
cd /var/www/torexjournal.com/backend-nest
npm install
npm run build
pm2 restart trading-cossa-api

# Persistir processos no boot
pm2 save
```

---

## 4. Alternativa opcional: Cloudflare Pages (0 carga na VPS para o SEO)
Como `marketing/` gera HTML 100% estático em `marketing/dist`, se preferir pode ligar o repositório ao **Cloudflare Pages** (build command: `npm run build`, output: `dist`, root directory: `marketing`) no domínio `torexjournal.com`, deixando no Cloudflare Tunnel apenas `app.torexjournal.com` → `http://127.0.0.1:3000`.

---

## 5. Painéis e Ferramentas de Engenharia
- **Bull Board (Filas BullMQ):** `https://app.torexjournal.com/api/admin/queues-ui` (protegido por sessão Admin + OTP; perfil Auditor somente leitura).
- **OpenAPI / Swagger (dev):** `http://127.0.0.1:3000/api/docs` e `/api/docs-json` (em produção, defina `ENABLE_SWAGGER=true` se quiser ativar com proteção Admin).
- **Gerar tipos no Frontend:**
  ```bash
  cd backend-nest && npm run openapi:export
  cd ../client && npm run api:sync
  ```
