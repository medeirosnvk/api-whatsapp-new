import { useEffect, useRef, useState } from "react"
import { Loader2, SendHorizontal, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

/** Formato que o navegador sabe gravar (o servidor converte para OGG/Opus do WhatsApp). */
const recordingType = () =>
  ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((type) => MediaRecorder.isTypeSupported(type)) ?? ""

const MAX_SECONDS = 15 * 60

export type Recorder = ReturnType<typeof useVoiceRecorder>

/** Grava pelo microfone. `stop(true)` entrega o arquivo; `stop(false)` descarta. */
export function useVoiceRecorder(onRecorded: (file: File) => Promise<void> | void) {
  const [recording, setRecording] = useState(false)
  const [sending, setSending] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const keepRef = useRef(false)
  const timerRef = useRef<number | null>(null)

  const cleanup = () => {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
    recorderRef.current?.stream.getTracks().forEach((track) => track.stop())
    recorderRef.current = null
    setRecording(false)
  }

  const start = async () => {
    if (recording) return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error("Este navegador não grava áudio. Use o Chrome, Edge, Firefox ou Safari atualizados (em HTTPS ou localhost).")
      return
    }
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    } catch {
      toast.error("Sem acesso ao microfone. Libere o microfone para este site nas permissões do navegador.")
      return
    }

    const type = recordingType()
    const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
    const chunks: Blob[] = []
    recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data)
    recorder.onstop = async () => {
      const keep = keepRef.current
      cleanup()
      if (!keep || !chunks.length) return
      const mime = (recorder.mimeType || type || "audio/webm").split(";")[0]
      const extension = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm"
      setSending(true)
      try {
        await onRecorded(new File(chunks, `gravacao.${extension}`, { type: mime }))
      } finally {
        setSending(false)
      }
    }

    recorderRef.current = recorder
    keepRef.current = false
    setSeconds(0)
    setRecording(true)
    recorder.start(250)
    timerRef.current = window.setInterval(() => setSeconds((value) => value + 1), 1000)
  }

  const stop = (keep: boolean) => {
    keepRef.current = keep
    if (recorderRef.current?.state === "recording") recorderRef.current.stop()
    else cleanup()
  }

  // Limite de duração e microfone liberado ao sair da conversa
  useEffect(() => {
    if (seconds >= MAX_SECONDS) stop(true)
  }, [seconds])
  useEffect(() => () => stop(false), [])

  return { recording, sending, seconds, start, stop }
}

const clock = (total: number) => `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`

/** Barra que substitui o campo de texto durante a gravação: descartar, tempo e enviar. */
export function RecordingBar({ recorder }: { recorder: Recorder }) {
  return (
    <div className="flex flex-1 items-center gap-2" role="status" aria-live="polite">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-10 shrink-0 text-muted-foreground hover:text-destructive"
        onClick={() => recorder.stop(false)}
        aria-label="Descartar gravação"
      >
        <Trash2 />
      </Button>
      <div className="flex h-10 flex-1 items-center gap-2.5 rounded-lg border bg-muted/50 px-3 text-sm">
        <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-red-500 motion-reduce:animate-none" />
        <span className="font-mono tabular-nums">{clock(recorder.seconds)}</span>
        <span className="text-muted-foreground">Gravando mensagem de voz</span>
      </div>
      <Button type="button" size="icon" className="size-10 shrink-0" onClick={() => recorder.stop(true)} aria-label="Enviar mensagem de voz">
        <SendHorizontal />
      </Button>
    </div>
  )
}

export function SendingVoice() {
  return (
    <div className="flex h-10 flex-1 items-center gap-2 px-3 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" /> Enviando mensagem de voz...
    </div>
  )
}
