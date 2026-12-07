import type { ChatMessage } from "@/painel/api"

const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" })
const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "long" })
const shortDate = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" })
const longDate = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" })

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
const daysAgo = (ts: number) => Math.round((startOfDay(new Date()) - startOfDay(new Date(ts * 1000))) / 86400000)
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export const formatTime = (ts: number) => time.format(ts * 1000)

/** Horário na lista de conversas: hora hoje, "Ontem", dia da semana ou data. */
export const formatListTime = (ts: number) => {
  if (!ts) return ""
  const days = daysAgo(ts)
  if (days === 0) return formatTime(ts)
  if (days === 1) return "Ontem"
  if (days < 7) return capitalize(weekday.format(ts * 1000))
  return shortDate.format(ts * 1000)
}

/** Separador de dia dentro da conversa. */
export const formatDay = (ts: number) => {
  const days = daysAgo(ts)
  if (days === 0) return "Hoje"
  if (days === 1) return "Ontem"
  return longDate.format(ts * 1000)
}

export const isSameDay = (a: number, b: number) => startOfDay(new Date(a * 1000)) === startOfDay(new Date(b * 1000))

/** Telefone legível a partir do JID. Contatos @lid e grupos não têm telefone. */
export const formatPhone = (jid: string) => {
  if (!jid.endsWith("@c.us")) return null
  const user = jid.split("@")[0]
  const match = user.match(/^55(\d{2})(\d{4,5})(\d{4})$/)
  return match ? `+55 (${match[1]}) ${match[2]}-${match[3]}` : `+${user}`
}

/**
 * Como mostrar quem escreveu em um grupo: nome salvo, ou "~ nome do perfil · telefone",
 * ou só o telefone. Ids de privacidade (@lid) sem nome nem telefone viram "Participante".
 */
export const contactLabel = (id: string | null | undefined, name?: string | null, phone?: string | null) => {
  const phoneLabel = phone ? formatPhone(`${phone}@c.us`) : id ? formatPhone(id) : null
  if (name) return name.startsWith("~") && phoneLabel ? `${name} · ${phoneLabel}` : name
  if (phoneLabel) return phoneLabel
  if (!id || id.endsWith("@lid")) return "Participante"
  return id.split("@")[0]
}

export const initials = (name: string) =>
  name
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "?"

export const mediaLabels: Record<string, string> = {
  image: "Foto",
  video: "Vídeo",
  audio: "Áudio",
  ptt: "Mensagem de voz",
  document: "Documento",
  sticker: "Figurinha",
  location: "Localização",
  vcard: "Contato",
  multi_vcard: "Contatos",
  revoked: "Mensagem apagada",
  call_log: "Chamada",
}

/** Mensagens de sistema que não aparecem na conversa. */
export const hiddenTypes = new Set(["e2e_notification", "notification_template", "gp2", "protocol", "ciphertext", "notification", "broadcast_notification"])

/** Parte final do id serializado (true_<chat>_<stanza>[_<autor>]), usada para achar a mensagem citada. */
export const stanzaOf = (id: string) => id.split("_")[2] ?? id

export const previewText = (message: ChatMessage | null) => {
  if (!message) return ""
  const label = mediaLabels[message.type]
  if (message.type === "chat") return message.body
  const caption = captionOf(message)
  if (label && caption && !["vcard", "location", "revoked"].includes(message.type)) return `${label}: ${caption}`
  return label ?? message.body
}

/** Legenda da mídia. Em algumas versões o body de mídia sem legenda traz a miniatura em base64. */
export const captionOf = (message: ChatMessage) => {
  if (message.type === "chat") return message.body
  if (!message.body || (message.body.length > 300 && !/\s/.test(message.body))) return ""
  return message.body
}
