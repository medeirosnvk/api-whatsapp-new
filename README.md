# WhatsappNew

<img src="web/public/favicon.svg" width="56" alt="" />

WhatsappNew é um projeto de código aberto (MIT) para instalar no seu próprio ambiente: uma API HTTP para gerenciar várias conexões (números) de WhatsApp, enviar mensagens, ler conversas e acompanhar eventos em tempo real, via [whatsapp-web.js](https://wwebjs.dev/). Um painel web de atendimento vem junto. Não é um serviço: não há instância pública nem cadastro, cada pessoa roda a sua.

Apresentação do projeto: https://www.kemle.com.br/whatsappnew/

> [!WARNING]
> **Este projeto não é a API oficial do WhatsApp/Meta.** Ele usa o WhatsApp Web (whatsapp-web.js). O número pode ser restringido ou banido. Use por sua conta e risco e respeite os termos do WhatsApp. WhatsApp é marca da Meta; este projeto não tem afiliação, patrocínio nem endosso da Meta.

## O que a API faz

- Várias conexões, cada número com um nome: criar, ler o QR Code, consultar o estado, reconectar e excluir
- Envio de texto, arquivo por URL ou base64 e áudio, um destinatário por chamada
- Verificação se um número tem WhatsApp, um por chamada
- Conversas e mensagens: listar, responder citando, enviar mídia, marcar como lida e baixar arquivos
- Eventos em tempo real por Server-Sent Events em `/events`

```bash
curl -X POST http://localhost:3000/message/sendText/loja \
  -H "x-api-key: $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"number":"5500900000000","textMessage":{"text":"Olá!"}}'
```

Não há webhook, fila, envio em lote nem agendamento: a lista e o ritmo dos envios ficam no seu sistema.

## Requisitos

- Git
- Um número de WhatsApp ativo no celular, para ler o QR Code
- Com Docker: Docker com o plugin Compose (o Chromium já vai na imagem)
- Com Node: Node.js 20 ou superior. O Chrome é baixado pelo Puppeteer no `npm ci`; no Linux, podem faltar bibliotecas do sistema ([guia do Puppeteer](https://pptr.dev/troubleshooting)). O ffmpeg vem pelo pacote `ffmpeg-static`

## Instalação

```bash
git clone https://github.com/medeirosnvk/whatsapp-new.git
cd whatsapp-new
cp .env.example .env
openssl rand -hex 32   # cole o resultado em API_KEY, no .env
```

A `API_KEY` é a senha do painel e da API: não a publique. Depois escolha uma das duas formas.

### Com Docker

```bash
docker compose -f deploy/docker-compose.local.yml up -d --build
docker compose -f deploy/docker-compose.local.yml logs -f   # acompanhar
```

Usa o `Dockerfile` do projeto e o `.env` da raiz. As sessões e as mídias ficam em volumes do Docker. Se a porta 3000 estiver ocupada, coloque `HOST_PORT=3001` antes do comando.

### Com Node

```bash
npm ci
npm run build:web   # gera o painel e a documentação
npm start           # ou: npm run dev (reinicia a API ao salvar)
```

### Abrir o painel e ler o QR Code

1. Abra http://localhost:3000/painel/ e entre com a sua `API_KEY`.
2. Crie uma conexão com um nome (por exemplo, `loja`).
3. No celular, em WhatsApp > Aparelhos conectados > Conectar um aparelho, leia o QR Code. Ele vale por poucos minutos (`QR_TIMEOUT_MINUTES`); se expirar, crie a conexão de novo.
4. As conversas aparecem no painel. A documentação interativa da API fica em http://localhost:3000/docs/.

Para acessar de outro computador, publique com um proxy reverso e HTTPS (exemplo de nginx no fim deste arquivo). Não exponha a porta sem HTTPS: a chave trafega em cada chamada.

## Variáveis de ambiente

| Variável | Obrigatória | Uso |
| --- | --- | --- |
| `PORT` | sim | Porta do servidor |
| `API_KEY` | sim | Chave exigida no header `x-api-key`. Sem ela todas as rotas respondem 503 |
| `QR_TIMEOUT_MINUTES` | não | Prazo para ler o QR Code de uma sessão nova. Depois disso ela é descartada. Padrão: 5 |
| `RECONNECT_MAX_ATTEMPTS` | não | Tentativas de recriar uma sessão que caiu (espera de 5 s, 15 s, 1 min e 5 min). Só `LOGOUT`/`UNPAIRED` encerram a sessão; as outras quedas mantêm o login salvo. Padrão: 10 |
| `STARTUP_STAGGER_MS` | não | Intervalo entre a subida de cada sessão ao iniciar. Padrão: 20000 |
| `WATCHDOG_INTERVAL_MS` | não | Verificação do estado das sessões abertas (`getState`); 3 falhas seguidas recriam a sessão. Padrão: 60000 |
| `PROTOCOL_TIMEOUT_MS` | não | Tempo máximo de cada comando ao Chromium. Padrão: 120000 |
| `WWEBJS_WEB_VERSION` | não | Fixa a versão do WhatsApp Web (ex.: `2.3000.1058283154-alpha`, do cache wppconnect-team/wa-version). Vazio: versão ao vivo |
| `PUBLIC_URL` | não | Endereço público completo (ex.: `https://seu-dominio.com`), usado nas URLs de `/listAllFiles`. Vazio: o endereço da requisição ou `X-Forwarded-Proto`/`X-Forwarded-Host` do proxy |
| `NODE_ENV` | não | `production` liga o HTTPS |
| `SSL_CERT_DIR` | com `production` sem proxy | Pasta do certificado HTTPS (ex.: `/etc/letsencrypt/live/seu-dominio.com`) |
| `TLS` | não | `proxy`: sobe em HTTP mesmo em `production`, com o HTTPS no proxy reverso |
| `DATA_DIR` | não | Pasta do `clientData.json`. Padrão: raiz do projeto |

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
| POST | `/chat/whatsappNumbers/:sessionName` | `{ numbers: ["55..."] }`: verifica se o número tem WhatsApp (só o primeiro número da lista é verificado) |
| GET | `/listAllFiles` | Lista as mídias recebidas, com a URL de cada uma (base: `PUBLIC_URL` ou o host da requisição) |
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

## Rodar em um servidor

- **Docker:** o mesmo `docker-compose.local.yml`, atrás de um proxy reverso com HTTPS. Há também um exemplo com Caddy e rede própria em [deploy/README.md](deploy/README.md).
- **PM2:** depois da instalação com Node, `pm2 start src/server.js --name whatsapp-new`. Ao atualizar: `git pull`, `npm ci`, `npm run build:web` e `pm2 restart whatsapp-new`.

Reiniciar o processo reconecta as sessões salvas; alguma pode pedir novo QR Code.

### HTTPS (nginx)

Em produção a API escuta em HTTP e o nginx faz o HTTPS na frente (certificado Let's Encrypt via certbot). O site precisa de `proxy_buffering off` e `proxy_read_timeout` longo para o `/events` (SSE) e de `client_max_body_size` acima de 50 MB para os anexos:

```nginx
server {
    server_name whatsappnew.exemplo.com;
    client_max_body_size 60m;

    location / {
        proxy_pass http://127.0.0.1:3000;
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

## Licença

[MIT](LICENSE): sem garantia de qualquer tipo. A [whatsapp-web.js](https://github.com/pedroslopez/whatsapp-web.js) (Apache-2.0) é usada como dependência npm, sem cópia do código neste projeto; ela e as demais dependências seguem as próprias licenças.
