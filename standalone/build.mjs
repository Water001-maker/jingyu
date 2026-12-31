import { build } from "esbuild"
import { build as clientBuild } from "vite"
import { fileURLToPath } from "node:url"
import { copyFile, readFile, writeFile, cp } from "node:fs/promises"
import { join, resolve } from "node:path"

const base = fileURLToPath(new URL("./",import.meta.url))
const target = resolve(base,"../outputs/aliyun/site")
await clientBuild({configFile:join(base,"vite.client.mjs"), mode:"production"})
await build({
  absWorkingDir:base,
  entryPoints:["./server.mjs"],
  outfile:join(target,"server.mjs"),
  bundle:true,
  minifySyntax:true,
  platform:"node",
  target:"node22",
  format:"esm",
  banner:{js:'import {createRequire} from "node:module"; const require=createRequire(import.meta.url);'},
  external:["mysql2/promise","nodemailer"],
  define:{
    "process.env.NODE_ENV":'"production"',
    __JINGYU_LOCAL_QWEN__:"false",
    __JINGYU_LOCAL_DS__:"false"
  },
  plugins:[{
    name:"standalone-runtime",
    setup(api) {
      api.onResolve({filter:/^(cloudflare:workers|\.\.\/\.\.\/chatgpt-auth)$/},
        ()=>({path:join(base,"runtime.mjs")}))
      api.onResolve({filter:/\.md\?raw$/},args=>({path:resolve(args.resolveDir,args.path.slice(0,-4)),namespace:"markdown"}))
      api.onLoad({filter:/.*/,namespace:"markdown"},async args=>({contents:await readFile(args.path,"utf8"),loader:"text"}))
    }
  }]
})
const manifest = JSON.parse(await readFile(join(base,"package.json"),"utf8"))
manifest.scripts = { start:"node server.mjs", migrate:"node server.mjs migrate", tide:"node server.mjs tide", replies:"node server.mjs replies", news:"node server.mjs news" }
await writeFile(join(target,"package.json"),JSON.stringify(manifest,null,2)+"\n")
for (const name of ["package-lock.json","mysql-schema.sql","init.mjs"]) {
  await copyFile(join(base,name),join(target,name))
}
await cp(join(base,"../desktop/windows/art/cat-guide.png"),join(target,"art/cat-guide.png"))
await cp(join(base,"deploy"),join(target,"deploy"),{recursive:true})
console.info("DeepOcean →",target)
