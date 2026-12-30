// Bundle the same court as the web version, including React, for offline use.
import { build } from "../../standalone/node_modules/esbuild/lib/main.js"
import { writeFile } from "node:fs/promises"
const outdir = process.argv[2]
await build({
  entryPoints: ["desktop/mac/rally-entry.jsx"],
  outdir,
  bundle: true,
  minify: true,
  jsx: "automatic",
  target: "safari16",
  define: { "process.env.NODE_ENV": '"production"' },
})
await writeFile(
  outdir + "/court.html",
  `<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'self' 'unsafe-inline'; script-src 'self'">
<title>浪花接力</title>
<link rel="stylesheet" href="rally-entry.css">
<style>*{box-sizing:border-box}body{margin:0;padding:16px 20px;background:#f5faff;color:#193558;overflow:hidden}</style>
</head><body><div id="game"></div><script src="rally-entry.js"></script></body></html>`,
)
