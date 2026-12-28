import {fileURLToPath} from "node:url"
import {resolve} from "node:path"
import {access,writeFile} from "node:fs/promises"

const [token,path,flag]=process.argv.slice(2)
if(!token||!path||flag&&flag!=="--publish")throw Error("node patch.mjs <凭据文件> <新补丁文件.yml> [--publish]")
await access(token)
const file=fileURLToPath(new URL("./index.mjs",import.meta.url)).replaceAll("\\","/")
const config={tokenFile:resolve(token),publish:flag==="--publish"}
const entries=[{insert:[{id:"jingyu",name:file,config}]}]
await writeFile(path,JSON.stringify(entries,null,2)+"\n",{flag:"wx",mode:0o600})
console.log(config.publish?"已生成本地公开提问及跟进配置":"已生成仅预览配置",resolve(path))
