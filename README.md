# WhatsappNew

<img src="web/public/favicon.svg" width="56" alt="" />

WhatsappNew é uma API HTTP para conectar números de WhatsApp (via [whatsapp-web.js](https://wwebjs.dev/)), enviar mensagens e atender as conversas por um painel web.

## Requisitos

- Node.js 20 ou superior
- Chromium/Chrome (baixado pelo Puppeteer na instalação)
- ffmpeg: vem pelo pacote `ffmpeg-static`, usado para converter áudio gravado no navegador em mensagem de voz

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
| `SSL_CERT_DIR` | com `production` sem proxy | Pasta do certificado HTTPS (ex.: `/etc/letsencrypt/live/seu-dominio.com`) |
| `TLS` | não | `proxy`: sobe em HTTP mesmo em `production`, com o HTTPS no proxy reverso |
| `DATA_DIR` | não | Pasta do `clientData.json`. Padrão: raiz do projeto |

## Deploy com Docker

Veja [deploy/README.md](deploy/README.md).

## Autenticação

Todas as rotas exigem o header `x-api-key: <API_KEY>`. As páginas `/docs` e `/painel` abrem sem a chave e pedem a chave para chamar a API.

```bash
curl -H "x-api-key: $API_KEY" https://seu-dominio:PORT/instance/getAllSessions
```

## Painel e documentação

O front fica em `web/` (React + Vite + shadcn/ui) e tem duas páginas servidas pela própria API:

- **`/painel`**: painel de atendimento. Entre com a API key, escolha a conexão e atenda as conversas em tempo real:
  - conexões: criar, ler o QR Code, reconectar e excluir
  - conversas: todas, não lidas, grupos e arquivadas (em guia separada), com nome dos contatos nos grupos
  - mensagens: fotos e vídeos no estilo do WhatsApp, documentos, figurinhas e player de áudio com velocidade 1×, 1,5× e 2×
  - resposta citando uma mensagem (passe o mouse ou dê dois cliques no balão)
  - emojis e figurinhas (recentes e criação a partir de uma imagem), anexos e prints colados
  - mensagem de voz gravada no navegador, pelo botão de microfone. O microfone só funciona em HTTPS ou localhost
- **`/docs`**: documentação interativa. Lista todas as rotas com parâmetros, exemplos de resposta e cURL, e permite testar cada rota informando a API key no topo da página.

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
| DELETE | `/instance/:sessionName` | Exclui a conexão em qualquer estado (usada pelo painel) |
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
| GET | `/chats/:sessionName` | Conversas da conexão, inclusive arquivadas (`?limit=`, padrão 100, até 500) |
| GET | `/chats/:sessionName/:chatId/messages` | Mensagens da conversa (`?limit=`), com mensagem citada e nome do autor nos grupos |
| POST | `/chats/:sessionName/:chatId/messages` | Responde na conversa `{ text, quotedMessageId? }` |
| POST | `/chats/:sessionName/:chatId/media` | Envia arquivo `{ base64, mimetype, filename?, caption?, as?, quotedMessageId? }`; `as`: auto, document, sticker ou voice |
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

A instância de produção roda sempre a branch `main`: teste localmente, abra o PR, mescle e só então atualize o servidor.

```bash
git pull
npm ci                          # só quando package-lock.json mudou
npm run build:web               # front (painel e docs); não derruba as conexões
pm2 restart whatsapp-new    # só quando o backend (src/) mudou
```

Reiniciar o processo reconecta as sessões a partir de `.wwebjs_auth/`. Alguma sessão pode pedir novo QR Code, então prefira fazer isso fora do horário de envio. Mudança só no front não precisa de restart.

### HTTPS (nginx)

Em produção a API escuta em HTTP e o nginx faz o HTTPS na frente (certificado Let's Encrypt via certbot). O site precisa de `proxy_buffering off` e `proxy_read_timeout` longo para o `/events` (SSE) e de `client_max_body_size` acima de 50 MB para os anexos:

```nginx
server {
    server_name whatsappnew.exemplo.com;
    client_max_body_size 60m;

    location / {
        proxy_pass http://127.0.0.1:3080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_read_timeout 1h;
    }
}
```

Depois: `certbot --nginx -d whatsappnew.exemplo.com --redirect`.
