import { useState } from "react"
import { Loader2, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { CodeBlock } from "@/docs/components/code-block"
import { StatusBadge } from "@/docs/components/method-badge"
import type { Endpoint } from "@/docs/data/endpoints"
import type { Settings } from "@/hooks/use-settings"
import { buildUrl, type RequestValues } from "@/lib/request"

interface Result {
  status: number
  ms: number
  text?: string
  imageUrl?: string
  error?: string
}

interface Props {
  endpoint: Endpoint
  settings: Settings
  values: RequestValues
  onChange: (values: RequestValues) => void
}

const groupLabels = { path: "Caminho", query: "Query", header: "Headers" } as const

export function TryIt({ endpoint, settings, values, onChange }: Props) {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<Result | null>(null)

  const missingPath = Object.entries(values.path).some(([, value]) => !value)
  const needsKey = endpoint.auth && !settings.apiKey

  const setField = (group: "path" | "query" | "header", name: string, value: string) =>
    onChange({ ...values, [group]: { ...values[group], [name]: value } })

  const send = async () => {
    setLoading(true)
    setResult(null)
    const started = performance.now()

    try {
      const headers: Record<string, string> = { ...Object.fromEntries(Object.entries(values.header).filter(([, v]) => v)) }
      if (endpoint.auth) headers["x-api-key"] = settings.apiKey
      if (values.body) headers["Content-Type"] = "application/json"

      const response = await fetch(buildUrl(settings.baseUrl, endpoint, values, false), {
        method: endpoint.method,
        headers,
        body: values.body || undefined,
      })

      const ms = Math.round(performance.now() - started)
      const contentType = response.headers.get("content-type") ?? ""

      if (contentType.startsWith("image/")) {
        setResult({ status: response.status, ms, imageUrl: URL.createObjectURL(await response.blob()) })
        return
      }

      const text = await response.text()
      let pretty = text
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2)
      } catch {
        // resposta em texto simples
      }
      setResult({ status: response.status, ms, text: pretty })
    } catch (error) {
      setResult({ status: 0, ms: Math.round(performance.now() - started), error: (error as Error).message })
    } finally {
      setLoading(false)
    }
  }

  const fieldGroups = (["path", "query", "header"] as const).filter((group) => Object.keys(values[group]).length > 0)

  return (
    <div className="space-y-4">
      {fieldGroups.map((group) => (
        <div key={group} className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">{groupLabels[group]}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(values[group]).map(([name, value]) => (
              <div key={name} className="space-y-1.5">
                <Label htmlFor={`${endpoint.id}-${name}`} className="font-mono text-xs">
                  {name}
                </Label>
                <Input
                  id={`${endpoint.id}-${name}`}
                  value={value}
                  onChange={(event) => setField(group, name, event.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            ))}
          </div>
        </div>
      ))}

      {endpoint.body !== undefined && (
        <div className="space-y-1.5">
          <Label htmlFor={`${endpoint.id}-body`} className="text-xs text-muted-foreground">
            Corpo (JSON)
          </Label>
          <Textarea
            id={`${endpoint.id}-body`}
            value={values.body}
            onChange={(event) => onChange({ ...values, body: event.target.value })}
            className="min-h-36 font-mono text-xs"
            spellCheck={false}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={send} disabled={loading || missingPath || needsKey}>
          {loading ? <Loader2 className="animate-spin" /> : <Send />}
          Enviar requisição
        </Button>
        {needsKey && <span className="text-xs text-muted-foreground">Informe a API key no topo da página.</span>}
        {!needsKey && missingPath && <span className="text-xs text-muted-foreground">Preencha os parâmetros do caminho.</span>}
      </div>

      {result && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {result.status ? <StatusBadge status={result.status} /> : <span className="font-medium text-destructive">Falha de rede</span>}
            <span>{result.ms} ms</span>
          </div>
          {result.error && <CodeBlock code={`${result.error}\n\nConfira a URL base e se a API está no ar.`} />}
          {result.text !== undefined && <CodeBlock code={result.text || "(resposta vazia)"} className="max-h-96 overflow-auto" />}
          {result.imageUrl && <img src={result.imageUrl} alt="Resposta" className="size-48 rounded-lg border bg-white p-2" />}
        </div>
      )}
    </div>
  )
}
