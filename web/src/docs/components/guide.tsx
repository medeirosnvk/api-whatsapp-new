import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { CodeBlock } from "@/docs/components/code-block"
import { StatusBadge } from "@/docs/components/method-badge"
import { QrConnect } from "@/components/qr-connect"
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
          O WhatsappNew é a API da Cobrance para conectar números de WhatsApp, enviar mensagens de texto e mídia e atender as conversas pelo painel. Cada número
          conectado é uma <strong className="text-foreground">sessão</strong> (ou instância), identificada por um nome escolhido na criação.
        </p>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Fluxo para começar</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">
              <li>
                Crie a sessão com <code className="font-mono text-xs">POST /instance/create</code> (ou direto em{" "}
                <a href="#conectar" className="font-medium underline underline-offset-4">
                  Conectar um número
                </a>
                ).
              </li>
              <li>
                Leia no celular o QR Code de <code className="font-mono text-xs">GET /instance/connect/:sessionName</code>. Ele muda a cada ~20 s, e a sessão é
                descartada se não for lida no prazo (padrão 5 min).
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

      <Section id="conectar" title="Conectar um número">
        <p className="leading-relaxed text-muted-foreground">
          Crie a sessão e leia o QR Code com o celular. O QR Code se atualiza sozinho a cada troca. Se ninguém ler dentro do prazo, a sessão é descartada e pode
          ser gerada de novo.
        </p>
        <Card>
          <CardContent>
            <QrConnect settings={settings} />
          </CardContent>
        </Card>
      </Section>

      <Section id="autenticacao" title="Autenticação">
        <p className="leading-relaxed text-muted-foreground">
          Todas as rotas exigem o header <code className="font-mono text-xs text-foreground">x-api-key</code> com o valor da variável{" "}
          <code className="font-mono text-xs text-foreground">API_KEY</code> do servidor. Só as páginas{" "}
          <code className="font-mono text-xs text-foreground">/docs</code> e <code className="font-mono text-xs text-foreground">/painel</code> abrem sem a
          chave, e pedem a chave para chamar a API.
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
          Os envios respondem <code className="font-mono text-xs">{'{ "status": "PENDING" }'}</code> quando o WhatsApp aceita a mensagem. Isso não confirma a
          entrega no celular do destinatário.
        </p>
      </Section>

      <Section id="painel" title="Painel de atendimento">
        <p className="leading-relaxed text-muted-foreground">
          Em{" "}
          <a href="/painel/" className="font-medium text-foreground underline underline-offset-4">
            /painel
          </a>{" "}
          o atendente entra com a API key, escolhe a conexão e vê as conversas em tempo real: mídias, confirmações de leitura, respostas citando mensagens,
          emojis e figurinhas, envio de arquivos e mensagens de voz gravadas no navegador (o microfone exige HTTPS). O painel usa as rotas do grupo{" "}
          <a href="#painel-rotas" className="font-medium text-foreground underline underline-offset-4">
            Conversas (painel)
          </a>
          .
        </p>
      </Section>
    </div>
  )
}
