import { useState } from "react"
import { Loader2 } from "lucide-react"
import { BrandMark } from "@/components/brand"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createApi } from "@/painel/api"

interface Props {
  baseUrl: string
  onBaseUrlChange: (value: string) => void
  onLogin: (apiKey: string) => void
}

export function Login({ baseUrl, onBaseUrlChange, onLogin }: Props) {
  const [apiKey, setApiKey] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError(null)
    try {
      await createApi(baseUrl.replace(/\/+$/, ""), apiKey.trim()).sessions()
      onLogin(apiKey.trim())
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <BrandMark className="mb-3 size-14" title="WhatsappNew" />
          <p className="font-heading text-3xl font-bold tracking-[-0.03em]">WhatsappNew</p>
          <CardTitle className="mt-4 font-heading text-base">Entrar no atendimento</CardTitle>
          <CardDescription>Entre com a API key para ver as conexões e responder as conversas.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="apiKey">API key</Label>
              <Input id="apiKey" type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} autoFocus autoComplete="off" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="baseUrl">Servidor</Label>
              <Input id="baseUrl" value={baseUrl} onChange={(event) => onBaseUrlChange(event.target.value)} className="font-mono text-xs" />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading || !apiKey.trim()}>
              {loading && <Loader2 className="animate-spin" />}
              Entrar
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
