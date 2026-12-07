export interface Session {
  sessionName: string
  connectionState: string
  info: { pushname?: string; wid?: { user: string } } | null
}

export interface ChatMessage {
  id: string
  chatId: string
  fromMe: boolean
  author: string | null
  body: string
  type: string
  timestamp: number
  hasMedia: boolean
  mimetype: string | null
  filename: string | null
  ack: number
  /** Nome do autor em grupos: salvo na agenda, ou "~ nome do perfil". */
  authorName?: string | null
  /** Telefone do autor (só dígitos), quando o WhatsApp informa. */
  authorPhone?: string | null
  /** Mensagem citada, quando esta é uma resposta. */
  quoted?: QuotedMessage | null
}

export interface QuotedMessage {
  /** Parte final do id da mensagem original (o id completo não vem na citação). */
  stanzaId: string | null
  participant: string | null
  participantName?: string | null
  participantPhone?: string | null
  body: string
  type: string
}

export interface Chat {
  id: string
  name: string
  isGroup: boolean
  unreadCount: number
  timestamp: number
  archived: boolean
  pinned: boolean
  lastMessage: ChatMessage | null
}

export type ServerEvent =
  | { type: "message"; sessionName: string; message: ChatMessage }
  | { type: "ack"; sessionName: string; chatId: string; messageId: string; ack: number }
  | { type: "session"; sessionName: string; state: string }
  | { type: "qr"; sessionName: string; qr: string; expiresAt: string }

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export type MediaMode = "auto" | "document" | "sticker" | "voice"

export interface MediaPayload {
  base64: string
  mimetype: string
  filename?: string
  caption?: string
  as: MediaMode
  /** Id da mensagem respondida (citação). */
  quotedMessageId?: string
}

export type Api = ReturnType<typeof createApi>

export function createApi(baseUrl: string, apiKey: string) {
  const credentials = { baseUrl, apiKey }
  const url = (path: string) => `${baseUrl}${path}`
  const headers = (extra: Record<string, string> = {}) => ({ "x-api-key": apiKey, ...extra })
  const enc = encodeURIComponent

  /** Sem resposta nesse prazo, a requisição é cancelada (o WhatsApp Web pode travar com muita carga). */
  const TIMEOUT_MS = 45000

  async function request(path: string, init: RequestInit = {}) {
    let response: Response
    try {
      response = await fetch(url(path), { ...init, headers: headers(init.headers as Record<string, string>), signal: init.signal ?? AbortSignal.timeout(TIMEOUT_MS) })
    } catch (error) {
      if ((error as Error).name === "TimeoutError") {
        throw new ApiError(0, "O WhatsApp demorou demais para responder. Tente de novo em instantes.")
      }
      throw new ApiError(0, "Não foi possível falar com a API. Confira a URL e se ela está no ar.")
    }

    if (!response.ok) {
      const text = await response.text()
      let message = text || response.statusText
      try {
        message = JSON.parse(text).error ?? message
      } catch {
        // resposta em texto simples
      }
      // Página de erro em HTML (proxy, limite de tamanho): mostra uma frase, não o HTML
      if (/^\s*</.test(message)) {
        message = response.status === 413 ? "Arquivo grande demais para enviar." : `Erro ${response.status} na API.`
      }
      throw new ApiError(response.status, response.status === 401 ? "API key inválida." : message)
    }

    return response
  }

  const json = async <T,>(path: string, init?: RequestInit) => (await request(path, init)).json() as Promise<T>
  const post = <T,>(path: string, body?: unknown) =>
    json<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) })

  return {
    ...credentials,
    url,
    headers,
    sessions: async () => (await json<{ sessions: Session[] }>("/instance/getAllSessions")).sessions,
    /** Sessões registradas no clientData.json (inclui as que não estão carregadas). */
    savedSessions: async () => {
      try {
        const list = await json<{ instance: { sessionName: string; connectionState: string; wid?: { user?: string } } }[]>("/instance/fetchAllInstances")
        return list.map(({ instance }) => instance)
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return []
        throw error
      }
    },
    deleteSession: (session: string) => json<{ success: boolean }>(`/instance/${enc(session)}`, { method: "DELETE" }),
    restoreSession: (session: string) => post<{ success: boolean }>(`/instance/restore/${enc(session)}`),
    chats: (session: string) => json<Chat[]>(`/chats/${enc(session)}?limit=300`),
    messages: (session: string, chatId: string, limit: number) =>
      json<ChatMessage[]>(`/chats/${enc(session)}/${enc(chatId)}/messages?limit=${limit}`),
    send: (session: string, chatId: string, text: string, quotedMessageId?: string) =>
      post<ChatMessage>(`/chats/${enc(session)}/${enc(chatId)}/messages`, { text, quotedMessageId }),
    sendMedia: (session: string, chatId: string, payload: MediaPayload) =>
      post<ChatMessage>(`/chats/${enc(session)}/${enc(chatId)}/media`, payload),
    seen: (session: string, chatId: string) => post<{ success: boolean }>(`/chats/${enc(session)}/${enc(chatId)}/seen`),
    avatar: async (session: string, chatId: string) => (await json<{ url: string | null }>(`/chats/${enc(session)}/${enc(chatId)}/avatar`)).url,
    media: async (session: string, messageId: string) => (await request(`/chats/${enc(session)}/messages/${enc(messageId)}/media`)).blob(),
  }
}
