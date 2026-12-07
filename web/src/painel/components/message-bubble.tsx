import { Ban, Check, CheckCheck, Clock, MapPin, Phone, Reply, TriangleAlert, UserRound } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ChatMessage } from "@/painel/api"
import { captionOf, formatTime, previewText, stanzaOf } from "@/painel/format"
import { MessageMedia } from "@/painel/components/message-media"

export function AckIcon({ ack, className }: { ack: number; className?: string }) {
  const base = cn("size-3.5 shrink-0", className)
  if (ack < 0) return <TriangleAlert className={cn(base, "text-destructive")} aria-label="Falhou" />
  if (ack === 0) return <Clock className={base} aria-label="Enviando" />
  if (ack === 1) return <Check className={base} aria-label="Enviada" />
  if (ack === 2) return <CheckCheck className={base} aria-label="Entregue" />
  return <CheckCheck className={cn(base, "text-sky-500")} aria-label="Lida" />
}

function Special({ message }: { message: ChatMessage }) {
  const Icon = message.type === "location" ? MapPin : message.type === "call_log" ? Phone : message.type === "revoked" ? Ban : UserRound
  const text =
    message.type === "location"
      ? "Localização"
      : message.type === "call_log"
        ? "Chamada de voz ou vídeo"
        : message.type === "revoked"
          ? "Mensagem apagada"
          : "Cartão de contato"

  return (
    <span className="flex items-center gap-1.5 text-muted-foreground italic">
      <Icon className="size-3.5" />
      {text}
    </span>
  )
}

/** Trecho citado dentro do balão (ou no campo de resposta). Clicar leva até a original. */
export function QuotePreview({ author, text, fromMe, onClick, className }: { author: string; text: string; fromMe: boolean; onClick?: () => void; className?: string }) {
  const Tag = onClick ? "button" : "div"
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "block w-full min-w-0 rounded-md border-l-4 bg-black/5 px-2 py-1 text-left text-xs dark:bg-white/10",
        fromMe ? "border-brand" : "border-sky-500",
        onClick && "cursor-pointer hover:bg-black/10 dark:hover:bg-white/15",
        className
      )}
    >
      <span className={cn("block font-medium", fromMe ? "text-brand-ink" : "text-sky-700 dark:text-sky-400")}>{author}</span>
      <span className="line-clamp-2 break-words whitespace-pre-wrap text-muted-foreground">{text || "Mensagem"}</span>
    </Tag>
  )
}

interface Props {
  session: string
  message: ChatMessage
  showAuthor: boolean
  authorName?: string
  /** Autor da mensagem citada e se ela é minha (resolvido pela conversa). */
  quotedAuthor?: { name: string; fromMe: boolean }
  canReply: boolean
  highlighted?: boolean
  onReply: (message: ChatMessage) => void
  onQuoteClick: (stanzaId: string) => void
}

export function MessageBubble({ session, message, showAuthor, authorName, quotedAuthor, canReply, highlighted, onReply, onQuoteClick }: Props) {
  const caption = captionOf(message)
  const special = ["location", "call_log", "revoked", "vcard", "multi_vcard"].includes(message.type)
  const quoted = message.quoted
  const replyable = canReply && message.type !== "revoked"
  // Áudio sem legenda: a hora fica na linha do tempo do player (como no WhatsApp), sem linha extra
  const inlineTime = (message.type === "ptt" || message.type === "audio") && !caption
  // Foto e vídeo: o balão tem a largura da mídia (a legenda quebra embaixo) e margem fina, como no WhatsApp
  const visual = message.hasMedia && (message.type === "image" || message.type === "video")
  const timeOverMedia = visual && !caption

  const replyButton = replyable && (
    <button
      type="button"
      onClick={() => onReply(message)}
      aria-label="Responder"
      title="Responder"
      className="self-center rounded-full p-1.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-background hover:text-foreground focus-visible:opacity-100 max-md:opacity-60"
    >
      <Reply className="size-4" />
    </button>
  )

  return (
    <div
      data-stanza={stanzaOf(message.id)}
      onDoubleClick={() => replyable && onReply(message)}
      className={cn("group flex items-end gap-1", message.fromMe ? "justify-end" : "justify-start")}
    >
      {message.fromMe && replyButton}
      <div
        className={cn(
          "relative max-w-[85%] rounded-xl px-3 py-2 text-sm transition-shadow sm:max-w-[70%]",
          visual && "w-80 p-1",
          highlighted && "ring-2 ring-spark ring-offset-2 ring-offset-background",
          message.type === "sticker"
            ? "px-0 py-0"
            : message.fromMe
              ? "bg-brand-soft text-foreground shadow-xs"
              : "border bg-card shadow-xs"
        )}
      >
        {showAuthor && authorName && <p className={cn("mb-0.5 text-xs font-medium text-sky-600 dark:text-sky-400", visual && "px-2 pt-1")}>{authorName}</p>}

        {quoted && (
          <QuotePreview
            className={cn("mb-1", message.type === "sticker" && "mb-1.5")}
            author={quotedAuthor?.name ?? "Mensagem"}
            fromMe={quotedAuthor?.fromMe ?? false}
            text={previewText({ ...message, ...quoted, id: "", hasMedia: quoted.type !== "chat" } as ChatMessage)}
            onClick={quoted.stanzaId ? () => onQuoteClick(quoted.stanzaId!) : undefined}
          />
        )}

        {message.hasMedia && (
          <div className={inlineTime || timeOverMedia ? undefined : "mb-1"}>
            <MessageMedia session={session} message={message} />
          </div>
        )}

        {special ? <Special message={message} /> : caption && <p className={cn("break-words whitespace-pre-wrap", visual && "px-2 pt-0.5")}>{caption}</p>}

        <span
          className={cn(
            "flex items-center gap-1 text-[10px] text-muted-foreground",
            inlineTime
              ? "absolute right-3 bottom-[9px]"
              : timeOverMedia
                ? "pointer-events-none absolute right-2.5 bottom-2.5 rounded-full bg-black/45 px-1.5 py-0.5 text-white"
                : cn("float-right mt-1 ml-3 translate-y-1", visual && "mr-2 mb-1"),
            message.type === "sticker" && "rounded-full bg-background/80 px-1.5 py-0.5"
          )}
        >
          {formatTime(message.timestamp)}
          {message.fromMe && <AckIcon ack={message.ack} />}
        </span>
      </div>
      {!message.fromMe && replyButton}
    </div>
  )
}
