import { useEffect, useMemo, useState } from "react"
import { FileText, Loader2, Music, SendHorizontal, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import type { MediaMode } from "@/painel/api"

/** Limite por arquivo: o corpo vai em base64 (33% maior) e a API aceita até 50 MB. */
export const MAX_FILE_BYTES = 30 * 1024 * 1024

const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`

const kindOf = (file: File) =>
  file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : file.type.startsWith("audio/") ? "audio" : "file"

function Preview({ file, url, sticker }: { file: File; url: string; sticker: boolean }) {
  const kind = kindOf(file)

  if (kind === "image") {
    return <img src={url} alt={file.name} className={cn("mx-auto object-contain", sticker ? "size-40" : "max-h-72 max-w-full rounded-md")} />
  }
  if (kind === "video") return <video src={url} controls className="mx-auto max-h-72 max-w-full rounded-md" />
  if (kind === "audio") {
    return (
      <div className="flex flex-col items-center gap-3 py-4">
        <Music className="size-10 text-muted-foreground" />
        <audio src={url} controls className="w-full" />
      </div>
    )
  }
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-center">
      <FileText className="size-12 text-muted-foreground" />
      <p className="max-w-full truncate text-sm font-medium">{file.name}</p>
      <p className="text-xs text-muted-foreground">{formatSize(file.size)}</p>
    </div>
  )
}

interface Props {
  files: File[]
  initialMode: MediaMode
  onCancel: () => void
  onSend: (files: File[], mode: MediaMode, caption: string) => Promise<void>
}

export function AttachmentDialog({ files: initialFiles, initialMode, onCancel, onSend }: Props) {
  const [files, setFiles] = useState(initialFiles)
  const [index, setIndex] = useState(0)
  const [mode, setMode] = useState<MediaMode>(initialMode)
  const [caption, setCaption] = useState("")
  const [sending, setSending] = useState(false)

  const urls = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files])
  useEffect(() => () => urls.forEach((url) => URL.revokeObjectURL(url)), [urls])

  const allImages = files.every((file) => kindOf(file) === "image")
  const allAudio = files.every((file) => kindOf(file) === "audio")
  const tooBig = files.filter((file) => file.size > MAX_FILE_BYTES)
  const current = files[Math.min(index, files.length - 1)]
  const captionAllowed = mode === "auto" || mode === "document"

  // Modo que não serve para os arquivos escolhidos volta para o normal
  useEffect(() => {
    if ((mode === "sticker" && !allImages) || (mode === "voice" && !allAudio)) setMode("auto")
  }, [mode, allImages, allAudio])

  const remove = (position: number) => {
    const next = files.filter((_, i) => i !== position)
    if (!next.length) return onCancel()
    setFiles(next)
    setIndex((value) => Math.min(value, next.length - 1))
  }

  const send = async () => {
    setSending(true)
    try {
      await onSend(files, mode, captionAllowed ? caption.trim() : "")
    } catch {
      // o erro já aparece no aviso; o diálogo fica aberto para tentar de novo
    } finally {
      setSending(false)
    }
  }

  if (!current) return null

  return (
    <Dialog open onOpenChange={(open) => !open && !sending && onCancel()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{files.length > 1 ? `Enviar ${files.length} arquivos` : "Enviar arquivo"}</DialogTitle>
          <DialogDescription className="truncate">
            {current.name} · {formatSize(current.size)}
          </DialogDescription>
        </DialogHeader>

        <div className={cn("rounded-lg border p-3", mode === "sticker" ? "bg-[repeating-conic-gradient(var(--muted)_0_25%,transparent_0_50%)] bg-[length:16px_16px]" : "bg-muted/40")}>
          <Preview file={current} url={urls[Math.min(index, urls.length - 1)]} sticker={mode === "sticker"} />
        </div>

        {files.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {files.map((file, position) => (
              <div key={`${file.name}-${position}`} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setIndex(position)}
                  className={cn("flex size-14 items-center justify-center overflow-hidden rounded-md border bg-muted", position === index && "ring-2 ring-primary")}
                  aria-label={`Ver ${file.name}`}
                >
                  {kindOf(file) === "image" ? <img src={urls[position]} alt="" className="size-full object-cover" /> : <FileText className="size-5 text-muted-foreground" />}
                </button>
                <button
                  type="button"
                  onClick={() => remove(position)}
                  className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background"
                  aria-label={`Remover ${file.name}`}
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">Enviar como</p>
          <ToggleGroup type="single" variant="outline" value={mode} onValueChange={(value) => value && setMode(value as MediaMode)} className="flex-wrap justify-start">
            <ToggleGroupItem value="auto">{allImages ? "Foto" : allAudio ? "Áudio" : files.every((f) => kindOf(f) === "video") ? "Vídeo" : "Normal"}</ToggleGroupItem>
            <ToggleGroupItem value="document">Documento</ToggleGroupItem>
            {allImages && <ToggleGroupItem value="sticker">Figurinha</ToggleGroupItem>}
            {allAudio && <ToggleGroupItem value="voice">Mensagem de voz</ToggleGroupItem>}
          </ToggleGroup>
        </div>

        {captionAllowed && (
          <Input
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && !tooBig.length && !sending && send()}
            placeholder={files.length > 1 ? "Legenda (vai no primeiro arquivo)" : "Legenda (opcional)"}
            autoFocus
          />
        )}

        {tooBig.length > 0 && (
          <p className="text-sm text-destructive">
            {tooBig.map((file) => file.name).join(", ")} passa de {formatSize(MAX_FILE_BYTES)}. Remova para enviar.
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={sending}>
            Cancelar
          </Button>
          <Button onClick={send} disabled={sending || tooBig.length > 0}>
            {sending ? <Loader2 className="animate-spin" /> : <SendHorizontal />}
            Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
