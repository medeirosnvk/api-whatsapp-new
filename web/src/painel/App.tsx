import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { BookOpen, LogOut, MessagesSquare, Moon, Sun } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/sonner"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { useSettings } from "@/hooks/use-settings"
import { useTheme } from "@/hooks/use-theme"
import { ApiError, createApi, type Api, type Chat, type ChatMessage, type MediaMode, type ServerEvent, type Session } from "@/painel/api"
import { ApiContext } from "@/painel/context"
import { useEvents } from "@/lib/use-events"
import { ChatList } from "@/painel/components/chat-list"
import { ChatView } from "@/painel/components/chat-view"
import { Login } from "@/painel/components/login"
import { SessionPicker, StateDot, stateLabels } from "@/painel/components/session-picker"
import { ConnectionActions, NewConnectionDialog } from "@/painel/components/connection-actions"

const PAGE = 50

function Inbox({ api, onLogout, dark, toggleTheme }: { api: Api; onLogout: () => void; dark: boolean; toggleTheme: () => void }) {
  const [sessions, setSessions] = useState<Session[]>([])
  const [session, setSession] = useState<string | null>(() => localStorage.getItem("painel.session"))
  const [chats, setChats] = useState<Chat[] | null>(null)
  const [chatsError, setChatsError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[] | null>(null)
  const [messagesError, setMessagesError] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const [loadingMore, setLoadingMore] = useState(false)
  // Diálogo de conexão: nova (sem nome) ou QR Code de uma conexão que aguarda leitura
  const [connectDialog, setConnectDialog] = useState<{ existing?: string } | null>(null)

  const selectedRef = useRef(selectedId)
  selectedRef.current = selectedId
  const sessionRef = useRef(session)
  sessionRef.current = session

  const handleAuthError = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        toast.error("API key inválida ou alterada. Entre novamente.")
        onLogout()
        return true
      }
      return false
    },
    [onLogout]
  )

  // Conexões: carrega e atualiza a cada 15 s (estado também chega pelos eventos)
  const loadSessions = useCallback(async () => {
    try {
      // Conexões carregadas + as registradas que não estão carregadas (para poder reconectar ou excluir)
      const [loaded, saved] = await Promise.all([api.sessions(), api.savedSessions().catch(() => [])])
      const extra: Session[] = saved
        .filter((item) => !loaded.some((session) => session.sessionName === item.sessionName))
        .map((item) => ({ sessionName: item.sessionName, connectionState: item.connectionState || "disconnected", info: item.wid ? { wid: { user: item.wid.user ?? "" } } : null }))
      const list = [...loaded, ...extra].sort((a, b) => a.sessionName.localeCompare(b.sessionName))
      setSessions(list)
      setSession((current) => (current && list.some((item) => item.sessionName === current) ? current : (list.find((item) => item.connectionState === "open") ?? list[0])?.sessionName ?? null))
    } catch (error) {
      if (!handleAuthError(error)) toast.error((error as Error).message)
    }
  }, [api, handleAuthError])

  useEffect(() => {
    loadSessions()
    const timer = setInterval(loadSessions, 15000)
    return () => clearInterval(timer)
  }, [loadSessions])

  useEffect(() => {
    if (session) localStorage.setItem("painel.session", session)
  }, [session])

  const current = sessions.find((item) => item.sessionName === session)
  const sessionState = current?.connectionState
  const sessionOpen = sessionState === "open"

  // Conversas da conexão escolhida
  const loadChats = useCallback(async () => {
    if (!session) return
    try {
      setChats(await api.chats(session))
      setChatsError(null)
    } catch (error) {
      if (handleAuthError(error)) return
      setChats([])
      setChatsError((error as Error).message)
    }
  }, [api, session, handleAuthError])

  useEffect(() => {
    setChats(null)
    setChatsError(null)
    setSelectedId(null)
    if (!session || !sessionState) return // ainda carregando as conexões
    if (sessionState === "open") loadChats()
    else setChatsError(sessionState === "connecting" ? "connecting" : "disconnected")
  }, [session, sessionState, loadChats])

  // Mensagens da conversa aberta
  const loadMessages = useCallback(
    async (chatId: string, count: number) => {
      if (!session) return
      try {
        const list = await api.messages(session, chatId, count)
        if (selectedRef.current !== chatId) return
        setMessages(list)
        setMessagesError(null)
      } catch (error) {
        if (handleAuthError(error)) return
        if (selectedRef.current === chatId) setMessagesError((error as Error).message)
      }
    },
    [api, session, handleAuthError]
  )

  const markSeen = useCallback(
    (chatId: string) => {
      if (!session) return
      setChats((list) => list?.map((chat) => (chat.id === chatId ? { ...chat, unreadCount: 0 } : chat)) ?? list)
      api.seen(session, chatId).catch(() => undefined)
    },
    [api, session]
  )

  const selectChat = (chat: Chat) => {
    if (chat.id === selectedId) return
    setSelectedId(chat.id)
    selectedRef.current = chat.id
    setMessages(null)
    setMessagesError(null)
    setLimit(PAGE)
    loadMessages(chat.id, PAGE)
    if (chat.unreadCount > 0) markSeen(chat.id)
  }

  const loadMore = async () => {
    if (!selectedId) return
    setLoadingMore(true)
    const next = limit + PAGE
    setLimit(next)
    await loadMessages(selectedId, next)
    setLoadingMore(false)
  }

  const send = async (text: string, quotedMessageId?: string) => {
    if (!session || !selectedId) return
    try {
      const message = await api.send(session, selectedId, text, quotedMessageId)
      upsertMessage(message)
    } catch (error) {
      if (!handleAuthError(error)) toast.error(`Mensagem não enviada: ${(error as Error).message}`)
      throw error
    }
  }

  const readAsBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "")
      reader.onerror = () => reject(new Error(`Não foi possível ler ${file.name}`))
      reader.readAsDataURL(file)
    })

  /** Envia os arquivos em ordem. A legenda e a citação vão no primeiro. Para no primeiro erro. */
  const sendFiles = async (files: File[], mode: MediaMode, caption: string, quotedMessageId?: string) => {
    if (!session || !selectedId) return
    const chatId = selectedId
    for (const [position, file] of files.entries()) {
      try {
        const message = await api.sendMedia(session, chatId, {
          base64: await readAsBase64(file),
          mimetype: file.type || "application/octet-stream",
          filename: file.name,
          caption: position === 0 ? caption : undefined,
          as: mode,
          quotedMessageId: position === 0 ? quotedMessageId : undefined,
        })
        upsertMessage(message)
      } catch (error) {
        if (!handleAuthError(error)) toast.error(`${file.name} não foi enviado: ${(error as Error).message}`)
        throw error
      }
    }
  }

  const upsertMessage = (message: ChatMessage) => {
    if (message.chatId === selectedRef.current) {
      setMessages((list) => {
        if (!list) return list
        const index = list.findIndex((item) => item.id === message.id)
        if (index >= 0) return list.map((item, i) => (i === index ? { ...item, ...message } : item))
        return [...list, message]
      })
    }
  }

  // Eventos em tempo real
  const refetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const onEvent = (event: ServerEvent) => {
    if (event.type === "session") {
      if (event.state === "removed" || event.state === "expired") {
        removeFromList(event.sessionName)
        return
      }
      setSessions((list) => list.map((item) => (item.sessionName === event.sessionName ? { ...item, connectionState: event.state } : item)))
      if (event.state === "open") loadSessions()
      return
    }

    if (event.type === "qr" || event.sessionName !== sessionRef.current) return

    if (event.type === "ack") {
      setMessages((list) => list?.map((item) => (item.id === event.messageId ? { ...item, ack: Math.max(item.ack, event.ack) } : item)) ?? list)
      setChats(
        (list) =>
          list?.map((chat) =>
            chat.lastMessage?.id === event.messageId ? { ...chat, lastMessage: { ...chat.lastMessage, ack: Math.max(chat.lastMessage.ack, event.ack) } } : chat
          ) ?? list
      )
      return
    }

    const message = event.message
    const isOpen = message.chatId === selectedRef.current
    upsertMessage(message)

    setChats((list) => {
      if (!list) return list
      const chat = list.find((item) => item.id === message.chatId)
      if (!chat) {
        // Conversa nova: busca a lista de novo (com nome e dados completos)
        if (refetchTimer.current) clearTimeout(refetchTimer.current)
        refetchTimer.current = setTimeout(loadChats, 800)
        return list
      }
      const unread = !message.fromMe && !isOpen ? chat.unreadCount + 1 : isOpen ? 0 : chat.unreadCount
      const updated = { ...chat, lastMessage: message, timestamp: message.timestamp, unreadCount: unread }
      return [updated, ...list.filter((item) => item.id !== chat.id)]
    })

    if (isOpen && !message.fromMe && session) {
      api.seen(session, message.chatId).catch(() => undefined)
    } else if (!message.fromMe && document.hidden) {
      document.title = "Nova mensagem - Painel"
    }
  }

  const live = useEvents(api.baseUrl, api.apiKey, onEvent)

  /** Tira a conexão da lista e escolhe outra, se era a atual. */
  function removeFromList(name: string) {
    setSessions((list) => {
      const next = list.filter((item) => item.sessionName !== name)
      setSession((current) => (current === name ? (next.find((item) => item.connectionState === "open") ?? next[0])?.sessionName ?? null : current))
      return next
    })
  }

  const onConnected = (name: string) => {
    toast.success(`Conexão ${name} conectada.`)
    loadSessions().then(() => setSession(name))
  }

  useEffect(() => {
    const reset = () => !document.hidden && (document.title = "Painel de atendimento - WhatsApp")
    document.addEventListener("visibilitychange", reset)
    return () => document.removeEventListener("visibilitychange", reset)
  }, [])

  const selectedChat = useMemo(() => chats?.find((chat) => chat.id === selectedId) ?? null, [chats, selectedId])

  return (
    <div className="flex h-svh flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b px-4">
        <div className="flex items-center gap-2 font-heading font-semibold tracking-tight">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <MessagesSquare className="size-4" />
          </span>
          <span className="hidden sm:inline">Atendimento</span>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <span className={cn("flex items-center gap-1.5 text-xs", live ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
              <span className={cn("size-1.5 rounded-full", live ? "bg-emerald-500" : "animate-pulse bg-muted-foreground")} />
              {live ? "Ao vivo" : "Reconectando"}
            </span>
          </TooltipTrigger>
          <TooltipContent>{live ? "Recebendo mensagens em tempo real" : "Sem conexão com os eventos da API. Tentando de novo..."}</TooltipContent>
        </Tooltip>

        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="sm" asChild>
            <a href="/docs/" target="_blank" rel="noreferrer">
              <BookOpen /> <span className="hidden sm:inline">Documentação</span>
            </a>
          </Button>
          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Alternar tema">
            {dark ? <Sun /> : <Moon />}
          </Button>
          <Button variant="ghost" size="icon" onClick={onLogout} aria-label="Sair">
            <LogOut />
          </Button>
        </div>
      </header>

      <NewConnectionDialog
        key={connectDialog?.existing ?? "nova"}
        api={api}
        open={connectDialog !== null}
        existingSession={connectDialog?.existing}
        onOpenChange={(open) => {
          if (open) return
          setConnectDialog(null)
          loadSessions()
        }}
        onConnected={onConnected}
      />

      <div className="flex min-h-0 flex-1">
        <aside className={cn("flex w-full min-w-0 flex-col border-r md:w-80 lg:w-96", selectedChat && "hidden md:flex")}>
          <div className="space-y-2 border-b p-3">
            <div className="flex items-center gap-1.5">
              <div className="min-w-0 flex-1">
                <SessionPicker sessions={sessions} value={session} onChange={setSession} />
              </div>
              <ConnectionActions api={api} session={current} onNew={() => setConnectDialog({})} onRemoved={removeFromList} />
            </div>
            {current && (
              <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
                <StateDot state={current.connectionState} />
                {stateLabels[current.connectionState] ?? current.connectionState}
                {current.info?.pushname && <span className="truncate">· {current.info.pushname}</span>}
              </p>
            )}
          </div>
          {session && chatsError === "connecting" ? (
            <div className="flex flex-col items-center gap-3 p-8 text-center text-sm text-muted-foreground">
              <p>Esta conexão está aguardando a leitura do QR Code.</p>
              <Button onClick={() => setConnectDialog({ existing: session })}>Ver QR Code</Button>
            </div>
          ) : session && chatsError === "disconnected" ? (
            <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
              <p>Conexão {stateLabels[sessionState ?? ""]?.toLowerCase() ?? sessionState}.</p>
              <p>Use o menu ⋮ para reconectar ou excluir.</p>
            </div>
          ) : session ? (
            <ChatList
              session={session}
              chats={chats}
              error={chatsError}
              selectedId={selectedId}
              onSelect={selectChat}
              onRetry={() => {
                setChats(null)
                setChatsError(null)
                loadChats()
              }}
            />
          ) : (
            <div className="flex flex-col items-center gap-3 p-8 text-center text-sm text-muted-foreground">
              <p>Nenhuma conexão ainda. Conecte um número de WhatsApp para começar a atender.</p>
              <Button onClick={() => setConnectDialog({})}>Criar conexão</Button>
            </div>
          )}
        </aside>

        <main className={cn("min-w-0 flex-1", !selectedChat && "hidden md:block")}>
          {selectedChat && session ? (
            <ChatView
              session={session}
              sessionOpen={sessionOpen}
              chat={selectedChat}
              messages={messages}
              error={messagesError}
              loadingMore={loadingMore}
              canLoadMore={(messages?.length ?? 0) >= limit}
              onLoadMore={loadMore}
              onRefresh={() => loadMessages(selectedChat.id, limit)}
              onSend={send}
              onSendFiles={sendFiles}
              onBack={() => setSelectedId(null)}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 bg-muted/40 p-6 text-center text-muted-foreground">
              <MessagesSquare className="size-12 opacity-30" />
              <p className="text-sm">Escolha uma conversa para ver as mensagens e responder.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

export default function App() {
  const settings = useSettings()
  const theme = useTheme()
  const api = useMemo(() => createApi(settings.baseUrl, settings.apiKey), [settings.baseUrl, settings.apiKey])
  const { setApiKey } = settings
  const logout = useCallback(() => setApiKey(""), [setApiKey])

  return (
    <TooltipProvider>
      {settings.apiKey ? (
        <ApiContext.Provider value={api}>
          <Inbox key={`${settings.baseUrl}|${settings.apiKey}`} api={api} onLogout={logout} dark={theme.dark} toggleTheme={theme.toggle} />
        </ApiContext.Provider>
      ) : (
        <Login baseUrl={settings.rawBaseUrl} onBaseUrlChange={settings.setBaseUrl} onLogin={settings.setApiKey} />
      )}
      <Toaster theme={theme.dark ? "dark" : "light"} position="top-center" richColors />
    </TooltipProvider>
  )
}
