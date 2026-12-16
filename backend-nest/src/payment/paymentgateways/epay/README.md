# RatixPay / ePay - API de Automação de Checkout com Playwright (v2.0)

API de alta performance para orquestração e preenchimento automático do checkout da **ePay** via **Playwright**.
Elimina gargalos, não realiza capturas de tela desnecessárias, mantém o navegador aquecido em memória e responde com status **201 Created** e o **ID da transação** assim que o formulário é submetido.

---

## 🔐 Autenticação Acessível

A API protege os endpoints através de uma chave de segurança configurada em `.env` (`API_SECRET_KEY=ratixpay_secret_2026`).

Você pode enviar o token de 3 formas simples:
1. **Header Authorization:** `Authorization: Bearer ratixpay_secret_2026` *(Recomendado)*
2. **Header x-api-key:** `x-api-key: ratixpay_secret_2026`
3. **Query Param:** `?token=ratixpay_secret_2026`

Para testar se seu token está correto:
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/api/auth/verify" `
  -Headers @{ Authorization = "Bearer ratixpay_secret_2026" }
```

---

## ⚡ Endpoint Principal: `POST /api/v1/checkout`

Recebe a requisição com os dados do cliente, abre o checkout no Playwright de forma ultra-rápida, seleciona M-Pesa, preenche nome/telefone/email, submete o formulário e retorna **201 Created** com o `transaction_id`.

### Exemplo de Requisição (PowerShell):

```powershell
$headers = @{
    "Authorization" = "Bearer ratixpay_secret_2026"
    "Content-Type"  = "application/json"
}

$body = @{
    checkout_url = "https://checkout.epay.co.mz/p/01m41teetdnmth3vb33f90b8se"
    payment_type = "M"                          # "M" para M-Pesa # "E" para emola
    buyer_name   = "Teste RatixPay"
    buyer_phone  = "843357697"
    buyer_email  = "derciomatsope9@gmail.com"
} | ConvertTo-Json

$response = Invoke-RestMethod -Uri "http://localhost:3000/api/v1/checkout" `
  -Method Post `
  -Headers $headers `
  -Body $body

$response
```

### Exemplo com cURL (`curl.exe`):
```bash
curl.exe -X POST "http://localhost:3000/api/v1/checkout" \
  -H "Authorization: Bearer ratixpay_secret_2026" \
  -H "Content-Type: application/json" \
  -d '{
    "checkout_url": "https://checkout.epay.co.mz/p/01m41teetdnmth3vb33f90b8se",
    "payment_type": "M",
    "buyer_name": "Teste RatixPay",
    "buyer_phone": "843357697",
    "buyer_email": "derciomatsope9@gmail.com"
  }'
```

### Resposta (`201 Created`):
```json
{
  "status": "success",
  "statusCode": 201,
  "transaction_id": "01m41teetdnmth3vb33f90b8se",
  "message": "Formulário preenchido e pagamento submetido com sucesso",
  "checkout_url": "https://checkout.epay.co.mz/p/01m41teetdnmth3vb33f90b8se",
  "payment_type": "M-Pesa",
  "customer": {
    "name": "Teste RatixPay",
    "phone": "843357697",
    "email": "derciomatsope9@gmail.com"
  },
  "duration_ms": 1280,
  "submitted_at": "2026-10-04T00:35:00.000Z"
}
```

---

## 💡 Criação Direta + Submissão Automática (Tudo em 1 Passo)

Se você não tiver uma `checkout_url` previamente criada, basta enviar os dados da cobrança (`amount`, `description`) no mesmo endpoint. O servidor criará o pedido na ePay e executará o Playwright no mesmo instante:

```powershell
$body = @{
    amount             = 2
    currency           = "MZN"
    description        = "Curso de Marketing"
    external_reference = "order-1050"
    buyer_name         = "Teste RatixPay"
    buyer_phone        = "843357697"
    buyer_email        = "derciomatsope9@gmail.com"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/api/v1/checkout" `
  -Method Post `
  -Headers @{ Authorization = "Bearer ratixpay_secret_2026"; "Content-Type" = "application/json" } `
  -Body $body
```

---

## ⚙️ Variáveis de Ambiente (`.env`)

| Variável | Descrição | Padrão |
|---|---|---|
| `API_SECRET_KEY` | Chave de autenticação da nossa API | `ratixpay_secret_2026` |
| `AUTH_REQUIRED` | Ativar ou desativar checagem de token | `true` |
| `HEADLESS` | Execução em segundo plano para fluidez máxima | `true` |
| `ENABLE_SCREENSHOTS` | Desabilitado para velocidade máxima | `false` |
| `EPAY_API_KEY` | Chave Bearer da API ePay | `sk_live_...` |
| `DEFAULT_BUYER_PHONE` | Telefone de teste padrão | `843357697` |
| `PORT` | Porta onde o microserviço local roda | `3005` |

---

## 🪝 Integração com a RatixPay (Webhooks + Polling de Contingência)

A RatixPay está integrada com a ePay seguindo as melhores práticas:
1. **Envio da Requisição (Orquestração Local):**
   - O checkout da RatixPay dispara a solicitação para o microserviço local (`http://localhost:3005/api/v1/checkout`).
   - O Playwright preenche e submete o formulário com dados do comprador (M-Pesa / e-Mola).
   - A resposta imediata retorna status `201 Created` e o `transaction_id`.

2. **Recepção de Webhooks da Loja (Prioridade Máxima):**
   - A ePay notifica os eventos em tempo real para a RatixPay:
     - `POST /hw/epay` (ou `/webhooks/epay`, `/api/webhooks/epay`)
   - **Eventos Suportados:**
     - `payment.paid`: Aprova a venda instantaneamente, credita a carteira do vendedor, envia comprovante por e-mail e notifica o comprador via WebSocket.
     - `payment.failed`: Marca a transação como falhada/cancelada.
     - `refund.approved`: Marca o pedido como reembolsado.
   - **Verificação Criptográfica de Assinatura:**
     - Header `X-Epay-Signature: t=<timestamp>,v1=<hmac_sha256(timestamp.body, EPAY_WEBHOOK_SECRET)>`
     - Header alternativo `X-EducavelPay-Signature`
     - Validação de frescura de timestamp (máx 300 segundos).

3. **Polling de Contingência (Fallback Secundário):**
   - Caso um webhook sofra atrasos ou falhas de rede, um monitoramento em background consulta o status do pedido na API ePay (`GET https://checkout.epay.co.mz/api/v1/payments/:id`) após 90 segundos.
   - Se o webhook já tiver chegado antes, o polling é automaticamente cancelado para evitar concorrência ou verificações redundantes.
