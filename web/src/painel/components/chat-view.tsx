import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react"
import { ArrowLeft, ArrowUp, Loader2, RefreshCw, SendHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Chat, ChatMessage } from "@/painel/api"
import { formatDay, formatPhone, hiddenTypes, isSameDay } from "@/painel/format"
import { ChatAvatar } from "@/painel/components/chat-avatar"
import { MessageBubble } from "@/painel/components/message-bubble"

interface Props {
  session: string
  sessionOpen: boolean
  chat: Chat
  messages: ChatMessage[] | null
  error: string | null
  loadingMore: boolean
  canLoadMore: boolean
  onLoadMore: () => void
  onRefresh: () => void
  onSend: (text: string) => Promise<void>
  onBack: () => void
}

function Composer({ disabled, onSend }: { disabled: boolean; onSend: (text: string) => Promise<void> }) {
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)

  const submit = async () => {
    const value = text.trim()
    if (!value || sending) return
    setSending(true)
    try {
      await onSend(value)
      setText("")
    } finally {
      setSending(false)
      ref.current?.focus()
    }
  }

  return (
    <form
      className="flex items-end gap-2 border-t bg-background p-3"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <Textarea
        ref={ref}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            submit()
          }
        }}
        placeholder={disabled ? "Conexão desconectada" : "Digite uma mensagem (Enter envia, Shift+Enter quebra linha)"}
        disabled={disabled}
        rows={1}
        className="max-h-40 min-h-10 resize-none"
        aria-label="Mensagem"
      />
      <Button type="submit" size="icon" className="size-10 shrink-0" disabled={disabled || sending || !text.trim()} aria-label="Enviar">
        {sending ? <Loader2 className="animate-spin" /> : <SendHorizontal />}
      </Button>
    </form>
  )
}

export function ChatView({ session, sessionOpen, chat, messages, error, loadingMore, canLoadMore, onLoadMore, onRefresh, onSend, onBack }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const nearBottom = useRef(true)
  const previousHeight = useRef<number | null>(null)
  const phone = formatPhone(chat.id)
  const visible = (messages ?? []).filter((message) => !hiddenTypes.has(message.type))

  // Ao abrir a conversa, vai para o fim
  useEffect(() => {
    nearBottom.current = true
  }, [chat.id])

  useLayoutEffect(() => {
    const element = scrollRef.current
    if (!element) return

    if (previousHeight.current !== null) {
      // Carregou mensagens antigas: mantém a posição de leitura
      element.scrollTop += element.scrollHeight - previousHeight.current
      previousHeight.current = null
      return
    }

    const last = messages?.[messages.length - 1]
    if (nearBottom.current || last?.fromMe) element.scrollTop = element.scrollHeight
  }, [messages])

  // Mídias que terminam de carregar aumentam a conversa: se estava no fim, continua no fim
  useEffect(() => {
    const content = contentRef.current
    const element = scrollRef.current
    if (!content || !element) return
    const observer = new ResizeObserver(() => {
      if (nearBottom.current && previousHeight.current === null) element.scrollTop = element.scrollHeight
    })
    observer.observe(content)
    return () => observer.disconnect()
  }, [messages === null])

  const loadMore = () => {
    previousHeight.current = scrollRef.current?.scrollHeight ?? null
    onLoadMore()
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b px-3">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onBack} aria-label="Voltar para as conversas">
          <ArrowLeft />
        </Button>
        <ChatAvatar session={session} chatId={chat.id} name={chat.name} isGroup={chat.isGroup} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{chat.name}</p>
          <p className="truncate text-xs text-muted-foreground">{chat.isGroup ? "Grupo" : (phone ?? "Contato")}</p>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" onClick={onRefresh} aria-label="Recarregar mensagens">
              <RefreshCw />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Recarregar mensagens</TooltipContent>
        </Tooltip>
      </header>

      <div
        ref={scrollRef}
        onScroll={(event) => {
          const element = event.currentTarget
          nearBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 120
        }}
        className="min-h-0 flex-1 overflow-y-auto bg-muted/40 px-3 py-4 sm:px-6"
      >
        {error && <p className="py-10 text-center text-sm text-muted-foreground">{error}</p>}

        {!error && messages === null && (
          <div className="flex justify-center py-10">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {!error && messages !== null && (
          <div ref={contentRef} className="mx-auto max-w-4xl space-y-1.5">
            {canLoadMore && (
              <div className="flex justify-center pb-2">
                <Button variant="outline" size="sm" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? <Loader2 className="animate-spin" /> : <ArrowUp />}
                  Carregar mensagens anteriores
                </Button>
              </div>
            )}

            {visible.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma mensagem nesta conversa.</p>}

            {visible.map((message, index) => {
              const previous = visible[index - 1]
              const newDay = !previous || !isSameDay(previous.timestamp, message.timestamp)
              const showAuthor = chat.isGroup && !message.fromMe && (newDay || previous.author !== message.author || previous.fromMe)
              return (
                <Fragment key={message.id}>
                  {newDay && (
                    <div className="flex justify-center py-2">
                      <span className="rounded-md bg-background px-2.5 py-1 text-[11px] text-muted-foreground shadow-xs">{formatDay(message.timestamp)}</span>
                    </div>
                  )}
                  <MessageBubble
                    session={session}
                    message={message}
                    showAuthor={showAuthor}
                    authorName={message.author ? (formatPhone(message.author) ?? message.author.split("@")[0]) : undefined}
                  />
                </Fragment>
              )
            })}
          </div>
        )}
      </div>

      <Composer disabled={!sessionOpen} onSend={onSend} />
    </div>
  )
}
