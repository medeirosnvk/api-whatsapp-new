import { useEffect, useState } from "react"

/** URL base e API key usadas nos exemplos e no "Testar". A chave fica só nesta aba (sessionStorage). */
export function useSettings() {
  const [baseUrl, setBaseUrl] = useState(() => localStorage.getItem("docs.baseUrl") ?? window.location.origin)
  const [apiKey, setApiKey] = useState(() => sessionStorage.getItem("docs.apiKey") ?? "")

  useEffect(() => localStorage.setItem("docs.baseUrl", baseUrl), [baseUrl])
  useEffect(() => sessionStorage.setItem("docs.apiKey", apiKey), [apiKey])

  return { baseUrl: baseUrl.replace(/\/+$/, ""), rawBaseUrl: baseUrl, setBaseUrl, apiKey, setApiKey }
}

export type Settings = ReturnType<typeof useSettings>
