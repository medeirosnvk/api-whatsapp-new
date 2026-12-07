import { useMemo, useState } from "react"
import { Archive, MessagesSquare, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import type { Chat } from "@/painel/api"
import { formatListTime, formatPhone, previewText } from "@/painel/format"
import { ChatAvatar } from "@/painel/components/chat-avatar"
import { AckIcon } from "@/painel/components/message-bubble"

type Filter = "all" | "unread" | "groups" | "archived"

const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

interface Props {
  session: string
  chats: Chat[] | null
  error: string | null
  selectedId: string | null
  onSelect: (chat: Chat) => void
  onRetry: () => void
}

export function ChatList({ session, chats, error, selectedId, onSelect, onRetry }: Props) {
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<Filter>("all")

  // Arquivadas ficam só na aba própria: não entram nas outras abas nem no contador de não lidas
  const unreadTotal = chats?.filter((chat) => !chat.archived && chat.unreadCount > 0).length ?? 0
  const archivedTotal = chats?.filter((chat) => chat.archived).length ?? 0
  const archivedUnread = chats?.filter((chat) => chat.archived && chat.unreadCount > 0).length ?? 0

  const visible = useMemo(() => {
    const term = normalize(query.trim())
    const digits = query.replace(/\D/g, "")
    return (chats ?? []).filter((chat) => {
      if ((filter === "archived") !== chat.archived) return false
      if (filter === "unread" && chat.unreadCount === 0) return false
      if (filter === "groups" && !chat.isGroup) return false
      if (!term) return true
      return normalize(chat.name).includes(term) || (digits.length > 2 && chat.id.includes(digits))
    })
  }, [chats, query, filter])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 border-b p-3">
        <div className="relative">
          <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar nome ou número" className="pl-8" aria-label="Buscar conversa" />
        </div>
        <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)}>
          <TabsList className="w-full">
            <TabsTrigger value="all">Todas</TabsTrigger>
            <TabsTrigger value="unread">
              Não lidas
              {unreadTotal > 0 && <span className="ml-1 rounded-full bg-emerald-500 px-1.5 text-[10px] leading-4 text-white">{unreadTotal}</span>}
            </TabsTrigger>
            <TabsTrigger value="groups">Grupos</TabsTrigger>
            <TabsTrigger value="archived" aria-label="Arquivadas" title="Arquivadas">
              <Archive />
              {archivedTotal > 0 && (
                <span className={archivedUnread > 0 ? "ml-0.5 rounded-full bg-emerald-500 px-1.5 text-[10px] leading-4 text-white" : "ml-0.5 text-[10px]"}>
                  {archivedUnread > 0 ? archivedUnread : archivedTotal}
                </span>
              )}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {error && (
          <div className="flex flex-col items-center gap-3 p-6 text-center text-sm text-muted-foreground">
            <p>{error}</p>
            <Button variant="outline" size="sm" onClick={onRetry}>
              Tentar de novo
            </Button>
          </div>
        )}

        {!error && chats === null &&
          Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 px-3 py-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}

        {!error && chats !== null && visible.length === 0 && (
          <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
            <MessagesSquare className="size-8 opacity-40" />
            {filter === "archived" && !query ? "Nenhuma conversa arquivada." : query || filter !== "all" ? "Nenhuma conversa encontrada." : "Nenhuma conversa nesta conexão ainda."}
          </div>
        )}

        {visible.map((chat) => {
          const selected = chat.id === selectedId
          const last = chat.lastMessage
          return (
            <button
              key={chat.id}
              type="button"
              onClick={() => onSelect(chat)}
              className={cn(
                "flex w-full items-center gap-3 border-l-2 border-transparent px-3 py-3 text-left transition-colors hover:bg-muted/60",
                selected && "border-l-primary bg-muted"
              )}
            >
              <ChatAvatar session={session} chatId={chat.id} name={chat.name} isGroup={chat.isGroup} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="truncate text-sm font-medium">{chat.name || formatPhone(chat.id)}</span>
                  <span className={cn("ml-auto shrink-0 text-[11px]", chat.unreadCount > 0 ? "font-medium text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                    {formatListTime(chat.timestamp)}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5">
                  {last?.fromMe && <AckIcon ack={last.ack} className="text-muted-foreground" />}
                  <span className="truncate text-xs text-muted-foreground">{previewText(last)}</span>
                  {chat.unreadCount > 0 && (
                    <span className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 px-1.5 text-[10px] font-semibold text-white">
                      {chat.unreadCount}
                    </span>
                  )}
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
