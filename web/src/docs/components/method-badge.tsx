import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { HttpMethod } from "@/docs/data/endpoints"

const styles: Record<HttpMethod, string> = {
  GET: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  POST: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  DELETE: "bg-rose-500/15 text-rose-700 dark:text-rose-400",
}

export function MethodBadge({ method, className }: { method: HttpMethod; className?: string }) {
  return (
    <Badge variant="secondary" className={cn("w-16 justify-center font-mono text-[11px] font-semibold", styles[method], className)}>
      {method}
    </Badge>
  )
}

export function StatusBadge({ status }: { status: number }) {
  const tone =
    status < 300
      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
      : status < 500
        ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
        : "bg-rose-500/15 text-rose-700 dark:text-rose-400"

  return (
    <Badge variant="secondary" className={cn("font-mono", tone)}>
      {status}
    </Badge>
  )
}
