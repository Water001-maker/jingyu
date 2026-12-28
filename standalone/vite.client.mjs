import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

const fromHere = path => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  root: fromHere("./"),
  publicDir: fromHere("../public/"),
  envDir: false,
  plugins: [react()],
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    __JINGYU_LOCAL_QWEN__: false,
    __JINGYU_LOCAL_DS__: false,
  },
  build: {
    outDir: fromHere("../outputs/aliyun/site/public/"),
    emptyOutDir: true,
  },
})
