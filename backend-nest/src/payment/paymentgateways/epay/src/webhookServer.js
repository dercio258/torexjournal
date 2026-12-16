const http = require('http');

/**
 * Cria e inicia um servidor local simples para escutar webhooks do ePay / RatixPay
 * @param {number} [port=3000] Porta onde o servidor vai rodar
 * @param {Function} [onPaymentUpdate] Callback executado quando um pagamento for notificado
 */
function startWebhookServer(port = 3000, onPaymentUpdate) {
  const server = http.createServer((req, res) => {
    // Rota webhook
    if (req.method === 'POST' && (req.url === '/webhooks/epay' || req.url === '/webhook' || req.url === '/')) {
      let body = '';

      req.on('data', chunk => {
        body += chunk.toString();
      });

      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          console.log('\n[WebhookServer] Notificação de pagamento recebida da ePay:');
          console.log(JSON.stringify(payload, null, 2));

          if (onPaymentUpdate) {
            onPaymentUpdate(payload);
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ status: 'success', received: true }));
        } catch (err) {
          console.error('[WebhookServer] Erro ao processar JSON do webhook:', err.message);
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
        }
      });
      return;
    }

    // Health check simples
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'online', service: 'RatixPay Webhook Listener' }));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
  });

  server.listen(port, () => {
    console.log(`[WebhookServer] Servidor webhook escutando em http://localhost:${port}/webhooks/epay`);
  });

  return server;
}

if (require.main === module) {
  const port = process.env.PORT || 3000;
  startWebhookServer(port);
}

module.exports = { startWebhookServer };
