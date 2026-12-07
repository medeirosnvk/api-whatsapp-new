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

const sendResponses: ResponseExample[] = [
  { status: 200, description: "Mensagem aceita para envio.", body: { status: "PENDING" } },
  { status: 400, description: "Campos obrigatórios ausentes (resposta em texto simples, citando os campos).", raw: "instanceName, number, and mediaMessage.base64 are required" },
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
          "Cria a sessão e inicia o WhatsApp Web. Na primeira vez gera um QR Code, disponível em /instance/connect/:sessionName. Se o QR não for lido em 30 minutos, a sessão é descartada.",
        auth: true,
        params: [{ name: "instanceName", in: "body", type: "string", required: true, description: "Nome da nova sessão." }],
        body: { instanceName: "desafio43" },
        responses: [
          { status: 200, description: "Sessão criada.", body: { message: "Sessão desafio43 criada com sucesso." } },
          { status: 500, description: "Erro ao criar a sessão.", body: { error: "mensagem do erro" } },
        ],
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
          { status: 200, description: "Estado da sessão: connecting, open, disconnected, auth_failure ou banned.", body: { instanceName: "desafio43", state: "open" } },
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
                  info: { pushname: "Cobrance", wid: { server: "c.us", user: "5551999998888", _serialized: "5551999998888@c.us" } },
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
        description: "Apaga todas as sessões que não estão com estado open, inclusive as que aguardam leitura de QR Code, e pastas de autenticação sem registro.",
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
        description: "QR Code atual da sessão como data URL, pronto para um <img src>.",
        auth: true,
        params: [sessionParam()],
        responses: [
          { status: 200, description: "QR Code disponível.", body: { instance: "desafio43", base64: "data:image/png;base64,iVBORw0KGgo..." } },
          { status: 404, description: "Sem QR Code para a sessão.", body: { error: "QR code not found" } },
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
      {
        id: "new-voice",
        method: "POST",
        path: "/acordo/newVoice/sendMessage",
        title: "Enviar acordo (New Voice)",
        description:
          "Registra o acordo na API Cobrance e envia ao cliente o texto com boleto e PIX, seguido da imagem do QR Code. Usa a primeira sessão conectada.",
        auth: true,
        params: [
          { name: "iddevedor", in: "query", type: "number", required: true, description: "Id do devedor." },
          { name: "plano", in: "query", type: "number", required: true, description: "Plano (número de parcelas)." },
          { name: "telefone", in: "query", type: "string", required: true, description: "Telefone 55 + DDD + número (8 ou 9 dígitos)." },
          { name: "x-cobrance-token", in: "header", type: "string", required: true, description: "Token da API Cobrance." },
        ],
        responses: [
          { status: 200, description: "Acordo registrado e mensagens enviadas.", body: { status: "PENDING" } },
          { status: 400, description: "Parâmetros ausentes.", raw: "iddevedor, plano, telefone e o token (header x-cobrance-token) são obrigatórios" },
          { status: 500, description: "Sem sessão conectada, telefone inválido ou erro na API Cobrance.", body: { error: "Nenhuma sessão 'open' disponível para envio de mensagem." } },
        ],
        notes: ["O token ainda é aceito como ?token= na URL, com aviso no log. Migre para o header: a URL fica gravada em logs de acesso."],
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
        description: "Todos os arquivos recebidos, do mais recente para o mais antigo.",
        auth: true,
        responses: [
          { status: 200, description: "Arquivos e URLs.", body: [{ fileName: "1765025700000.jpeg", url: "https://whatsapp.cobrance.online:3000/media/99998888/1765025700000.jpeg" }] },
          { status: 400, description: "A pasta de mídias não existe.", body: { error: "Diretório ... não existe" } },
        ],
      },
      {
        id: "media",
        method: "GET",
        path: "/media/:telefone/:arquivo",
        title: "Baixar mídia recebida",
        description: "Arquivo recebido. A pasta é o telefone (8 últimos dígitos) de quem enviou. É a URL enviada no webhook em mediaUrl.",
        auth: false,
        params: [
          { name: "telefone", in: "path", type: "string", required: true, description: "8 últimos dígitos do remetente." },
          { name: "arquivo", in: "path", type: "string", required: true, description: "Nome do arquivo." },
        ],
        responses: [
          { status: 200, description: "O arquivo.", raw: "<conteúdo do arquivo>" },
          { status: 404, description: "Arquivo não encontrado.", raw: "Not Found" },
        ],
        notes: ["Rota pública (sem API key), para quem recebe o webhook conseguir baixar o arquivo."],
      },
    ],
  },
]

export const allEndpoints = groups.flatMap((group) => group.endpoints)

/** Corpo enviado por POST para WEBHOOK_URL a cada mensagem recebida. */
export const webhookExample = {
  sessionName: "desafio43",
  message: {
    from: "5551999998888@c.us",
    to: "5551000000000@c.us",
    body: "1765025700000.jpeg",
    type: "image",
    timestamp: 1765025700,
    hasMedia: true,
    mediaName: "1765025700000.jpeg",
    mediaUrl: "https://whatsapp.cobrance.online:3000/media/99998888/1765025700000.jpeg",
    mediaBase64: "/9j/4AAQSkZJRgABAQ...",
  },
}
