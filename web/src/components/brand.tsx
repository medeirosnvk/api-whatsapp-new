import { cn } from "@/lib/utils"

/**
 * Símbolo do WhatsappNew: balão de conversa que forma um N, com a faísca (o "novo") no canto.
 * O contorno da faísca usa a cor de fundo para recortar o balão em qualquer tema.
 */
export function BrandMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7 shrink-0", className)} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <path
        d="M10 3h12a7 7 0 0 1 7 7v8a7 7 0 0 1-7 7H12.4l-5.6 4.3c-.7.5-1.6 0-1.5-.8l.6-4.4A7 7 0 0 1 3 18v-8a7 7 0 0 1 7-7Z"
        fill="var(--brand)"
      />
      <path d="M11 19V9.6l10 8.8V9" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="27" cy="5" r="3.6" fill="var(--spark)" stroke="var(--background)" strokeWidth="2" />
    </svg>
  )
}

/** Símbolo e nome. `area` é a parte do produto (Atendimento, Documentação), depois de um divisor. */
export function Wordmark({ area, className, compact }: { area?: string; className?: string; compact?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <BrandMark />
      <span className={cn("font-heading text-[17px] font-bold tracking-[-0.02em]", compact && "max-sm:sr-only")}>WhatsappNew</span>
      {area && (
        <>
          <span aria-hidden className="h-4 w-px bg-border max-sm:hidden" />
          <span className="font-heading text-[15px] font-medium text-muted-foreground max-sm:hidden">{area}</span>
        </>
      )}
    </span>
  )
}
