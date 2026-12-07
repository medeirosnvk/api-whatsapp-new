import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { CodeBlock, toJson } from "@/components/docs/code-block"
import { StatusBadge } from "@/components/docs/method-badge"
import { webhookExample } from "@/data/endpoints"
import type { Settings } from "@/hooks/use-settings"

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-4">
      <h2 className="font-heading text-xl font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  )
}

const errors = [
  { status: 400, text: "Parâmetro obrigatório ausente. Algumas rotas respondem em texto simples." },
  { status: 401, text: "Header x-api-key ausente ou inválido.", body: { error: "Não autorizado" } },
  { status: 404, text: "Sessão, QR Code ou arquivo não encontrado." },
  { status: 500, text: "Sessão desconectada, número inválido ou falha no WhatsApp. A mensagem vem em error." },
  { status: 503, text: "API_KEY não configurada no servidor.", body: { error: "API não configurada" } },
]

export function Guide({ settings }: { settings: Settings }) {
  return (
    <div className="space-y-12">
      <Section id="inicio" title="Visão geral">
        <p className="leading-relaxed text-muted-foreground">
          API da Cobrance para conectar números de WhatsApp, enviar mensagens de texto e mídia e repassar as mensagens recebidas para um
          webhook. Cada número conectado é uma <strong className="text-foreground">sessão</strong> (ou instância), identificada por um nome
          escolhido na criação.
        </p>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Fluxo para começar</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">
              <li>
                Crie a sessão com <code className="font-mono text-xs">POST /instance/create</code>.
              </li>
              <li>
                Busque o QR Code em <code className="font-mono text-xs">GET /instance/connect/:sessionName</code> e leia no WhatsApp do celular.
              </li>
              <li>
                Aguarde o estado <code className="font-mono text-xs">open</code> em{" "}
                <code className="font-mono text-xs">GET /instance/connectionState/:instanceName</code>.
              </li>
              <li>
                Envie mensagens pelas rotas de <code className="font-mono text-xs">/message</code>.
              </li>
            </ol>
          </CardContent>
        </Card>
      </Section>

      <Section id="autenticacao" title="Autenticação">
        <p className="leading-relaxed text-muted-foreground">
          Todas as rotas exigem o header <code className="font-mono text-xs text-foreground">x-api-key</code> com o valor da variável{" "}
          <code className="font-mono text-xs text-foreground">API_KEY</code> do servidor. A única exceção é{" "}
          <code className="font-mono text-xs text-foreground">/media</code>, pública porque a URL das mídias vai no webhook.
        </p>
        <CodeBlock code={`curl "${settings.baseUrl}/instance/getAllSessions" \\\n  -H "x-api-key: ${settings.apiKey || "$API_KEY"}"`} />
      </Section>

      <Section id="erros" title="Erros">
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-20">Status</TableHead>
                <TableHead>Quando acontece</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {errors.map((error) => (
                <TableRow key={error.status}>
                  <TableCell>
                    <StatusBadge status={error.status} />
                  </TableCell>
                  <TableCell className="text-sm whitespace-normal">{error.text}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="text-sm text-muted-foreground">
          Os envios respondem <code className="font-mono text-xs">{'{ "status": "PENDING" }'}</code> quando o WhatsApp aceita a mensagem.
          Isso não confirma a entrega no celular do destinatário.
        </p>
      </Section>

      <Section id="webhook" title="Webhook de mensagens recebidas">
        <p className="leading-relaxed text-muted-foreground">
          Cada mensagem recebida por uma sessão conectada é enviada por <code className="font-mono text-xs text-foreground">POST</code> para a URL
          da variável <code className="font-mono text-xs text-foreground">WEBHOOK_URL</code>. Quando a mensagem tem mídia, o arquivo é salvo e
          enviado em <code className="font-mono text-xs text-foreground">mediaUrl</code> e{" "}
          <code className="font-mono text-xs text-foreground">mediaBase64</code>, e <code className="font-mono text-xs text-foreground">body</code>{" "}
          traz o nome do arquivo. O objeto <code className="font-mono text-xs text-foreground">message</code> traz também os demais campos da
          mensagem do whatsapp-web.js.
        </p>
        <CodeBlock code={toJson(webhookExample)} />
      </Section>
    </div>
  )
}
