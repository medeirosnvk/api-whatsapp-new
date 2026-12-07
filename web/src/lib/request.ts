import type { Endpoint } from "@/docs/data/endpoints"

export interface RequestValues {
  path: Record<string, string>
  query: Record<string, string>
  header: Record<string, string>
  body: string
}

export const initialValues = (endpoint: Endpoint): RequestValues => {
  const values: RequestValues = { path: {}, query: {}, header: {}, body: "" }

  for (const param of endpoint.params ?? []) {
    if (param.in === "path" || param.in === "query" || param.in === "header") {
      values[param.in][param.name] = ""
    }
  }

  if (endpoint.body !== undefined) {
    values.body = JSON.stringify(endpoint.body, null, 2)
  }

  return values
}

/** Monta a URL trocando :param pelos valores e adicionando a query string. */
export const buildUrl = (baseUrl: string, endpoint: Endpoint, values: RequestValues, placeholders = true) => {
  const path = endpoint.path.replace(/:(\w+)/g, (_, name: string) => {
    const value = values.path[name]
    return value ? encodeURIComponent(value) : placeholders ? `{${name}}` : ""
  })

  const query = Object.entries(values.query)
    .filter(([, value]) => value)
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    .join("&")

  return `${baseUrl}${path}${query ? `?${query}` : ""}`
}

export const buildCurl = (baseUrl: string, endpoint: Endpoint, values: RequestValues, apiKey: string) => {
  const lines = [`curl -X ${endpoint.method} "${buildUrl(baseUrl, endpoint, values)}"`]

  if (endpoint.auth) {
    lines.push(`  -H "x-api-key: ${apiKey || "$API_KEY"}"`)
  }

  for (const [name, value] of Object.entries(values.header)) {
    lines.push(`  -H "${name}: ${value || `$${name.toUpperCase().replace(/-/g, "_")}`}"`)
  }

  if (values.body) {
    const compact = (() => {
      try {
        return JSON.stringify(JSON.parse(values.body))
      } catch {
        return values.body
      }
    })()
    lines.push(`  -H "Content-Type: application/json"`)
    lines.push(`  -d '${compact.replace(/'/g, "'\\''")}'`)
  }

  return lines.join(" \\\n")
}
