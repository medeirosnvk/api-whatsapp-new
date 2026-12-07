import { Ban, Check, CheckCheck, Clock, MapPin, Phone, TriangleAlert, UserRound } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ChatMessage } from "@/painel/api"
import { captionOf, formatTime } from "@/painel/format"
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

interface Props {
  session: string
  message: ChatMessage
  showAuthor: boolean
  authorName?: string
}

export function MessageBubble({ session, message, showAuthor, authorName }: Props) {
  const caption = captionOf(message)
  const special = ["location", "call_log", "revoked", "vcard", "multi_vcard"].includes(message.type)

  return (
    <div className={cn("flex", message.fromMe ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "relative max-w-[85%] rounded-xl px-3 py-2 text-sm sm:max-w-[70%]",
          message.type === "sticker"
            ? "px-0 py-0"
            : message.fromMe
              ? "rounded-tr-sm bg-emerald-100 text-emerald-950 shadow-xs dark:bg-emerald-900/50 dark:text-emerald-50"
              : "rounded-tl-sm border bg-card shadow-xs"
        )}
      >
        {showAuthor && authorName && <p className="mb-0.5 text-xs font-medium text-sky-600 dark:text-sky-400">{authorName}</p>}

        {message.hasMedia && (
          <div className="mb-1">
            <MessageMedia session={session} message={message} />
          </div>
        )}

        {special ? <Special message={message} /> : caption && <p className="break-words whitespace-pre-wrap">{caption}</p>}

        <span
          className={cn(
            "float-right mt-1 ml-3 flex translate-y-1 items-center gap-1 text-[10px] text-muted-foreground",
            message.type === "sticker" && "rounded-full bg-background/80 px-1.5 py-0.5"
          )}
        >
          {formatTime(message.timestamp)}
          {message.fromMe && <AckIcon ack={message.ack} />}
        </span>
      </div>
    </div>
  )
}
