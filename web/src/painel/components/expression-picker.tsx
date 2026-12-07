import { lazy, Suspense, useEffect, useState } from "react"
import { Loader2, Plus, Smile, Sticker } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { useApi } from "@/painel/context"
import { forgetSticker, recentStickers, touchSticker } from "@/painel/stickers"

// O seletor de emojis (e os nomes em português) só carregam quando alguém abre
const EmojiPicker = lazy(async () => {
  const [{ default: Picker }, { default: pt }] = await Promise.all([import("emoji-picker-react"), import("emoji-picker-react/data/emojis-pt")])
  return {
    default: (props: { dark: boolean; onPick: (emoji: string) => void }) => (
      <Picker
        emojiData={pt}
        emojiStyle={"native" as never}
        colorScheme={(props.dark ? "dark" : "light") as never}
        onEmojiClick={(data) => props.onPick(data.emoji)}
        previewConfig={{ showPreview: false }}
        categories={
          [
            { category: "suggested", name: "Recentes" },
            { category: "smileys_people", name: "Smileys e pessoas" },
            { category: "animals_nature", name: "Animais e natureza" },
            { category: "food_drink", name: "Comidas e bebidas" },
            { category: "activities", name: "Atividades" },
            { category: "travel_places", name: "Viagens e lugares" },
            { category: "objects", name: "Objetos" },
            { category: "symbols", name: "Símbolos" },
            { category: "flags", name: "Bandeiras" },
          ] as never
        }
        skinTonesDisabled
        lazyLoadEmojis
        width="100%"
        height={360}
        labels={{
          searchPlaceholder: "Pesquisar emoji",
          searchLabel: "Pesquisar emoji",
          searchClear: "Limpar",
          searchResultsNone: "Nenhum emoji encontrado",
          searchResultsOne: "1 resultado.",
          searchResultsMany: "%n resultados.",
          categoryNavigation: "Categorias",
          loading: "Carregando…",
          loadingError: "Não foi possível carregar os emojis.",
          retryLoading: "Tentar de novo",
        }}
        className="whatsappnew-emoji"
        style={
          {
            border: "none",
            "--epr-bg-color": "var(--popover)",
            "--epr-category-label-bg-color": "var(--popover)",
            "--epr-text-color": "var(--foreground)",
            "--epr-search-input-bg-color": "var(--muted)",
            "--epr-search-input-bg-color-active": "var(--muted)",
            "--epr-search-input-text-color": "var(--foreground)",
            "--epr-search-input-placeholder-color": "var(--muted-foreground)",
            "--epr-search-border-color": "transparent",
            "--epr-search-border-color-active": "var(--brand)",
            "--epr-search-input-border-radius": "999px",
            "--epr-hover-bg-color": "var(--muted)",
            "--epr-focus-bg-color": "var(--muted)",
            "--epr-highlight-color": "var(--brand)",
            "--epr-category-icon-active-color": "var(--brand)",
            "--epr-category-icon-inactive-color": "var(--muted-foreground)",
            "--epr-picker-border-color": "transparent",
            "--epr-emoji-size": "28px",
          } as React.CSSProperties
        }
      />
    ),
  }
})

/** Miniatura de figurinha baixada pela API (cache entre aberturas do seletor). */
const thumbCache = new Map<string, string>()

function StickerThumb({ session, id, onPick, onGone }: { session: string; id: string; onPick: (blob: Blob) => void; onGone: () => void }) {
  const api = useApi()
  const [url, setUrl] = useState(() => thumbCache.get(id) ?? null)

  useEffect(() => {
    if (url) return
    let cancelled = false
    api
      .media(session, id)
      .then((blob) => {
        const objectUrl = URL.createObjectURL(blob)
        thumbCache.set(id, objectUrl)
        if (!cancelled) setUrl(objectUrl)
      })
      .catch(() => !cancelled && onGone())
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  return (
    <button
      type="button"
      disabled={!url}
      onClick={async () => url && onPick(await (await fetch(url)).blob())}
      className="flex aspect-square items-center justify-center rounded-lg p-1 transition-colors hover:bg-muted focus-visible:bg-muted"
      aria-label="Enviar figurinha"
    >
      {url ? <img src={url} alt="" className="max-h-full max-w-full object-contain" /> : <span className="size-full animate-pulse rounded-md bg-muted" />}
    </button>
  )
}

function StickerTab({ session, onSticker, onCreate }: { session: string; onSticker: (file: File) => void; onCreate: () => void }) {
  const [list, setList] = useState(() => recentStickers(session))

  return (
    <div className="h-[360px] overflow-y-auto p-3">
      <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">Recentes</p>
      <div className="grid grid-cols-4 gap-1 sm:grid-cols-5">
        <button
          type="button"
          onClick={onCreate}
          className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-[11px] text-muted-foreground transition-colors hover:border-brand hover:text-foreground"
        >
          <Plus className="size-5" />
          Criar
        </button>
        {list.map((item) => (
          <StickerThumb
            key={item.id}
            session={session}
            id={item.id}
            onGone={() => {
              forgetSticker(session, item.id)
              setList((current) => current.filter((sticker) => sticker.id !== item.id))
            }}
            onPick={(blob) => {
              touchSticker(session, item.id)
              onSticker(new File([blob], "figurinha.webp", { type: blob.type || "image/webp" }))
            }}
          />
        ))}
      </div>
      {list.length === 0 && (
        <p className="px-1 pt-4 text-sm text-muted-foreground">
          As figurinhas que passarem pelas conversas aparecem aqui. Use Criar para transformar uma imagem em figurinha.
        </p>
      )}
    </div>
  )
}

type Tab = "emoji" | "sticker"

interface Props {
  session: string
  disabled: boolean
  onEmoji: (emoji: string) => void
  onSticker: (file: File) => void
  onCreateSticker: () => void
  /** Chamado ao fechar, para devolver o foco ao campo de mensagem. */
  onClose: () => void
}

/** Botão de emojis e figurinhas do campo de mensagem, com as abas embaixo como no WhatsApp. */
export function ExpressionPicker({ session, disabled, onEmoji, onSticker, onCreateSticker, onClose }: Props) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>("emoji")
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark")

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 shrink-0 [&_svg:not([class*='size-'])]:size-5"
          disabled={disabled}
          aria-label="Emojis e figurinhas"
        >
          <Smile />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={10}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onClose()
        }}
        className="w-[min(380px,calc(100vw-1.5rem))] overflow-hidden p-0"
      >
        <Suspense
          fallback={
            <div className="flex h-[360px] items-center justify-center">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          }
        >
          {tab === "emoji" ? (
            <EmojiPicker dark={dark} onPick={onEmoji} />
          ) : (
            <StickerTab
              session={session}
              onSticker={(file) => {
                setOpen(false)
                onSticker(file)
              }}
              onCreate={() => {
                setOpen(false)
                onCreateSticker()
              }}
            />
          )}
        </Suspense>

        <div className="flex justify-center border-t p-2">
          <div className="flex rounded-full border p-0.5" role="tablist" aria-label="Tipo">
            {(
              [
                { id: "emoji", label: "Emojis", icon: Smile },
                { id: "sticker", label: "Figurinhas", icon: Sticker },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                aria-label={label}
                title={label}
                onClick={() => setTab(id)}
                className={cn(
                  "flex h-8 w-14 items-center justify-center rounded-full transition-colors",
                  tab === id ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" />
              </button>
            ))}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
