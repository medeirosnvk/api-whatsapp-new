import { useEffect, useMemo, useRef, useState } from "react"
import { Loader2, Mic, Pause, Play, TriangleAlert } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ChatMessage } from "@/painel/api"
import { useMedia, useVisible } from "@/painel/components/message-media"

const BARS = 40
const SPEEDS = [1, 1.5, 2] as const
const SPEED_KEY = "whatsappnew.audioSpeed"

/** Só um áudio toca por vez, como no WhatsApp. */
let playing: HTMLAudioElement | null = null

const clock = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`
}

const speedLabel = (speed: number) => `${String(speed).replace(".", ",")}×`

/** Barras de onda a partir do áudio: pico de cada trecho, normalizado. */
async function waveformOf(url: string): Promise<number[]> {
  const data = await (await fetch(url)).arrayBuffer()
  const context = new AudioContext()
  try {
    const buffer = await context.decodeAudioData(data)
    const channel = buffer.getChannelData(0)
    const size = Math.floor(channel.length / BARS) || 1
    const peaks = Array.from({ length: BARS }, (_, bar) => {
      let peak = 0
      for (let i = bar * size; i < Math.min(channel.length, (bar + 1) * size); i += 16) peak = Math.max(peak, Math.abs(channel[i]))
      return peak
    })
    const max = Math.max(...peaks) || 1
    return peaks.map((peak) => Math.max(0.12, peak / max))
  } finally {
    context.close()
  }
}

/** Onda fixa (derivada do id) para quando o navegador não decodifica o formato. */
function fallbackWave(seed: string) {
  let hash = 0
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return Array.from({ length: BARS }, (_, i) => {
    hash = (hash * 1103515245 + 12345) | 0
    const envelope = Math.sin((Math.PI * (i + 1)) / (BARS + 1))
    return Math.max(0.15, (0.35 + ((hash >>> 16) % 65) / 100) * envelope)
  })
}

export function VoicePlayer({ session, message }: { session: string; message: ChatMessage }) {
  const { ref, visible } = useVisible<HTMLDivElement>()
  return (
    <div ref={ref} className="w-72 max-w-full">
      {visible ? <LoadedPlayer session={session} message={message} /> : <PlayerShell message={message} />}
    </div>
  )
}

function PlayerShell({ message, loading }: { message: ChatMessage; loading?: boolean }) {
  const wave = useMemo(() => fallbackWave(message.id), [message.id])
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-0.5">
      <span className="flex size-9 shrink-0 items-center justify-center text-muted-foreground">
        {loading ? <Loader2 className="size-5 animate-spin" /> : <Play className="size-5 fill-current" />}
      </span>
      <Wave wave={wave} progress={0} muted />
      <div className="col-start-2 h-4" />
    </div>
  )
}

function Wave({ wave, progress, muted }: { wave: number[]; progress: number; muted?: boolean }) {
  return (
    <div className="flex h-8 items-center justify-between gap-[2px]">
      {wave.map((height, index) => (
        <span
          key={index}
          className={cn(
            "min-w-[2px] max-w-[3px] flex-1 rounded-full transition-colors",
            muted ? "bg-muted-foreground/30" : (index + 0.5) / wave.length <= progress ? "bg-brand-ink" : "bg-muted-foreground/45",
          )}
          style={{ height: `${Math.round(height * 100)}%` }}
        />
      ))}
    </div>
  )
}

function LoadedPlayer({ session, message }: { session: string; message: ChatMessage }) {
  const { state, load } = useMedia(session, message, true)
  const audioRef = useRef<HTMLAudioElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const [wave, setWave] = useState<number[] | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [started, setStarted] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(0)
  const [speed, setSpeed] = useState(() => Number(localStorage.getItem(SPEED_KEY)) || 1)

  useEffect(() => {
    if (state.status !== "ready") return
    let cancelled = false
    waveformOf(state.url)
      .then((result) => !cancelled && setWave(result))
      .catch(() => !cancelled && setWave(fallbackWave(message.id)))
    return () => {
      cancelled = true
    }
  }, [state, message.id])

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed
  }, [speed, state.status])

  if (state.status === "error") {
    return (
      <button type="button" onClick={load} className="flex items-center gap-2 py-2 text-xs text-muted-foreground hover:text-foreground">
        <TriangleAlert className="size-4 shrink-0" /> Não foi possível carregar o áudio. Tentar de novo
      </button>
    )
  }
  if (state.status !== "ready") return <PlayerShell message={message} loading />

  const toggle = () => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) {
      if (playing && playing !== audio) playing.pause()
      playing = audio
      audio.playbackRate = speed
      audio.play()
    } else audio.pause()
  }

  const seekTo = (fraction: number) => {
    const audio = audioRef.current
    if (!audio || !duration) return
    audio.currentTime = Math.min(Math.max(fraction, 0), 1) * duration
    setCurrent(audio.currentTime)
    setStarted(true)
  }

  const seekFromPointer = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect()
    if (rect) seekTo((clientX - rect.left) / rect.width)
  }

  const cycleSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length]
    setSpeed(next)
    localStorage.setItem(SPEED_KEY, String(next))
  }

  const progress = duration ? current / duration : 0

  return (
    // Linha de cima: tocar, ondas e velocidade, centralizados pelas ondas. Embaixo: o tempo.
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-0.5">
      <audio
        ref={audioRef}
        src={state.url}
        preload="metadata"
        onLoadedMetadata={(event) => Number.isFinite(event.currentTarget.duration) && setDuration(event.currentTarget.duration)}
        onDurationChange={(event) => Number.isFinite(event.currentTarget.duration) && setDuration(event.currentTarget.duration)}
        onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
        onPlay={() => {
          setIsPlaying(true)
          setStarted(true)
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={(event) => {
          setIsPlaying(false)
          setStarted(false)
          event.currentTarget.currentTime = 0
          setCurrent(0)
        }}
      />

      <button
        type="button"
        onClick={toggle}
        className="flex size-9 shrink-0 items-center justify-center rounded-full text-foreground outline-none transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-ring/60 dark:hover:bg-white/10"
        aria-label={isPlaying ? "Pausar" : "Ouvir"}
      >
        {isPlaying ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
      </button>

      <div className={started ? undefined : "col-span-2"}>
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Posição do áudio"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(current)}
          aria-valuetext={`${clock(current)} de ${clock(duration)}`}
          className="relative cursor-pointer touch-none rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId)
            seekFromPointer(event.clientX)
          }}
          onPointerMove={(event) => event.buttons === 1 && seekFromPointer(event.clientX)}
          onKeyDown={(event) => {
            if (!duration) return
            if (event.key === "ArrowRight") seekTo((current + 5) / duration)
            else if (event.key === "ArrowLeft") seekTo((current - 5) / duration)
            else if (event.key === " " || event.key === "Enter") toggle()
            else return
            event.preventDefault()
          }}
        >
          <Wave wave={wave ?? fallbackWave(message.id)} progress={progress} />
          <span
            className="pointer-events-none absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand shadow-sm"
            style={{ left: `${progress * 100}%` }}
          />
        </div>
      </div>

      {started && (
        <button
          type="button"
          onClick={cycleSpeed}
          className="shrink-0 rounded-full bg-foreground/80 px-2 py-0.5 text-xs font-semibold text-background tabular-nums outline-none transition-colors hover:bg-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
          aria-label={`Velocidade ${speedLabel(speed)}. Alterar`}
        >
          {speedLabel(speed)}
        </button>
      )}

      <div className="col-start-2 col-end-4 flex h-4 items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
        {message.type === "ptt" && <Mic className="size-3" />}
        {clock(started ? current : duration)}
      </div>
    </div>
  )
}
