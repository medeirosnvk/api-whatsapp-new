import { useState } from "react"
import { Loader2, MoreVertical, Plus, RotateCw, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { QrConnect } from "@/components/qr-connect"
import type { Api, Session } from "@/painel/api"

/** Diálogo de nova conexão: cria a sessão e mostra o QR Code até o celular conectar. */
interface DialogProps {
  api: Api
  open: boolean
  /** Conexão já criada aguardando leitura. Sem ela, o diálogo cria uma nova. */
  existingSession?: string
  onOpenChange: (open: boolean) => void
  onConnected: (name: string) => void
}

export function NewConnectionDialog({ api, open, existingSession, onOpenChange, onConnected }: DialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{existingSession ? `Conectar ${existingSession}` : "Nova conexão"}</DialogTitle>
          <DialogDescription>
            {existingSession ? "Leia o QR Code com o WhatsApp do celular que vai atender." : "Dê um nome para a conexão e leia o QR Code com o WhatsApp do celular que vai atender."}
          </DialogDescription>
        </DialogHeader>
        <QrConnect
          settings={api}
          showPanelLink={false}
          existingSession={existingSession}
          onConnected={(name) => {
            onConnected(name)
            setTimeout(() => onOpenChange(false), 1500)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

interface Props {
  api: Api
  session: Session | undefined
  onNew: () => void
  onRemoved: (name: string) => void
}

/** Botões ao lado do seletor: nova conexão e menu da conexão escolhida (reconectar, excluir). */
export function ConnectionActions({ api, session, onNew, onRemoved }: Props) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const name = session?.sessionName

  const remove = async () => {
    if (!name) return
    setDeleting(true)
    try {
      await api.deleteSession(name)
      toast.success(`Conexão ${name} excluída.`)
      setConfirming(false)
      onRemoved(name)
    } catch (error) {
      toast.error(`Não foi possível excluir: ${(error as Error).message}`)
    } finally {
      setDeleting(false)
    }
  }

  const restore = async () => {
    if (!name) return
    setRestoring(true)
    try {
      await api.restoreSession(name)
      toast.info(`Reconectando ${name}. Se o celular tiver desconectado o aparelho, exclua e crie a conexão de novo.`)
    } catch (error) {
      toast.error(`Não foi possível reconectar: ${(error as Error).message}`)
    } finally {
      setRestoring(false)
    }
  }

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="outline" size="icon" onClick={onNew} aria-label="Nova conexão">
            <Plus />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Nova conexão</TooltipContent>
      </Tooltip>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" disabled={!session} aria-label="Opções da conexão">
            {restoring ? <Loader2 className="animate-spin" /> : <MoreVertical />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onSelect={restore} disabled={session?.connectionState === "open" || session?.connectionState === "connecting"}>
            <RotateCw /> Reconectar
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
            <Trash2 /> Excluir conexão
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirming} onOpenChange={(open) => !deleting && setConfirming(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir a conexão {name}?</DialogTitle>
            <DialogDescription>
              O número{session?.info?.wid?.user ? ` +${session.info.wid.user}` : ""} será desconectado do WhatsApp e as conversas deixam de aparecer
              no painel. Para usar de novo, será preciso criar a conexão e ler um novo QR Code. As mensagens continuam no celular.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={deleting}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={remove} disabled={deleting}>
              {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
              Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
