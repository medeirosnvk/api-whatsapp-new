import { createContext, useContext } from "react"
import type { Api } from "@/painel/api"

export const ApiContext = createContext<Api | null>(null)

export function useApi() {
  const api = useContext(ApiContext)
  if (!api) throw new Error("useApi fora do ApiContext")
  return api
}
