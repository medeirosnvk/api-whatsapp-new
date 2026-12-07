import type { ChatMessage } from "@/painel/api"

/** Figurinhas recentes por sessão (as que passaram pelas conversas abertas no painel), como no WhatsApp. */
const LIMIT = 48
const key = (session: string) => `whatsappnew.stickers.${session}`

export interface RecentSticker {
  id: string
  at: number
}

export function recentStickers(session: string): RecentSticker[] {
  try {
    return JSON.parse(localStorage.getItem(key(session)) ?? "[]") as RecentSticker[]
  } catch {
    return []
  }
}

function save(session: string, list: RecentSticker[]) {
  localStorage.setItem(key(session), JSON.stringify(list.slice(0, LIMIT)))
}

/** Guarda as figurinhas das mensagens (mais nova primeiro, sem repetir). */
export function rememberStickers(session: string, messages: ChatMessage[]) {
  const stickers = messages.filter((message) => message.type === "sticker" && message.hasMedia)
  if (!stickers.length) return
  const list = recentStickers(session)
  const known = new Map(list.map((item) => [item.id, item]))
  for (const message of stickers) {
    const at = message.timestamp * 1000
    if ((known.get(message.id)?.at ?? 0) < at) known.set(message.id, { id: message.id, at })
  }
  save(session, [...known.values()].sort((a, b) => b.at - a.at))
}

/** Usar uma figurinha a coloca no topo. */
export function touchSticker(session: string, id: string) {
  save(session, [{ id, at: Date.now() }, ...recentStickers(session).filter((item) => item.id !== id)])
}

/** Remove a que não dá mais para baixar (mensagem apagada ou fora do aparelho). */
export function forgetSticker(session: string, id: string) {
  save(session, recentStickers(session).filter((item) => item.id !== id))
}
