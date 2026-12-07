import { useEffect, useState } from "react"

/** URL base e API key, compartilhadas entre /docs e /painel. A chave fica só nesta aba (sessionStorage). */
export function useSettings() {
  const [baseUrl, setBaseUrl] = useState(() => localStorage.getItem("whatsapp.baseUrl") ?? window.location.origin)
  const [apiKey, setApiKey] = useState(() => sessionStorage.getItem("whatsapp.apiKey") ?? "")

  useEffect(() => localStorage.setItem("whatsapp.baseUrl", baseUrl), [baseUrl])
  useEffect(() => sessionStorage.setItem("whatsapp.apiKey", apiKey), [apiKey])

  return { baseUrl: baseUrl.replace(/\/+$/, ""), rawBaseUrl: baseUrl, setBaseUrl, apiKey, setApiKey }
}

export type Settings = ReturnType<typeof useSettings>
