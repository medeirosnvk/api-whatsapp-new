import { useEffect, useState } from "react"

export function useTheme() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem("whatsapp.theme")
    return saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches
  })

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark)
    localStorage.setItem("whatsapp.theme", dark ? "dark" : "light")
  }, [dark])

  return { dark, toggle: () => setDark((value) => !value) }
}
