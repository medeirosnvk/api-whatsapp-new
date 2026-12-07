# WhatsappNew

<img src="web/public/favicon.svg" width="56" alt="" />

WhatsappNew é a API HTTP da Cobrance para conectar números de WhatsApp (via [whatsapp-web.js](https://wwebjs.dev/)), enviar mensagens e atender as conversas por um painel web.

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
| `QR_TIMEOUT_MINUTES` | não | Prazo para ler o QR Code de uma sessão nova. Depois disso ela é descartada. Padrão: 5 |
| `HOST_IP` | sim | Endereço público da API, usado na URL das mídias recebidas |
| `NODE_ENV` | não | `production` liga o HTTPS |
| `SSL_CERT_DIR` | não | Pasta do certificado HTTPS. Padrão: `/etc/letsencrypt/live/whatsapp.cobrance.online` |

## Autenticação

Todas as rotas exigem o header `x-api-key: <API_KEY>`. As páginas `/docs` e `/painel` abrem sem a chave e pedem a chave para chamar a API.

```bash
curl -H "x-api-key: $API_KEY" https://seu-dominio:PORT/instance/getAllSessions
```

## Painel e documentação

O front fica em `web/` (React + Vite + shadcn/ui) e tem duas páginas servidas pela própria API:

- **`/painel`**: painel de atendimento. Entre com a API key, escolha a conexão e veja as conversas em tempo real, com mídias e resposta direta.
- **`/docs`**: documentação interativa. Lista todas as rotas com parâmetros,
exemplos de resposta e cURL, e permite testar cada rota informando a API key no topo da página.

Gere o build antes de iniciar a API:

```bash
npm run build:web   # gera web/dist, servido em /docs e /painel
npm run dev:web     # desenvolvimento com recarga (abra /docs/ ou /painel/ e informe a URL da API)
```

Ao criar ou alterar uma rota, atualize `web/src/docs/data/endpoints.ts`.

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
| GET | `/listAllFiles` | Lista as mídias recebidas |
| GET | `/media/...` | Arquivos das mídias recebidas |
| GET | `/events` | Eventos em tempo real (SSE) para o painel |
| GET | `/chats/:sessionName` | Conversas da conexão |
| GET | `/chats/:sessionName/:chatId/messages` | Mensagens da conversa (`?limit=`) |
| POST | `/chats/:sessionName/:chatId/messages` | Responde na conversa `{ text }` |
| POST | `/chats/:sessionName/:chatId/seen` | Marca como lida |
| GET | `/chats/:sessionName/:chatId/avatar` | Foto de perfil |
| GET | `/chats/:sessionName/messages/:messageId/media` | Mídia de uma mensagem |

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
npm run build:web
pm2 restart api-whatsapp-new
```

Reiniciar o processo reconecta as sessões a partir de `.wwebjs_auth/`. Alguma sessão pode pedir novo QR Code, então prefira fazer isso fora do horário de envio.
