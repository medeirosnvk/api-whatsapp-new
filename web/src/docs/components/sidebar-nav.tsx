import { useEffect, useRef } from "react"
import { Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { MethodBadge } from "@/docs/components/method-badge"
import { cn } from "@/lib/utils"
import type { EndpointGroup } from "@/docs/data/endpoints"

export const guideSections = [
  { id: "inicio", title: "Visão geral" },
  { id: "conectar", title: "Conectar um número" },
  { id: "autenticacao", title: "Autenticação" },
  { id: "erros", title: "Erros" },
  { id: "painel", title: "Painel de atendimento" },
]

interface Props {
  groups: EndpointGroup[]
  query: string
  onQueryChange: (value: string) => void
  activeId: string
  onNavigate?: () => void
}

export function SidebarNav({ groups, query, onQueryChange, activeId, onNavigate }: Props) {
  const navRef = useRef<HTMLElement>(null)

  // Mantém visível na barra lateral o item da seção que está na tela
  useEffect(() => {
    navRef.current?.querySelector(`a[href="#${CSS.escape(activeId)}"]`)?.scrollIntoView({ block: "nearest" })
  }, [activeId])

  const linkClass = (id: string) =>
    cn(
      "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted",
      activeId === id ? "bg-muted font-medium text-foreground" : "text-muted-foreground"
    )

  return (
    <nav ref={navRef} className="space-y-6">
      <div className="relative">
        <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Buscar rota..."
          className="pl-8"
          aria-label="Buscar rota"
        />
      </div>

      {!query && (
        <div className="space-y-1">
          <p className="px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Guia</p>
          {guideSections.map((section) => (
            <a key={section.id} href={`#${section.id}`} onClick={onNavigate} className={linkClass(section.id)}>
              {section.title}
            </a>
          ))}
        </div>
      )}

      {groups.map((group) => (
        <div key={group.id} className="space-y-1">
          <p className="px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{group.title}</p>
          {group.endpoints.map((endpoint) => (
            <a key={endpoint.id} href={`#${endpoint.id}`} onClick={onNavigate} className={linkClass(endpoint.id)}>
              <MethodBadge method={endpoint.method} className="w-14 shrink-0 text-[10px]" />
              <span className="min-w-0 truncate">{endpoint.title}</span>
            </a>
          ))}
        </div>
      ))}

      {query && groups.length === 0 && <p className="px-2 text-sm text-muted-foreground">Nenhuma rota encontrada.</p>}
    </nav>
  )
}
