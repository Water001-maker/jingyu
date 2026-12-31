import "./build.mjs"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { fileURLToPath } from "node:url"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"

// Install only the pure JS runtime dependencies into the staging directory.
// The normal project installation and the live server stay untouched.
const cwd = fileURLToPath(new URL("../outputs/aliyun/site",import.meta.url))
const npm = process.env.npm_execpath
if (!npm) throw new Error("请用 npm --prefix standalone run release 执行")
execFileSync(process.execPath,[npm,"ci","--prefix",cwd,"--omit=dev","--ignore-scripts","--no-audit","--no-fund"],
  {cwd,stdio:"inherit",windowsHide:true})
const name = "DeepOcean-linux.tar.gz"
const archive = join(cwd,"..",name)
const entries = ["server.mjs","art/cat-guide.png","init.mjs","mysql-schema.sql","package.json","package-lock.json",
  "node_modules","public","deploy/deepocean.service","deploy/deepocean-tide.service",
  "deploy/deepocean-tide.timer","deploy/deepocean-news.timer","deploy/deepocean-news.service","deploy/deepocean.nginx.conf","deploy/prepare-hangzhou.sh","deploy/README.md"]
execFileSync("tar",["-czf",archive,...entries],{cwd,windowsHide:true})
const files = execFileSync("tar",["-tzf",archive],{cwd,windowsHide:true,encoding:"utf8"}).split(/\r?\n/)
if (files.some(p=>/(^|\/)(\.env.*|\.dev\.vars.*|owner\.password|site\.env|\.wrangler|\.git|test-offline\.mjs)$|\.(pem|sqlite|sqlite3|exe|node|dll)$/i.test(p)))
  throw new Error("构建目录包含不应部署的文件")
const bytes = await readFile(archive)
const sha = createHash("sha256").update(bytes).digest("hex")
await writeFile(archive+".sha256",sha+"  "+name+"\n")
console.info(name,bytes.length,"bytes",sha)
