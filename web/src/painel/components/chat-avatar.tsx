import { useEffect, useState } from "react"
import { Users } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"
import { useApi } from "@/painel/context"
import { initials } from "@/painel/format"

const cache = new Map<string, Promise<string | null>>()

interface Props {
  session: string
  chatId: string
  name: string
  isGroup?: boolean
  className?: string
}

export function ChatAvatar({ session, chatId, name, isGroup, className }: Props) {
  const api = useApi()
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const key = `${session}:${chatId}`
    if (!cache.has(key)) cache.set(key, api.avatar(session, chatId).catch(() => null))
    cache.get(key)!.then((value) => active && setUrl(value))
    return () => {
      active = false
    }
  }, [api, session, chatId])

  return (
    <Avatar className={cn("size-10", className)}>
      {url && <AvatarImage src={url} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback className="bg-muted text-xs font-medium text-muted-foreground">
        {isGroup ? <Users className="size-4" /> : initials(name)}
      </AvatarFallback>
    </Avatar>
  )
}
