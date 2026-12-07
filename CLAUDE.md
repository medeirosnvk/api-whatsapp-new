# WhatsappNew

API HTTP pessoal para conectar números de WhatsApp (whatsapp-web.js), enviar mensagens e atender conversas por um painel web. Visão geral, rotas e variáveis no [README](README.md).

## Estrutura

- `src/server.js`: Express. Serve `web/dist` em `/docs` e `/painel` sem chave; o resto passa por `apiKeyAuth` (header `x-api-key`).
- `src/routes/`: `instanceRoutes` (sessões), `qrCodeRoutes`, `messageRoutes` (envio por número), `chatRoutes` (painel: conversas, mensagens, mídia, SSE `/events`), `fileRoutes`.
- `src/services/`:
  - `InstanceServices/createSessionService.js`: cria o `Client` e publica os eventos (`message_create`, ack, estado, QR).
  - `chatEvents.js`: `serializeMessage` (formato das mensagens do painel, com `quoted`), `withContactNames` (nome e telefone do autor em grupos, resolvendo `@lid`), `emit` para o SSE.
  - `voiceNoteService.js`: converte áudio do navegador em OGG/Opus com `ffmpeg-static`.
- `web/`: Vite, React 19, TypeScript, Tailwind v4, shadcn (estilo radix-nova), lucide, sonner.
  - `src/painel/`: painel de atendimento (`App.tsx`, `api.ts`, `components/`).
  - `src/docs/`: documentação interativa; `data/endpoints.ts` descreve todas as rotas.
  - Identidade: tokens `--brand`, `--brand-soft`, `--spark` em `src/index.css`; `components/brand.tsx` (marca e wordmark); fontes Bricolage Grotesque (títulos) e Geist.

## Convenções

- Textos, comentários, commits e PRs em pt-BR.
- Nunca usar travessão (em dash ou en dash) em código, UI, docs ou commits: use dois-pontos, vírgula, parênteses ou hífen.
- Front: formatar com `npx prettier --no-semi --print-width 160` (sem ponto e vírgula). Backend usa ponto e vírgula.
- Listar conversas e resolver contatos roda dentro da página (`client.pupPage.evaluate` com `window.require("WAWebCollections")`); `getChats()` estoura o tempo em números grandes.
- Ao criar ou alterar uma rota, atualize `web/src/docs/data/endpoints.ts` e a tabela do README.
- Nunca imprimir, commitar ou colar a `API_KEY`: ela fica só no `.env` local e no `.env` do servidor.

## Testar

```bash
npm run dev            # API
npm run dev:web        # front com recarga
npm --prefix web run build
```

O microfone (mensagem de voz) só funciona em HTTPS ou localhost.

## Deploy

- Docker (VPS com proxy reverso): `./deploy/deploy.sh`, detalhes em [deploy/README.md](deploy/README.md). Os itens abaixo são do servidor antigo (PM2).

- Produção: PM2 `whatsapp-new` (pasta `/home/deploy/desafio/whatsapp-new`), porta 3080, atrás do nginx em https://seu-dominio.
- O servidor roda sempre a `main`: nunca fazer checkout de outra branch lá. Fluxo: branch, teste local, PR, merge, `git pull` no servidor.
- Só front mudou: `npm run build:web`, sem restart. Backend mudou: `pm2 restart whatsapp-new --update-env` (reconecta as sessões; evite no horário de envio).
- Na mesma máquina existe outra instância antiga (`api-whatsapp-desafio`, porta 3070): não mexer nela.
