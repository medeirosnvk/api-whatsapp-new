import { useCallback, useEffect, useRef, useState } from "react"
import { CheckCircle2, Loader2, QrCode, RefreshCw, Smartphone, TimerOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useEvents } from "@/lib/use-events"
import type { ServerEvent } from "@/painel/api"

type Phase =
  | { name: "idle" }
  | { name: "creating" }
  | { name: "waiting"; qr: string | null; expiresAt: string | null }
  | { name: "connected"; number: string | null }
  | { name: "expired" }
  | { name: "error"; message: string }

const NAME_PATTERN = /^[\w-]{1,50}$/

function useCountdown(expiresAt: string | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!expiresAt) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [expiresAt])
  if (!expiresAt) return null
  const seconds = Math.max(0, Math.round((new Date(expiresAt).getTime() - now) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

/** Cria a sessão e mostra o QR Code, atualizado a cada troca, até o celular conectar ou o prazo acabar. */
interface QrConnectProps {
  settings: { baseUrl: string; apiKey: string }
  /** Chamado quando o celular conecta. */
  onConnected?: (sessionName: string) => void
  /** Link para o painel na mensagem de sucesso (a documentação mostra, o painel não). */
  showPanelLink?: boolean
  /** Sessão já criada que aguarda leitura: mostra o QR Code dela sem criar outra. */
  existingSession?: string
}

export function QrConnect({ settings, onConnected, showPanelLink = true, existingSession }: QrConnectProps) {
  const [name, setName] = useState(existingSession ?? "")
  const [phase, setPhase] = useState<Phase>(existingSession ? { name: "waiting", qr: null, expiresAt: null } : { name: "idle" })
  const [qrChanges, setQrChanges] = useState(0)
  const sessionRef = useRef<string | null>(existingSession ?? null)
  const active = phase.name === "creating" || phase.name === "waiting"
  const headers = { "x-api-key": settings.apiKey }

  const connectedRef = useRef(false)

  const markConnected = useCallback(async () => {
    // Evento e consulta podem avisar juntos: trata uma vez só
    if (connectedRef.current) return
    connectedRef.current = true
    let number: string | null = null
    try {
      const response = await fetch(`${settings.baseUrl}/instance/getAllSessions`, { headers: { "x-api-key": settings.apiKey } })
      const data = (await response.json()) as { sessions?: { sessionName: string; info?: { wid?: { user?: string } } }[] }
      number = data.sessions?.find((session) => session.sessionName === sessionRef.current)?.info?.wid?.user ?? null
    } catch {
      // só para exibir o número
    }
    setPhase({ name: "connected", number })
    if (sessionRef.current) onConnected?.(sessionRef.current)
  }, [settings.baseUrl, settings.apiKey, onConnected])

  const showQr = (qr: string, expiresAt: string | null) => {
    setQrChanges((count) => count + 1)
    setPhase((current) => ({ name: "waiting", qr, expiresAt: expiresAt ?? (current.name === "waiting" ? current.expiresAt : null) }))
  }

  // Tempo real: QR novo, conexão e descarte
  const onEvent = (event: ServerEvent) => {
    if (event.sessionName !== sessionRef.current) return
    if (event.type === "qr") showQr(event.qr, event.expiresAt)
    if (event.type === "session" && event.state === "open") markConnected()
    if (event.type === "session" && event.state === "expired") setPhase({ name: "expired" })
  }
  const live = useEvents(settings.baseUrl, settings.apiKey, onEvent, active)

  // Reserva para quando os eventos não chegam (proxy, rede): consulta a cada 4 s
  useEffect(() => {
    if (!active) return
    const timer = setInterval(async () => {
      const session = sessionRef.current
      if (!session) return
      try {
        const response = await fetch(`${settings.baseUrl}/instance/connect/${encodeURIComponent(session)}`, { headers: { "x-api-key": settings.apiKey } })
        const data = (await response.json()) as { base64?: string; state?: string | null; expiresAt?: string | null }
        if (data.state === "open") return markConnected()
        if (response.ok && data.base64) {
          setPhase((current) =>
            current.name === "waiting" && current.qr === data.base64 ? current : { name: "waiting", qr: data.base64!, expiresAt: data.expiresAt ?? null }
          )
        } else if (data.state === null && phase.name === "waiting") {
          setPhase({ name: "expired" })
        }
      } catch {
        // tenta de novo no próximo ciclo
      }
    }, 4000)
    return () => clearInterval(timer)
  }, [active, phase.name, settings.baseUrl, settings.apiKey, markConnected])

  const create = async () => {
    const session = name.trim()
    sessionRef.current = session
    connectedRef.current = false
    setQrChanges(0)
    setPhase({ name: "creating" })

    try {
      const response = await fetch(`${settings.baseUrl}/instance/create`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ instanceName: session }),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: string; state?: string; qrExpiresAt?: string | null }
      if (!response.ok) throw new Error(response.status === 401 ? "API key inválida." : (data.error ?? `HTTP ${response.status}`))
      if (data.state === "open") return markConnected()
      setPhase((current) => (current.name === "waiting" ? current : { name: "waiting", qr: null, expiresAt: data.qrExpiresAt ?? null }))
    } catch (error) {
      setPhase({ name: "error", message: (error as Error).message })
    }
  }

  const countdown = useCountdown(phase.name === "waiting" ? phase.expiresAt : null)
  const validName = NAME_PATTERN.test(name.trim())

  return (
    <div className="space-y-4">
      <form
        hidden={Boolean(existingSession) && phase.name !== "expired" && phase.name !== "error"}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault()
          create()
        }}
      >
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="qr-session-name" className="text-xs">
            Nome da sessão
          </Label>
          <Input
            id="qr-session-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="ex.: cobranca01"
            className="font-mono text-sm"
            disabled={active}
            autoComplete="off"
          />
        </div>
        <Button type="submit" disabled={!settings.apiKey || !validName || active}>
          {phase.name === "creating" ? <Loader2 className="animate-spin" /> : <QrCode />}
          Criar e gerar QR Code
        </Button>
      </form>

      {!settings.apiKey && <p className="text-xs text-muted-foreground">Informe a API key no topo da página.</p>}
      {settings.apiKey && name && !validName && <p className="text-xs text-destructive">Use de 1 a 50 letras, números, _ ou -, sem espaços.</p>}

      {phase.name === "creating" && (
        <div className="flex items-center gap-3 rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Iniciando o WhatsApp da sessão. Pode levar alguns segundos...
        </div>
      )}

      {phase.name === "waiting" && (
        <div className="grid gap-5 rounded-lg border p-4 sm:grid-cols-[auto_1fr]">
          <div className="flex size-64 items-center justify-center rounded-lg border bg-white p-2">
            {phase.qr ? (
              <img key={phase.qr.length + qrChanges} src={phase.qr} alt="QR Code para conectar o WhatsApp" className="size-full animate-in fade-in" />
            ) : (
              <Loader2 className="size-6 animate-spin text-neutral-400" />
            )}
          </div>
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-2 font-medium">
              <Smartphone className="size-4" /> Conecte o celular
            </div>
            <ol className="list-decimal space-y-1.5 pl-5 leading-relaxed text-muted-foreground">
              <li>Abra o WhatsApp no celular.</li>
              <li>
                Toque em <strong className="text-foreground">Configurações</strong> (iPhone) ou <strong className="text-foreground">Mais opções</strong> (Android).
              </li>
              <li>
                Toque em <strong className="text-foreground">Aparelhos conectados</strong> e depois em <strong className="text-foreground">Conectar um aparelho</strong>.
              </li>
              <li>Aponte a câmera para este QR Code.</li>
            </ol>
            <div className="space-y-1 text-xs text-muted-foreground">
              <p className="flex items-center gap-1.5">
                <RefreshCw className="size-3" />
                O QR Code muda a cada 20 segundos e atualiza aqui sozinho{qrChanges > 1 ? ` (atualizado ${qrChanges - 1}x)` : ""}.
              </p>
              {countdown && (
                <p className="flex items-center gap-1.5">
                  <TimerOff className="size-3" />
                  Sem leitura, a sessão é descartada em <span className="font-mono font-medium text-foreground">{countdown}</span>.
                </p>
              )}
              <p className="flex items-center gap-1.5">
                <span className={live ? "size-1.5 rounded-full bg-emerald-500" : "size-1.5 animate-pulse rounded-full bg-muted-foreground"} />
                {live ? "Atualização em tempo real" : "Atualizando a cada 4 segundos"}
              </p>
            </div>
          </div>
        </div>
      )}

      {phase.name === "connected" && (
        <div className="flex items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
          <div className="space-y-1">
            <p className="font-medium">Sessão {sessionRef.current} conectada{phase.number ? ` ao número +${phase.number}` : ""}.</p>
            {showPanelLink && (
              <p className="text-muted-foreground">
                Ela já pode enviar mensagens e aparece no{" "}
                <a href="/painel/" className="font-medium text-foreground underline underline-offset-4">
                  painel de atendimento
                </a>
                .
              </p>
            )}
          </div>
        </div>
      )}

      {phase.name === "expired" && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
          <TimerOff className="size-5 shrink-0 text-amber-600" />
          <span className="flex-1">O QR Code não foi lido a tempo e a sessão {sessionRef.current} foi descartada.</span>
          <Button size="sm" variant="outline" onClick={create}>
            <RefreshCw /> Gerar novamente
          </Button>
        </div>
      )}

      {phase.name === "error" && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <span className="flex-1 text-destructive">{phase.message}</span>
          <Button size="sm" variant="outline" onClick={() => setPhase({ name: "idle" })}>
            Tentar de novo
          </Button>
        </div>
      )}
    </div>
  )
}
