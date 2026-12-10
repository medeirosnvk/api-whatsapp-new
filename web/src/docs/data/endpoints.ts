export type HttpMethod = "GET" | "POST" | "DELETE"

export interface Param {
  name: string
  in: "path" | "query" | "header" | "body"
  type: string
  required: boolean
  description: string
}

export interface ResponseExample {
  status: number
  description: string
  body?: unknown
  /** Corpo que não é JSON (texto ou imagem). */
  raw?: string
}

export interface Endpoint {
  id: string
  method: HttpMethod
  path: string
  title: string
  description: string
  /** false só para /media. */
  auth: boolean
  params?: Param[]
  body?: unknown
  responses: ResponseExample[]
  notes?: string[]
  /** Troca a aba "Testar" por um componente próprio. */
  tryIt?: "qr-connect"
}

export interface EndpointGroup {
  id: string
  title: string
  description: string
  endpoints: Endpoint[]
}

const sessionParam = (name = "sessionName"): Param => ({
  name,
  in: "path",
  type: "string",
  required: true,
  description: "Nome da sessão (instância) do WhatsApp.",
})

const numberRule = "Formato internacional começando com 55, com 12 ou 13 dígitos. Outros caracteres são ignorados."

const chatMessageExample = {
  id: "false_5551999998888@c.us_3EB0C767D26A1D3F4B2A",
  chatId: "5551999998888@c.us",
  fromMe: false,
  author: null,
  body: "Oi, quero negociar minha dívida",
  type: "chat",
  timestamp: 1765025700,
  hasMedia: false,
  mimetype: null,
  filename: null,
  ack: 1,
  quoted: null,
}

const sendResponses: ResponseExample[] = [
  { status: 200, description: "Mensagem aceita para envio.", body: { status: "PENDING" } },
  {
    status: 400,
    description: "Campos obrigatórios ausentes (resposta em texto simples, citando os campos).",
    raw: "instanceName, number, and mediaMessage.base64 are required",
  },
  {
    status: 500,
    description: "Sessão desconectada, número inválido, número sem WhatsApp ou falha no envio.",
    body: { error: "O número 5551999998888 não está registrado no WhatsApp." },
  },
]

export const groups: EndpointGroup[] = [
  {
    id: "instancias",
    title: "Instâncias",
    description: "Criar, conectar, consultar e remover sessões do WhatsApp.",
    endpoints: [
      {
        id: "instance-create",
        method: "POST",
        path: "/instance/create",
        title: "Criar sessão",
        description:
          "Cria a sessão e inicia o WhatsApp Web, que gera o QR Code para conectar o celular. O QR muda a cada ~20 s (evento qr em /events e GET /instance/connect/:sessionName). Sem leitura dentro do prazo (QR_TIMEOUT_MINUTES, padrão 5 min), a sessão é descartada.",
        auth: true,
        params: [{ name: "instanceName", in: "body", type: "string", required: true, description: "Nome da nova sessão: 1 a 50 letras, números, _ ou -." }],
        body: { instanceName: "desafio43" },
        responses: [
          {
            status: 200,
            description: "Sessão criada, aguardando a leitura do QR Code.",
            body: { message: "Sessão desafio43 criada com sucesso.", sessionName: "desafio43", state: "connecting", qrExpiresAt: "2026-12-07T15:05:00.000Z" },
          },
          { status: 400, description: "Nome inválido.", body: { error: "Nome da sessão inválido. Use de 1 a 50 letras, números, _ ou -." } },
          { status: 500, description: "Erro ao criar a sessão.", body: { error: "mensagem do erro" } },
        ],
        notes: ["Na aba Testar você cria a sessão e já vê o QR Code, atualizado a cada troca, até o celular conectar."],
        tryIt: "qr-connect",
      },
      {
        id: "instance-connection-state",
        method: "GET",
        path: "/instance/connectionState/:instanceName",
        title: "Estado da conexão",
        description: "Estado atual da sessão em memória.",
        auth: true,
        params: [sessionParam("instanceName")],
        responses: [
          {
            status: 200,
            description: "Estado da sessão: connecting, open, reconnecting, disconnected, auth_failure, error ou banned (banned só quando o WhatsApp avisa o banimento).",
            body: { instanceName: "desafio43", state: "open" },
          },
          { status: 404, description: "Sessão não encontrada.", body: { error: "Instance not found", instanceName: "desafio43" } },
          { status: 500, description: "Client não inicializado.", body: { error: "Client not initialized", instanceName: "desafio43" } },
        ],
      },
      {
        id: "instance-get-all-sessions",
        method: "GET",
        path: "/instance/getAllSessions",
        title: "Listar sessões em memória",
        description: "Sessões carregadas no processo, com o número e o nome do perfil quando conectadas.",
        auth: true,
        responses: [
          {
            status: 200,
            description: "Lista de sessões.",
            body: {
              sessions: [
                {
                  sessionName: "desafio43",
                  connectionState: "open",
                  info: { pushname: "Minha Empresa", wid: { server: "c.us", user: "5551999998888", _serialized: "5551999998888@c.us" } },
                  connectionDateTime: "12/6/2026, 10:15:00 AM",
                },
              ],
            },
          },
          { status: 200, description: "Nenhuma sessão.", body: { message: "No sessions found.", sessions: [] } },
        ],
      },
      {
        id: "instance-fetch-instances",
        method: "GET",
        path: "/instance/fetchInstances",
        title: "Listar sessões conectadas",
        description: "Sessões com estado open registradas no clientData.json.",
        auth: true,
        responses: [
          { status: 200, description: "Sessões conectadas.", body: [{ instance: { instanceName: "desafio43", owner: "5551999998888" } }] },
          { status: 404, description: "clientData.json ainda não existe.", body: [] },
        ],
      },
      {
        id: "instance-fetch-all-instances",
        method: "GET",
        path: "/instance/fetchAllInstances",
        title: "Listar todas as sessões",
        description: "Todas as sessões registradas no clientData.json, conectadas ou não.",
        auth: true,
        responses: [
          {
            status: 200,
            description: "Sessões registradas.",
            body: [
              {
                instance: {
                  sessionName: "desafio43",
                  lastLoggedOut: null,
                  connectionState: "open",
                  wid: { user: "5551999998888" },
                  connectionDateTime: "12/6/2026, 10:15:00 AM",
                },
              },
            ],
          },
          { status: 404, description: "clientData.json ainda não existe.", body: [] },
        ],
      },
      {
        id: "instance-list-folders",
        method: "GET",
        path: "/instance/listFolders",
        title: "Listar pastas de autenticação",
        description: "Sessões que têm dados de autenticação salvos em .wwebjs_auth.",
        auth: true,
        responses: [{ status: 200, description: "Nomes das sessões.", body: { instances: ["desafio42", "desafio43"] } }],
      },
      {
        id: "instance-restore",
        method: "POST",
        path: "/instance/restore/:sessionName",
        title: "Reconectar sessão",
        description: "Reconecta uma sessão a partir da autenticação salva, sem novo QR Code quando ela ainda é válida.",
        auth: true,
        params: [sessionParam()],
        responses: [
          { status: 200, description: "Reconexão iniciada.", body: { success: true, message: "Session desafio43 restored successfully" } },
          { status: 403, description: "Erro ao reconectar.", body: { error: "Error restoring session: mensagem do erro" } },
        ],
      },
      {
        id: "instance-restore-all",
        method: "POST",
        path: "/instance/restoreAll",
        title: "Reconectar todas as sessões",
        description: "Reconecta todas as sessões com pasta de autenticação.",
        auth: true,
        responses: [{ status: 200, description: "Reconexão iniciada.", body: { success: true, message: "Todas as sessões foram restauradas com sucesso" } }],
        notes: ["A resposta volta antes de as sessões terminarem de conectar. Confira com /instance/getAllSessions."],
      },
      {
        id: "instance-logout",
        method: "DELETE",
        path: "/instance/logout/:sessionName",
        title: "Desconectar sessão",
        description: "Faz logout no WhatsApp, apaga a autenticação e remove a sessão. Para usar o número de novo é preciso ler um novo QR Code.",
        auth: true,
        params: [sessionParam()],
        responses: [
          { status: 200, description: "Sessão desconectada.", body: { success: true, message: "Session desafio43 disconnected successfully" } },
          { status: 500, description: "Erro ao desconectar.", body: { error: "Error disconnecting session: mensagem do erro" } },
        ],
      },
      {
        id: "instance-delete",
        method: "DELETE",
        path: "/instance/:sessionName",
        title: "Excluir conexão",
        description:
          "Exclui a conexão em qualquer estado (conectada, aguardando QR Code ou desconectada): faz logout no WhatsApp quando possível e apaga autenticação, QR Code e registro. É a exclusão usada pelo painel.",
        auth: true,
        params: [sessionParam()],
        responses: [
          {
            status: 200,
            description: "Conexão excluída. Publica o evento session com state removed.",
            body: { success: true, message: "Sessão desafio43 excluída." },
          },
          { status: 404, description: "Não existe conexão com esse nome.", body: { error: "Sessão desafio43 não encontrada." } },
        ],
      },
      {
        id: "instance-logout-all",
        method: "DELETE",
        path: "/instance/logoutAll",
        title: "Desconectar todas as sessões",
        description: "Faz logout de todas as sessões com pasta de autenticação.",
        auth: true,
        responses: [
          { status: 200, description: "Sessões desconectadas.", body: { success: true, message: "All sessions disconnected successfully" } },
          { status: 500, description: "Erro ao desconectar.", body: { error: "Error disconnecting all sessions: mensagem do erro" } },
        ],
      },
      {
        id: "instance-delete-session",
        method: "DELETE",
        path: "/instance/deleteSession/:sessionName",
        title: "Apagar sessão desconectada",
        description: "Apaga a autenticação e o registro de uma sessão que já está com estado disconnected.",
        auth: true,
        params: [sessionParam()],
        responses: [
          { status: 200, description: "Sessão apagada.", body: "Sessão desafio43 removida com sucesso." },
          { status: 404, description: "Sessão inexistente ou ainda conectada.", body: "Sessão não encontrada ou não está desconectada." },
        ],
      },
      {
        id: "instance-clear-unused",
        method: "DELETE",
        path: "/instance/clearUnusedSessions",
        title: "Apagar sessões não conectadas",
        description:
          "Apaga todas as sessões que não estão com estado open, inclusive as que aguardam leitura de QR Code, e pastas de autenticação sem registro.",
        auth: true,
        responses: [{ status: 200, description: "Limpeza feita.", body: "Sessões não utilizadas foram removidas com sucesso." }],
      },
    ],
  },
  {
    id: "qrcode",
    title: "QR Code",
    description: "QR Code de pareamento das sessões.",
    endpoints: [
      {
        id: "qr-base64",
        method: "GET",
        path: "/instance/connect/:sessionName",
        title: "QR Code em base64",
        description: "QR Code atual da sessão como data URL, pronto para um <img src>. Muda a cada ~20 s: consulte de novo ou ouça o evento qr em /events.",
        auth: true,
        params: [sessionParam()],
        responses: [
          {
            status: 200,
            description: "QR Code disponível. expiresAt é quando a sessão será descartada se não conectar.",
            body: { instance: "desafio43", state: "connecting", expiresAt: "2026-12-07T15:05:00.000Z", base64: "data:image/png;base64,iVBORw0KGgo..." },
          },
          {
            status: 404,
            description: "Sem QR Code: a sessão já conectou (state open), ainda está iniciando ou não existe (state null).",
            body: { instance: "desafio43", state: "open", expiresAt: null, error: "QR code not found" },
          },
        ],
      },
      {
        id: "qr-image",
        method: "GET",
        path: "/instance/connect/image/:sessionName",
        title: "QR Code em PNG",
        description: "QR Code atual da sessão como imagem PNG.",
        auth: true,
        params: [sessionParam()],
        responses: [
          { status: 200, description: "Imagem PNG (Content-Type: image/png).", raw: "<imagem PNG>" },
          { status: 404, description: "Sem QR Code para a sessão.", body: { error: "QR code not found" } },
        ],
      },
      {
        id: "qr-delete",
        method: "DELETE",
        path: "/qrcodes",
        title: "Apagar QR Codes",
        description: "Apaga todas as imagens de QR Code salvas.",
        auth: true,
        responses: [{ status: 200, description: "Imagens apagadas.", body: { success: true, message: "All QR code images deleted successfully" } }],
        notes: ["Uma sessão aguardando pareamento só gera um novo QR Code quando for reiniciada."],
      },
    ],
  },
  {
    id: "mensagens",
    title: "Mensagens",
    description: "Envio de texto e mídia, e verificação de números.",
    endpoints: [
      {
        id: "send-text",
        method: "POST",
        path: "/message/sendText/:instanceName",
        title: "Enviar texto",
        description: "Envia uma mensagem de texto. O número precisa ter WhatsApp.",
        auth: true,
        params: [
          sessionParam("instanceName"),
          { name: "number", in: "body", type: "string", required: true, description: numberRule },
          { name: "textMessage.text", in: "body", type: "string", required: true, description: "Texto da mensagem." },
        ],
        body: { number: "5551999998888", textMessage: { text: "Olá! Sua fatura vence amanhã." } },
        responses: sendResponses,
      },
      {
        id: "send-media",
        method: "POST",
        path: "/message/sendMedia/:instanceName",
        title: "Enviar mídia por URL",
        description: "Baixa o arquivo da URL e envia. O tipo vem do Content-Type da resposta da URL.",
        auth: true,
        params: [
          sessionParam("instanceName"),
          { name: "number", in: "body", type: "string", required: true, description: numberRule },
          { name: "mediaMessage.media", in: "body", type: "string", required: true, description: "URL pública do arquivo." },
          { name: "mediaMessage.fileName", in: "body", type: "string", required: false, description: "Nome do arquivo exibido." },
          { name: "mediaMessage.caption", in: "body", type: "string", required: false, description: "Legenda." },
        ],
        body: {
          number: "5551999998888",
          mediaMessage: { media: "https://exemplo.com/boleto.pdf", fileName: "boleto.pdf", caption: "Segue o seu boleto" },
        },
        responses: sendResponses,
      },
      {
        id: "send-base64",
        method: "POST",
        path: "/message/sendBase64/:instanceName",
        title: "Enviar mídia em base64",
        description: "Envia imagem, PDF ou outro arquivo a partir do conteúdo em base64.",
        auth: true,
        params: [
          sessionParam("instanceName"),
          { name: "number", in: "body", type: "string", required: true, description: numberRule },
          { name: "mediaMessage.base64", in: "body", type: "string", required: true, description: "Conteúdo do arquivo em base64, sem o prefixo data:." },
          { name: "mediaMessage.mimeType", in: "body", type: "string", required: true, description: "Ex.: image/png, image/jpeg, application/pdf." },
          { name: "mediaMessage.fileName", in: "body", type: "string", required: false, description: "Nome do arquivo exibido." },
          { name: "mediaMessage.caption", in: "body", type: "string", required: false, description: "Legenda." },
        ],
        body: {
          number: "5551999998888",
          mediaMessage: { mimeType: "image/png", fileName: "qrcode.png", caption: "Pague pelo PIX", base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB..." },
        },
        responses: sendResponses,
      },
      {
        id: "send-audio-base64",
        method: "POST",
        path: "/message/sendAudioBase64/:instanceName",
        title: "Enviar áudio em base64",
        description: "Envia um áudio em base64. Testa os tipos de áudio (webm, ogg, mp3, wav, aac etc.) até um ser aceito.",
        auth: true,
        params: [
          sessionParam("instanceName"),
          { name: "number", in: "body", type: "string", required: true, description: numberRule },
          { name: "mediaMessage.base64", in: "body", type: "string", required: true, description: "Áudio em base64. Aceita com ou sem o prefixo data:." },
          { name: "mediaMessage.fileName", in: "body", type: "string", required: false, description: "Nome do arquivo." },
        ],
        body: { number: "5551999998888", mediaMessage: { fileName: "audio.ogg", base64: "T2dnUwACAAAAAAAAAAA..." } },
        responses: sendResponses,
        notes: ["Responde 200 mesmo se nenhum tipo de áudio for aceito. As falhas ficam só no log do servidor."],
      },
      {
        id: "check-number",
        method: "POST",
        path: "/chat/whatsappNumbers/:sessionName",
        title: "Verificar número",
        description: "Confere se o primeiro número da lista tem WhatsApp. Números com 13 dígitos têm o nono dígito removido antes da consulta.",
        auth: true,
        params: [
          sessionParam(),
          { name: "numbers", in: "body", type: "string[]", required: true, description: "Lista de números. Só o primeiro é verificado." },
        ],
        body: { numbers: ["5551999998888"] },
        responses: [
          { status: 200, description: "O número tem WhatsApp.", body: [{ exists: true }] },
          { status: 404, description: "O número não tem WhatsApp.", body: [{ exists: false }] },
          { status: 400, description: "numbers ausente ou vazio.", body: { error: "numbers deve ser uma lista com ao menos um número" } },
          { status: 500, description: "Sessão desconectada ou número inválido.", body: [{ exists: false }] },
        ],
      },
    ],
  },
  {
    id: "painel-rotas",
    title: "Conversas (painel)",
    description: "Rotas usadas pelo painel de atendimento em /painel: conversas, mensagens e eventos em tempo real.",
    endpoints: [
      {
        id: "events",
        method: "GET",
        path: "/events",
        title: "Eventos em tempo real",
        description:
          "Stream Server-Sent Events (text/event-stream) com as mensagens recebidas e enviadas, confirmações de leitura e mudanças de estado de todas as conexões.",
        auth: true,
        responses: [
          {
            status: 200,
            description: "Cada evento chega numa linha data: com um JSON. Tipos: message, ack, session (inclui state expired) e qr.",
            raw: `data: {"type":"message","sessionName":"desafio43","message":{...}}

data: {"type":"ack","sessionName":"desafio43","chatId":"5551999998888@c.us","messageId":"true_5551...","ack":3}

data: {"type":"session","sessionName":"desafio43","state":"disconnected"}

data: {"type":"qr","sessionName":"desafio43","qr":"data:image/png;base64,...","expiresAt":"2026-12-07T15:05:00.000Z"}`,
          },
        ],
        notes: ["O EventSource do navegador não envia headers. Leia o stream com fetch para mandar o x-api-key."],
      },
      {
        id: "chats-list",
        method: "GET",
        path: "/chats/:sessionName",
        title: "Listar conversas",
        description: "Conversas da conexão, das mais recentes para as mais antigas, com a última mensagem e o número de não lidas.",
        auth: true,
        params: [sessionParam(), { name: "limit", in: "query", type: "number", required: false, description: "Máximo de conversas (padrão 100, até 500)." }],
        responses: [
          {
            status: 200,
            description: "Conversas.",
            body: [
              {
                id: "5551999998888@c.us",
                name: "Maria Silva",
                isGroup: false,
                unreadCount: 2,
                timestamp: 1765025700,
                archived: false,
                pinned: false,
                lastMessage: chatMessageExample,
              },
            ],
          },
          {
            status: 409,
            description: "Conexão inexistente ou desconectada.",
            body: { error: "Sessão desafio43 não está conectada. Estado atual: disconnected" },
          },
        ],
      },
      {
        id: "chats-messages",
        method: "GET",
        path: "/chats/:sessionName/:chatId/messages",
        title: "Mensagens da conversa",
        description: "Últimas mensagens da conversa, da mais antiga para a mais recente.",
        auth: true,
        params: [
          sessionParam(),
          { name: "chatId", in: "path", type: "string", required: true, description: "Id da conversa (ex.: 5551999998888@c.us)." },
          { name: "limit", in: "query", type: "number", required: false, description: "Quantidade (padrão 50, até 500)." },
        ],
        responses: [
          { status: 200, description: "Mensagens. ack: 0 enviando, 1 enviada, 2 entregue, 3 lida, 4 ouvida.", body: [chatMessageExample] },
          {
            status: 200,
            description:
              "Em grupo, author é quem enviou e authorName/authorPhone trazem o nome salvo e o telefone. Numa resposta, quoted traz a mensagem citada (stanzaId, participant, body, type, participantName, participantPhone).",
            body: [
              {
                ...chatMessageExample,
                chatId: "120363000000000000@g.us",
                author: "123456789012345@lid",
                authorName: "João Pereira",
                authorPhone: "5551988887777",
                body: "Pode ser na sexta",
                quoted: {
                  stanzaId: "3EB0C767D26A1D3F4B2A",
                  participant: "5551999998888@c.us",
                  body: "Quando fica bom para vocês?",
                  type: "chat",
                  participantName: "Maria Silva",
                  participantPhone: "5551999998888",
                },
              },
            ],
          },
          { status: 409, description: "Conexão inexistente ou desconectada.", body: { error: "Sessão desafio43 não encontrada." } },
        ],
      },
      {
        id: "chats-send",
        method: "POST",
        path: "/chats/:sessionName/:chatId/messages",
        title: "Responder na conversa",
        description: "Envia texto direto para a conversa (contato ou grupo), sem validar o número. É o envio usado pelo painel.",
        auth: true,
        params: [
          sessionParam(),
          { name: "chatId", in: "path", type: "string", required: true, description: "Id da conversa." },
          { name: "text", in: "body", type: "string", required: true, description: "Texto da mensagem." },
          {
            name: "quotedMessageId",
            in: "body",
            type: "string",
            required: false,
            description: "Id da mensagem a responder (ela aparece citada, como no WhatsApp).",
          },
        ],
        body: { text: "Olá Maria, posso te ajudar com a negociação." },
        responses: [
          {
            status: 200,
            description: "Mensagem enviada.",
            body: { ...chatMessageExample, fromMe: true, body: "Olá Maria, posso te ajudar com a negociação.", ack: 0 },
          },
          { status: 400, description: "text vazio.", body: { error: "text é obrigatório" } },
        ],
      },
      {
        id: "chats-send-media",
        method: "POST",
        path: "/chats/:sessionName/:chatId/media",
        title: "Enviar arquivo na conversa",
        description: "Envia foto, vídeo, áudio, documento ou figurinha na conversa. É o envio de anexos do painel.",
        auth: true,
        params: [
          sessionParam(),
          { name: "chatId", in: "path", type: "string", required: true, description: "Id da conversa." },
          { name: "base64", in: "body", type: "string", required: true, description: "Conteúdo do arquivo em base64 (com ou sem o prefixo data:)." },
          { name: "mimetype", in: "body", type: "string", required: true, description: "Ex.: image/jpeg, video/mp4, audio/ogg, application/pdf." },
          { name: "filename", in: "body", type: "string", required: false, description: "Nome do arquivo (aparece em documentos)." },
          { name: "caption", in: "body", type: "string", required: false, description: "Legenda. Ignorada em figurinha e mensagem de voz." },
          {
            name: "quotedMessageId",
            in: "body",
            type: "string",
            required: false,
            description: "Id da mensagem a responder (ela aparece citada, como no WhatsApp).",
          },
          {
            name: "as",
            in: "body",
            type: "string",
            required: false,
            description: "auto (padrão: foto, vídeo ou áudio conforme o tipo), document, sticker (só imagem) ou voice (só áudio).",
          },
        ],
        body: { base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB...", mimetype: "image/png", filename: "comprovante.png", caption: "Segue o comprovante", as: "auto" },
        responses: [
          {
            status: 200,
            description: "Arquivo enviado.",
            body: { ...chatMessageExample, fromMe: true, type: "image", body: "Segue o comprovante", hasMedia: true, mimetype: "image/png", ack: 0 },
          },
          { status: 400, description: "Campos inválidos.", body: { error: "Figurinha precisa ser uma imagem" } },
        ],
        notes: [
          "Limite de 50 MB por requisição (o base64 é cerca de 33% maior que o arquivo). Figurinha de vídeo não é suportada.",
          "Em as: voice, áudio que não é OGG/Opus (ex.: webm gravado no navegador) é convertido pela API com ffmpeg e chega como mensagem de voz.",
        ],
      },
      {
        id: "chats-seen",
        method: "POST",
        path: "/chats/:sessionName/:chatId/seen",
        title: "Marcar como lida",
        description: "Marca a conversa como lida (o contato vê os tiques azuis).",
        auth: true,
        params: [sessionParam(), { name: "chatId", in: "path", type: "string", required: true, description: "Id da conversa." }],
        responses: [{ status: 200, description: "Conversa marcada como lida.", body: { success: true } }],
      },
      {
        id: "chats-avatar",
        method: "GET",
        path: "/chats/:sessionName/:chatId/avatar",
        title: "Foto de perfil",
        description: "URL da foto do contato ou grupo. null quando não existe ou é privada. Fica em cache por 1 hora.",
        auth: true,
        params: [sessionParam(), { name: "chatId", in: "path", type: "string", required: true, description: "Id da conversa." }],
        responses: [{ status: 200, description: "URL da foto.", body: { url: "https://pps.whatsapp.net/v/t61.24694-24/..." } }],
      },
      {
        id: "chats-media",
        method: "GET",
        path: "/chats/:sessionName/messages/:messageId/media",
        title: "Mídia da mensagem",
        description: "Conteúdo da mídia (imagem, áudio, vídeo, documento) baixado do WhatsApp na hora, com o Content-Type original.",
        auth: true,
        params: [sessionParam(), { name: "messageId", in: "path", type: "string", required: true, description: "Id da mensagem (campo id)." }],
        responses: [
          { status: 200, description: "O arquivo.", raw: "<conteúdo do arquivo>" },
          { status: 404, description: "Mensagem sem mídia ou mídia expirada.", body: { error: "Mídia não encontrada" } },
        ],
      },
    ],
  },
  {
    id: "arquivos",
    title: "Mídias recebidas",
    description: "Arquivos recebidos pelas sessões, salvos por número de telefone.",
    endpoints: [
      {
        id: "list-files",
        method: "GET",
        path: "/listAllFiles",
        title: "Listar mídias recebidas",
        description:
          "Todos os arquivos recebidos, do mais recente para o mais antigo. A URL usa PUBLIC_URL ou, sem ela, o endereço da requisição (X-Forwarded-Proto e X-Forwarded-Host atrás de proxy).",
        auth: true,
        responses: [
          {
            status: 200,
            description: "Arquivos e URLs.",
            body: [{ fileName: "1765025700000.jpeg", url: "https://seu-dominio.com/media/99998888/1765025700000.jpeg" }],
          },
          { status: 400, description: "A pasta de mídias não existe.", body: { error: "Diretório ... não existe" } },
        ],
      },
      {
        id: "media",
        method: "GET",
        path: "/media/:telefone/:arquivo",
        title: "Baixar mídia recebida",
        description: "Arquivo recebido. A pasta é o telefone (8 últimos dígitos) de quem enviou. É a URL listada em /listAllFiles.",
        auth: true,
        params: [
          { name: "telefone", in: "path", type: "string", required: true, description: "8 últimos dígitos do remetente." },
          { name: "arquivo", in: "path", type: "string", required: true, description: "Nome do arquivo." },
        ],
        responses: [
          { status: 200, description: "O arquivo.", raw: "<conteúdo do arquivo>" },
          { status: 404, description: "Arquivo não encontrado.", raw: "Not Found" },
        ],
      },
    ],
  },
]

export const allEndpoints = groups.flatMap((group) => group.endpoints)
