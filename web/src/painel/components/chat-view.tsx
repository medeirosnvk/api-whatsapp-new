import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { ArrowLeft, ArrowUp, FileText, Image as ImageIcon, Loader2, Mic, Paperclip, RefreshCw, SendHorizontal, Sticker, Upload, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Chat, ChatMessage, MediaMode } from "@/painel/api"
import { AttachmentDialog } from "@/painel/components/attachment-dialog"
import { contactLabel, formatDay, formatPhone, hiddenTypes, isSameDay, previewText, stanzaOf } from "@/painel/format"
import { ChatAvatar } from "@/painel/components/chat-avatar"
import { MessageBubble, QuotePreview } from "@/painel/components/message-bubble"
import { ExpressionPicker } from "@/painel/components/expression-picker"
import { RecordingBar, SendingVoice, useVoiceRecorder } from "@/painel/components/voice-recorder"
import { rememberStickers } from "@/painel/stickers"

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
  onSend: (text: string, quotedMessageId?: string) => Promise<void>
  onSendFiles: (files: File[], mode: MediaMode, caption: string, quotedMessageId?: string) => Promise<void>
  onBack: () => void
}

type Pending = { files: File[]; mode: MediaMode }

const attachOptions: { mode: MediaMode; label: string; accept: string; icon: typeof ImageIcon }[] = [
  { mode: "auto", label: "Foto ou vídeo", accept: "image/*,video/*", icon: ImageIcon },
  { mode: "document", label: "Documento", accept: "*/*", icon: FileText },
  { mode: "sticker", label: "Figurinha", accept: "image/*", icon: Sticker },
]

interface ComposerProps {
  session: string
  disabled: boolean
  replyTo: { message: ChatMessage; author: string } | null
  onCancelReply: () => void
  onSend: (text: string) => Promise<void>
  onAttach: (pending: Pending) => void
  onSticker: (file: File) => void
  onVoice: (file: File) => Promise<void>
}

function Composer({ session, disabled, replyTo, onCancelReply, onSend, onAttach, onSticker, onVoice }: ComposerProps) {
  const recorder = useVoiceRecorder(onVoice)
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const modeRef = useRef<MediaMode>("auto")

  // Escolheu responder: foca o campo
  useEffect(() => {
    if (replyTo) ref.current?.focus()
  }, [replyTo])

  const pick = (mode: MediaMode, accept: string) => {
    modeRef.current = mode
    if (!fileRef.current) return
    fileRef.current.accept = accept
    fileRef.current.multiple = mode !== "voice"
    fileRef.current.value = ""
    fileRef.current.click()
  }

  // Posição do cursor enquanto o seletor de emojis está aberto (o foco fica no seletor)
  const caretRef = useRef<number | null>(null)

  /** Insere o emoji onde estava o cursor. O seletor continua aberto para escolher vários, como no WhatsApp. */
  const insertEmoji = (emoji: string) => {
    const field = ref.current
    const start = caretRef.current ?? field?.selectionStart ?? text.length
    const end = caretRef.current ?? field?.selectionEnd ?? text.length
    caretRef.current = start + emoji.length
    setText((current) => current.slice(0, start) + emoji + current.slice(end))
  }

  /** Fechou o seletor: volta o foco para o campo, com o cursor depois do último emoji. */
  const restoreFocus = () => {
    const field = ref.current
    const caret = caretRef.current
    caretRef.current = null
    if (!field) return
    field.focus()
    if (caret !== null) field.setSelectionRange(caret, caret)
  }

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
    <div className="border-t bg-background">
      {replyTo && (
        <div className="flex items-center gap-2 px-3 pt-3">
          <QuotePreview className="flex-1" author={`Respondendo a ${replyTo.author}`} fromMe={replyTo.message.fromMe} text={previewText(replyTo.message)} />
          <Button type="button" variant="ghost" size="icon" className="shrink-0" onClick={onCancelReply} aria-label="Cancelar resposta">
            <X />
          </Button>
        </div>
      )}
      <form
        className="flex items-end gap-2 p-3"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <input
          ref={fileRef}
          type="file"
          hidden
          onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            if (files.length) onAttach({ files, mode: modeRef.current })
          }}
        />
        {recorder.recording ? (
          <RecordingBar recorder={recorder} />
        ) : recorder.sending ? (
          <SendingVoice />
        ) : (
          <>
            {/* Espaçamento: 4 px entre ícones do mesmo grupo, 8 px entre grupos (ícones, campo, ações) */}
            <div className="flex h-10 shrink-0 items-center gap-1">
              <ExpressionPicker
                session={session}
                disabled={disabled}
                onEmoji={insertEmoji}
                onClose={restoreFocus}
                onSticker={onSticker}
                onCreateSticker={() => pick("sticker", "image/*")}
              />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 shrink-0 [&_svg:not([class*='size-'])]:size-5"
                    disabled={disabled}
                    aria-label="Anexar"
                  >
                    <Paperclip />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" side="top" className="w-48">
                  {attachOptions.map(({ mode, label, accept, icon: Icon }) => (
                    <DropdownMenuItem key={mode} onSelect={() => pick(mode, accept)}>
                      <Icon /> {label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <Textarea
              ref={ref}
              onPaste={(event) => {
                // Colar imagem (print) abre a prévia de envio
                const files = Array.from(event.clipboardData.files)
                if (files.length && !disabled) {
                  event.preventDefault()
                  onAttach({ files, mode: "auto" })
                }
              }}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && replyTo) {
                  event.preventDefault()
                  onCancelReply()
                  return
                }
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
            <div className="flex shrink-0 items-center gap-1">
              <Button type="submit" size="icon" className="size-10 shrink-0" disabled={disabled || sending || !text.trim()} aria-label="Enviar">
                {sending ? <Loader2 className="animate-spin" /> : <SendHorizontal />}
              </Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant={text.trim() ? "secondary" : "default"}
                    size="icon"
                    className="size-10 shrink-0"
                    disabled={disabled}
                    onClick={recorder.start}
                    aria-label="Gravar mensagem de voz"
                  >
                    <Mic />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Gravar mensagem de voz</TooltipContent>
              </Tooltip>
            </div>
          </>
        )}
      </form>
    </div>
  )
}

export function ChatView({ session, sessionOpen, chat, messages, error, loadingMore, canLoadMore, onLoadMore, onRefresh, onSend, onSendFiles, onBack }: Props) {
  const [pending, setPending] = useState<Pending | null>(null)
  const [dragging, setDragging] = useState(false)
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [highlight, setHighlight] = useState<string | null>(null)
  const dragDepth = useRef(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const nearBottom = useRef(true)
  const previousHeight = useRef<number | null>(null)
  const phone = formatPhone(chat.id)
  const visible = (messages ?? []).filter((message) => !hiddenTypes.has(message.type))

  // Figurinhas que aparecem nas conversas viram as recentes do seletor
  useEffect(() => {
    if (messages) rememberStickers(session, messages)
  }, [session, messages])

  // Ao abrir a conversa, vai para o fim e descarta a resposta pendente
  useEffect(() => {
    nearBottom.current = true
    setReplyTo(null)
  }, [chat.id])

  /** Nome de quem escreveu a mensagem, como aparece na citação. */
  const authorOf = (message: ChatMessage) =>
    message.fromMe ? "Você" : chat.isGroup ? contactLabel(message.author, message.authorName, message.authorPhone) : chat.name

  /** Autor da mensagem citada: pela original, se carregada; senão pelo participante da citação. */
  const quotedAuthor = (message: ChatMessage) => {
    const quoted = message.quoted
    if (!quoted) return undefined
    const original = quoted.stanzaId ? visible.find((item) => stanzaOf(item.id) === quoted.stanzaId) : undefined
    if (original) return { name: authorOf(original), fromMe: original.fromMe }
    if (!chat.isGroup) {
      const fromContact = !quoted.participant || quoted.participant === chat.id
      return fromContact ? { name: chat.name, fromMe: false } : { name: "Você", fromMe: true }
    }
    return { name: contactLabel(quoted.participant, quoted.participantName, quoted.participantPhone), fromMe: false }
  }

  const goToQuoted = (stanzaId: string) => {
    const element = scrollRef.current?.querySelector<HTMLElement>(`[data-stanza="${CSS.escape(stanzaId)}"]`)
    if (!element) {
      toast.info('A mensagem original não está carregada. Use "Carregar mensagens anteriores".')
      return
    }
    element.scrollIntoView({ behavior: "smooth", block: "center" })
    setHighlight(stanzaId)
    window.setTimeout(() => setHighlight((current) => (current === stanzaId ? null : current)), 1600)
  }

  const send = async (text: string) => {
    await onSend(text, replyTo?.id)
    setReplyTo(null)
  }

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
    // A barra de resposta reduz a área da conversa
    observer.observe(element)
    return () => observer.disconnect()
  }, [messages === null])

  const loadMore = () => {
    previousHeight.current = scrollRef.current?.scrollHeight ?? null
    onLoadMore()
  }

  const dropHandlers = sessionOpen
    ? {
        onDragEnter: (event: React.DragEvent) => {
          if (!event.dataTransfer.types.includes("Files")) return
          dragDepth.current += 1
          setDragging(true)
        },
        onDragLeave: () => {
          dragDepth.current = Math.max(0, dragDepth.current - 1)
          if (!dragDepth.current) setDragging(false)
        },
        onDragOver: (event: React.DragEvent) => event.preventDefault(),
        onDrop: (event: React.DragEvent) => {
          event.preventDefault()
          dragDepth.current = 0
          setDragging(false)
          const files = Array.from(event.dataTransfer.files)
          if (files.length) setPending({ files, mode: "auto" })
        },
      }
    : {}

  return (
    <div className="relative flex h-full min-h-0 flex-col" {...dropHandlers}>
      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-primary bg-background/85 text-sm font-medium">
          <Upload className="size-8" />
          Solte para enviar para {chat.name}
        </div>
      )}

      {pending && (
        <AttachmentDialog
          key={pending.files.map((file) => file.name).join("|")}
          files={pending.files}
          initialMode={pending.mode}
          onCancel={() => setPending(null)}
          onSend={async (files, mode, caption) => {
            await onSendFiles(files, mode, caption, replyTo?.id)
            setPending(null)
            setReplyTo(null)
          }}
        />
      )}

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
                    authorName={message.author ? contactLabel(message.author, message.authorName, message.authorPhone) : undefined}
                    quotedAuthor={quotedAuthor(message)}
                    canReply={sessionOpen}
                    highlighted={highlight === stanzaOf(message.id)}
                    onReply={setReplyTo}
                    onQuoteClick={goToQuoted}
                  />
                </Fragment>
              )
            })}
          </div>
        )}
      </div>

      <Composer
        session={session}
        onVoice={(file) =>
          onSendFiles([file], "voice", "", replyTo?.id)
            .then(() => setReplyTo(null))
            .catch(() => undefined)
        }
        onSticker={(file) => {
          onSendFiles([file], "sticker", "", replyTo?.id)
            .then(() => setReplyTo(null))
            .catch(() => undefined)
        }}
        disabled={!sessionOpen}
        replyTo={replyTo ? { message: replyTo, author: authorOf(replyTo) } : null}
        onCancelReply={() => setReplyTo(null)}
        onSend={send}
        onAttach={setPending}
      />
    </div>
  )
}
