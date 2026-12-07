import { useEffect, useMemo, useState } from "react"
import { KeyRound, Link2, Menu, Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { EndpointCard } from "@/docs/components/endpoint-card"
import { Guide } from "@/docs/components/guide"
import { SidebarNav, guideSections } from "@/docs/components/sidebar-nav"
import { allEndpoints, groups } from "@/docs/data/endpoints"
import { useSettings } from "@/hooks/use-settings"
import { useTheme } from "@/hooks/use-theme"

const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

function useActiveSection(ids: string[]) {
  const [active, setActive] = useState(ids[0])

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActive(visible[0].target.id)
      },
      { rootMargin: "-80px 0px -70% 0px" }
    )

    ids.forEach((id) => {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    })

    return () => observer.disconnect()
  }, [ids])

  return active
}

export default function App() {
  const settings = useSettings()
  const theme = useTheme()
  const [query, setQuery] = useState("")
  const [mobileOpen, setMobileOpen] = useState(false)

  const filteredGroups = useMemo(() => {
    const term = normalize(query.trim())
    if (!term) return groups

    return groups
      .map((group) => ({
        ...group,
        endpoints: group.endpoints.filter((endpoint) =>
          normalize(`${endpoint.method} ${endpoint.path} ${endpoint.title} ${endpoint.description}`).includes(term)
        ),
      }))
      .filter((group) => group.endpoints.length > 0)
  }, [query])

  const sectionIds = useMemo(() => [...guideSections.map((section) => section.id), ...allEndpoints.map((endpoint) => endpoint.id)], [])
  const activeId = useActiveSection(sectionIds)

  // Links com âncora (ex.: /docs/#send-text) abrem na rota: o conteúdo só existe depois do primeiro render
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1))
    if (id) document.getElementById(id)?.scrollIntoView()
  }, [])

  const nav = (onNavigate?: () => void) => (
    <SidebarNav groups={filteredGroups} query={query} onQueryChange={setQuery} activeId={activeId} onNavigate={onNavigate} />
  )

  return (
    <div className="min-h-svh bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir menu">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-80 p-0">
              <SheetHeader>
                <SheetTitle>Rotas</SheetTitle>
              </SheetHeader>
              <div className="h-[calc(100svh-5rem)] overflow-y-auto px-4 pb-6">{nav(() => setMobileOpen(false))}</div>
            </SheetContent>
          </Sheet>

          <a href="#inicio" className="flex items-center gap-2 font-heading font-semibold tracking-tight">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-xs text-primary-foreground">W</span>
            <span className="hidden sm:inline">API WhatsApp</span>
            <span className="text-muted-foreground">Docs</span>
          </a>

          <div className="ml-auto flex items-center gap-2">
            <div className="relative hidden md:block">
              <Link2 className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={settings.rawBaseUrl}
                onChange={(event) => settings.setBaseUrl(event.target.value)}
                className="w-64 pl-8 font-mono text-xs"
                aria-label="URL base da API"
                placeholder="https://api..."
              />
            </div>
            <div className="relative">
              <KeyRound className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="password"
                value={settings.apiKey}
                onChange={(event) => settings.setApiKey(event.target.value)}
                className="w-40 pl-8 font-mono text-xs sm:w-52"
                aria-label="API key"
                placeholder="API key"
                autoComplete="off"
              />
            </div>
            <Button variant="ghost" size="icon" onClick={theme.toggle} aria-label="Alternar tema">
              {theme.dark ? <Sun /> : <Moon />}
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-10 px-4">
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-14 h-[calc(100svh-3.5rem)] overflow-y-auto py-6 pr-3 pl-1">{nav()}</div>
        </aside>

        <main className="min-w-0 flex-1 py-10">
          <div className="mb-10 space-y-2">
            <h1 className="font-heading text-3xl font-semibold tracking-tight">Documentação da API WhatsApp</h1>
            <p className="text-muted-foreground">
              {allEndpoints.length} rotas. Informe a URL base e a API key no topo para montar os exemplos e testar as rotas daqui.
            </p>
          </div>

          {!query && <Guide settings={settings} />}

          <div className="mt-12 space-y-14">
            {filteredGroups.map((group) => (
              <section key={group.id} id={group.id} className="space-y-5">
                <div className="space-y-1">
                  <h2 className="font-heading text-xl font-semibold tracking-tight">{group.title}</h2>
                  <p className="text-sm text-muted-foreground">{group.description}</p>
                </div>
                <Separator />
                <div className="space-y-6">
                  {group.endpoints.map((endpoint) => (
                    <EndpointCard key={endpoint.id} endpoint={endpoint} settings={settings} />
                  ))}
                </div>
              </section>
            ))}
            {filteredGroups.length === 0 && <p className="text-muted-foreground">Nenhuma rota encontrada para "{query}".</p>}
          </div>
        </main>
      </div>
    </div>
  )
}
