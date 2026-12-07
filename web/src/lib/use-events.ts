import { useEffect, useRef, useState } from "react"
import type { ServerEvent } from "@/painel/api"

/**
 * Lê /events (Server-Sent Events) com fetch, para mandar o header x-api-key
 * (o EventSource do navegador não aceita headers). Reconecta sozinho.
 */
export function useEvents(baseUrl: string, apiKey: string, onEvent: (event: ServerEvent) => void, enabled = true) {
  const [connected, setConnected] = useState(false)
  const handler = useRef(onEvent)

  useEffect(() => {
    handler.current = onEvent
  })

  useEffect(() => {
    let stopped = false
    const controller = new AbortController()

    const run = async () => {
      let delay = 1000

      while (!stopped) {
        try {
          const response = await fetch(`${baseUrl}/events`, { headers: { "x-api-key": apiKey }, signal: controller.signal })
          if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`)

          setConnected(true)
          delay = 1000
          const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
          let buffer = ""

          for (;;) {
            const { value, done } = await reader.read()
            if (done) break
            buffer += value

            let index
            while ((index = buffer.indexOf("\n\n")) >= 0) {
              const chunk = buffer.slice(0, index)
              buffer = buffer.slice(index + 2)
              const data = chunk
                .split("\n")
                .filter((line) => line.startsWith("data:"))
                .map((line) => line.slice(5).trimStart())
                .join("\n")

              if (data) {
                try {
                  handler.current(JSON.parse(data) as ServerEvent)
                } catch (error) {
                  console.error("Evento inválido", error)
                }
              }
            }
          }
        } catch {
          if (stopped) return
        }

        setConnected(false)
        await new Promise((resolve) => setTimeout(resolve, delay))
        delay = Math.min(delay * 2, 15000)
      }
    }

    if (!enabled || !apiKey) return
    run()
    return () => {
      stopped = true
      controller.abort()
      setConnected(false)
    }
  }, [baseUrl, apiKey, enabled])

  return connected
}
