import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// Dois apps servidos pela API: /docs (documentação) e /painel (atendimento).
// Em desenvolvimento: npm run dev e abra /docs/ ou /painel/ (a URL da API é informada na página).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  build: {
    rollupOptions: {
      input: {
        docs: path.resolve(import.meta.dirname, "docs/index.html"),
        painel: path.resolve(import.meta.dirname, "painel/index.html"),
      },
    },
  },
})
