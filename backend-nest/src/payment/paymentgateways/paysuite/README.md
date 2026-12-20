# PaySuite Playwright Microservice

Serviço server-side em Playwright para automatizar links permanentes de valor aberto da PaySuite (ex.: `https://paysuite.tech/l/xawkeo6mgiik`) **sem depender de webhooks externos da PaySuite**.

## Fluxo automatizado
1. Abre o link permanente e submete o valor (`#payment-link-amount`).
2. Captura o redirect para `/checkout/<ULID>`.
3. Preenche **apenas** Nome (letras e espaços) e E-mail (mantendo o telefone de confirmação vazio).
4. Seleciona M-Pesa, E-Mola ou Mkesh, preenche o telefone de cobrança do método e submete.
5. Mantém o contexto aberto a monitorar redirect `/success`, respostas JSON e DOM PT/EN.
6. Envia callback interno assinado com HMAC-SHA256 (`x-paysuite-internal-signature`) para `POST /api/webhook/paysuite`.
7. Expõe `GET /api/v1/status/:id` para polling e fallback de verificação direta de `/checkout/<ULID>/success` após restart.

## Executar com PM2
```bash
cd backend-nest/src/payment/paymentgateways/paysuite
cp .env.example .env
pm2 start src/server.js --name torex-paysuite
```
