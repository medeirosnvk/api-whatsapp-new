import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type { Session } from "@/painel/api"

export const stateLabels: Record<string, string> = {
  open: "Conectada",
  connecting: "Conectando",
  disconnected: "Desconectada",
  auth_failure: "Falha de autenticação",
  banned: "Banida",
  reconnecting: "Reconectando",
  error: "Erro (reconexão esgotada)",
  expired: "Expirada (QR Code não lido)",
}

export function StateDot({ state }: { state: string }) {
  return (
    <span
      className={cn(
        "size-2 shrink-0 rounded-full",
        state === "open" ? "bg-emerald-500" : state === "connecting" ? "animate-pulse bg-amber-500" : "bg-rose-500"
      )}
    />
  )
}

interface Props {
  sessions: Session[]
  value: string | null
  onChange: (value: string) => void
}

export function SessionPicker({ sessions, value, onChange }: Props) {
  return (
    <Select value={value ?? undefined} onValueChange={onChange}>
      <SelectTrigger className="w-full" aria-label="Conexão">
        <SelectValue placeholder={sessions.length ? "Escolha a conexão" : "Nenhuma conexão"} />
      </SelectTrigger>
      <SelectContent>
        {sessions.map((session) => (
          <SelectItem key={session.sessionName} value={session.sessionName}>
            <StateDot state={session.connectionState} />
            <span className="font-medium">{session.sessionName}</span>
            <span className="text-xs text-muted-foreground">
              {session.info?.wid?.user ? `+${session.info.wid.user}` : (stateLabels[session.connectionState] ?? session.connectionState)}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
