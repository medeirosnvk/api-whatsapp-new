import { useEffect, useRef, useState } from "react"
import { Download, FileText, Loader2, Play, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useApi } from "@/painel/context"
import type { ChatMessage } from "@/painel/api"
import { VoicePlayer } from "@/painel/components/voice-player"

type State = { status: "idle" } | { status: "loading" } | { status: "ready"; url: string } | { status: "error"; message: string }

/** Baixa a mídia pela API (com a API key) e entrega uma URL local (blob:). */
export function useMedia(session: string, message: ChatMessage, auto: boolean) {
  const api = useApi()
  const [state, setState] = useState<State>({ status: "idle" })
  const urlRef = useRef<string | null>(null)

  const load = async () => {
    setState({ status: "loading" })
    try {
      const blob = await api.media(session, message.id)
      urlRef.current = URL.createObjectURL(blob)
      setState({ status: "ready", url: urlRef.current })
    } catch (error) {
      setState({ status: "error", message: (error as Error).message })
    }
  }

  useEffect(() => {
    if (auto) load()
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message.id])

  return { state, load }
}

/** Só baixa quando o elemento aparece na tela. */
export function useVisible<T extends Element>() {
  const ref = useRef<T>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setVisible(true), { rootMargin: "200px" })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return { ref, visible }
}

function ImageMedia({ session, message }: { session: string; message: ChatMessage }) {
  const { ref, visible } = useVisible<HTMLDivElement>()
  const sticker = message.type === "sticker"
  return (
    <div ref={ref}>
      {visible ? <LoadedImage session={session} message={message} /> : <div className={sticker ? "size-32" : "aspect-[4/3] w-full rounded-lg bg-muted"} />}
    </div>
  )
}

function LoadedImage({ session, message }: { session: string; message: ChatMessage }) {
  const { state, load } = useMedia(session, message, true)
  const [broken, setBroken] = useState(false)
  const sticker = message.type === "sticker"

  if (state.status === "ready" && broken) {
    return (
      <a href={state.url} download={message.filename ?? "imagem"} className="flex items-center gap-2 rounded-md bg-muted/60 p-2 text-sm hover:bg-muted">
        <TriangleAlert className="size-4 shrink-0 text-muted-foreground" />
        Não foi possível exibir a imagem
        <Download className="ml-auto size-4 shrink-0" />
      </a>
    )
  }

  if (state.status === "ready") {
    return (
      <a href={state.url} target="_blank" rel="noreferrer">
        <img
          src={state.url}
          alt={message.filename ?? "Imagem"}
          onError={() => setBroken(true)}
          className={sticker ? "size-32 object-contain" : "max-h-96 w-full rounded-lg object-cover"}
        />
      </a>
    )
  }

  if (state.status === "error") return <MediaError message={state.message} onRetry={load} />

  return (
    <div className={cn("flex items-center justify-center bg-muted", sticker ? "size-32 rounded-md" : "aspect-[4/3] w-full rounded-lg")}>
      <Loader2 className="size-5 animate-spin text-muted-foreground" />
    </div>
  )
}

function MediaError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex items-center gap-2 rounded-md bg-muted/60 p-2 text-xs text-muted-foreground">
      <TriangleAlert className="size-4 shrink-0" />
      <span className="line-clamp-2">{message}</span>
      <Button variant="ghost" size="xs" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  )
}

function OnDemandMedia({ session, message }: { session: string; message: ChatMessage }) {
  const { state, load } = useMedia(session, message, false)
  const isAudio = message.type === "audio" || message.type === "ptt"
  const isVideo = message.type === "video"

  if (state.status === "ready") {
    if (isAudio) return <audio src={state.url} controls autoPlay className="h-10 w-64 max-w-full" />
    if (isVideo) return <video src={state.url} controls autoPlay className="max-h-96 w-full rounded-lg" />
    return (
      <a href={state.url} download={message.filename ?? "arquivo"} className="flex items-center gap-2 rounded-md bg-muted/60 p-2 text-sm hover:bg-muted">
        <FileText className="size-5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 truncate">{message.filename ?? "Documento"}</span>
        <Download className="ml-auto size-4 shrink-0" />
      </a>
    )
  }

  if (state.status === "error") return <MediaError message={state.message} onRetry={load} />

  const label = isAudio ? (message.type === "ptt" ? "Mensagem de voz" : "Áudio") : isVideo ? "Vídeo" : (message.filename ?? "Documento")
  const Icon = isAudio || isVideo ? Play : FileText

  return (
    <button
      type="button"
      onClick={load}
      disabled={state.status === "loading"}
      className="flex w-64 max-w-full items-center gap-2 rounded-md bg-muted/60 p-2 text-left text-sm transition-colors hover:bg-muted"
    >
      {state.status === "loading" ? <Loader2 className="size-5 shrink-0 animate-spin" /> : <Icon className="size-5 shrink-0 text-muted-foreground" />}
      <span className="min-w-0 truncate">{label}</span>
      <span className="ml-auto shrink-0 text-xs text-muted-foreground">{isAudio || isVideo ? "Reproduzir" : "Baixar"}</span>
    </button>
  )
}

export function MessageMedia({ session, message }: { session: string; message: ChatMessage }) {
  if (message.type === "image" || message.type === "sticker") return <ImageMedia session={session} message={message} />
  if (message.type === "audio" || message.type === "ptt") return <VoicePlayer session={session} message={message} />
  return <OnDemandMedia session={session} message={message} />
}
