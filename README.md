# api-whatsapp-new

API HTTP da Cobrance para conectar números de WhatsApp (via [whatsapp-web.js](https://wwebjs.dev/)), enviar mensagens e repassar as mensagens recebidas para um webhook.

## Requisitos

- Node.js 20 ou superior
- Chromium/Chrome (baixado pelo Puppeteer na instalação)

## Instalação

```bash
npm ci
cp .env.example .env   # preencha as variáveis
npm start              # ou: npm run dev (reinicia ao salvar)
```

## Variáveis de ambiente

| Variável | Obrigatória | Uso |
| --- | --- | --- |
| `PORT` | sim | Porta do servidor |
| `API_KEY` | sim | Chave exigida no header `x-api-key`. Sem ela todas as rotas respondem 503 |
| `HOST_IP` | sim | Endereço público da API, usado na URL das mídias recebidas |
| `WEBHOOK_URL` | não | Recebe (POST) as mensagens que chegam no WhatsApp. Sem ela, nada é repassado |
| `NODE_ENV` | não | `production` liga o HTTPS |
| `SSL_CERT_DIR` | não | Pasta do certificado HTTPS. Padrão: `/etc/letsencrypt/live/whatsapp.cobrance.online` |

## Autenticação

Todas as rotas exigem o header `x-api-key: <API_KEY>`, exceto `/media`, que é público porque a URL das mídias vai no webhook.

```bash
curl -H "x-api-key: $API_KEY" https://seu-dominio:PORT/instance/getAllSessions
```

## Documentação

A documentação interativa fica em **`/docs`** (ex.: `http://localhost:3000/docs`). Ela lista todas as rotas com parâmetros,
exemplos de resposta e cURL, e permite testar cada rota informando a API key no topo da página.

O código fica em `docs/` (React + Vite + shadcn/ui). Gere o build antes de iniciar a API:

```bash
npm run build:docs   # gera docs/dist, servido em /docs
npm run dev:docs     # desenvolvimento da documentação com recarga
```

Ao criar ou alterar uma rota, atualize `docs/src/data/endpoints.ts`.

## Rotas

| Método | Rota | Descrição |
| --- | --- | --- |
| POST | `/instance/create` | Cria a sessão `{ instanceName }` e gera o QR Code |
| GET | `/instance/connect/:sessionName` | QR Code em base64 |
| GET | `/instance/connect/image/:sessionName` | QR Code em PNG |
| GET | `/instance/connectionState/:instanceName` | Estado da conexão |
| GET | `/instance/getAllSessions` | Sessões em memória |
| GET | `/instance/fetchInstances` | Sessões conectadas (clientData.json) |
| GET | `/instance/fetchAllInstances` | Todas as sessões (clientData.json) |
| GET | `/instance/listFolders` | Pastas de autenticação existentes |
| POST | `/instance/restore/:sessionName` | Reconecta uma sessão |
| POST | `/instance/restoreAll` | Reconecta todas as sessões |
| DELETE | `/instance/logout/:sessionName` | Desconecta e apaga a sessão |
| DELETE | `/instance/logoutAll` | Desconecta todas as sessões |
| DELETE | `/instance/deleteSession/:sessionName` | Apaga uma sessão já desconectada |
| DELETE | `/instance/clearUnusedSessions` | Apaga as sessões que não estão conectadas |
| DELETE | `/qrcodes` | Apaga as imagens de QR Code |
| POST | `/message/sendText/:instanceName` | `{ number, textMessage: { text } }` |
| POST | `/message/sendMedia/:instanceName` | `{ number, mediaMessage: { media (URL), fileName, caption } }` |
| POST | `/message/sendBase64/:instanceName` | `{ number, mediaMessage: { base64, mimeType, fileName, caption } }` |
| POST | `/message/sendAudioBase64/:instanceName` | `{ number, mediaMessage: { base64, fileName, caption } }` |
| POST | `/chat/whatsappNumbers/:sessionName` | `{ numbers: ["55..."] }`: verifica se o número tem WhatsApp |
| POST | `/acordo/newVoice/sendMessage` | Query `iddevedor`, `plano`, `telefone`; header `x-cobrance-token` |
| GET | `/listAllFiles` | Lista as mídias recebidas |
| GET | `/media/...` | Arquivos das mídias recebidas (público) |

Números de envio: formato internacional começando com 55, com 12 ou 13 dígitos.

## Dados gerados em execução (fora do git)

| Caminho | Conteúdo |
| --- | --- |
| `.wwebjs_auth/` | Autenticação das sessões |
| `clientData.json` | Estado persistido das sessões |
| `qrcodes/` | QR Codes de pareamento |
| `src/media/` | Mídias recebidas |

## Deploy (PM2)

```bash
git pull
npm ci
npm run build:docs
pm2 restart api-whatsapp-new
```

Reiniciar o processo reconecta as sessões a partir de `.wwebjs_auth/`. Alguma sessão pode pedir novo QR Code, então prefira fazer isso fora do horário de envio.
