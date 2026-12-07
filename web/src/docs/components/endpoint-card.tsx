import { useState } from "react"
import { Info, LockOpen } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { CodeBlock, toJson } from "@/docs/components/code-block"
import { MethodBadge, StatusBadge } from "@/docs/components/method-badge"
import { TryIt } from "@/docs/components/try-it"
import { QrConnect } from "@/docs/components/qr-connect"
import type { Endpoint } from "@/docs/data/endpoints"
import type { Settings } from "@/hooks/use-settings"
import { buildCurl, initialValues } from "@/lib/request"

const locationLabel = { path: "caminho", query: "query", header: "header", body: "corpo" } as const

export function EndpointCard({ endpoint, settings }: { endpoint: Endpoint; settings: Settings }) {
  const [values, setValues] = useState(() => initialValues(endpoint))
  const params = endpoint.params ?? []

  return (
    <Card id={endpoint.id} className="scroll-mt-24">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <MethodBadge method={endpoint.method} />
          <code className="font-mono text-sm font-medium break-all">{endpoint.path}</code>
          {!endpoint.auth && (
            <Badge variant="outline" className="gap-1 text-[11px]">
              <LockOpen className="size-3" /> pública
            </Badge>
          )}
        </div>
        <CardTitle className="text-base">{endpoint.title}</CardTitle>
        <CardDescription className="leading-relaxed">{endpoint.description}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {endpoint.notes?.map((note) => (
          <div key={note} className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs leading-relaxed">
            <Info className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
            <span>{note}</span>
          </div>
        ))}

        <Tabs defaultValue={endpoint.tryIt ? "try" : params.length ? "params" : "responses"}>
          <TabsList>
            {params.length > 0 && <TabsTrigger value="params">Parâmetros</TabsTrigger>}
            <TabsTrigger value="responses">Respostas</TabsTrigger>
            <TabsTrigger value="curl">cURL</TabsTrigger>
            <TabsTrigger value="try">Testar</TabsTrigger>
          </TabsList>

          {params.length > 0 && (
            <TabsContent value="params" className="pt-2">
              <div className="rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>Onde</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Descrição</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {params.map((param) => (
                      <TableRow key={`${param.in}-${param.name}`}>
                        <TableCell className="font-mono text-xs">
                          {param.name}
                          {param.required && <span className="ml-0.5 text-rose-500">*</span>}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{locationLabel[param.in]}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">{param.type}</TableCell>
                        <TableCell className="text-xs whitespace-normal">{param.description}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {endpoint.body !== undefined && (
                <div className="mt-4 space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">Exemplo de corpo</p>
                  <CodeBlock code={toJson(endpoint.body)} />
                </div>
              )}
            </TabsContent>
          )}

          <TabsContent value="responses" className="space-y-4 pt-2">
            {endpoint.responses.map((response, index) => (
              <div key={index} className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <StatusBadge status={response.status} />
                  <span className="text-xs text-muted-foreground">{response.description}</span>
                </div>
                <CodeBlock code={response.raw ?? toJson(response.body)} />
              </div>
            ))}
          </TabsContent>

          <TabsContent value="curl" className="pt-2">
            <CodeBlock code={buildCurl(settings.baseUrl, endpoint, values, settings.apiKey)} />
          </TabsContent>

          <TabsContent value="try" className="pt-2">
            {endpoint.tryIt === "qr-connect" ? (
              <QrConnect settings={settings} />
            ) : (
              <TryIt endpoint={endpoint} settings={settings} values={values} onChange={setValues} />
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
