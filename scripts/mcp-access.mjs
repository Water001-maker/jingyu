// Local operator command. Store only digests in Worker bindings; never print a credential.
import {createHash, randomBytes, randomUUID} from "node:crypto"
import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs"
import {parseEnv} from "node:util"
import {join} from "node:path"

const [action,alias,provider,model]=process.argv.slice(2)
const vars=".dev.vars", root=".sites-runtime/mcp"
if(!existsSync("app/engine.ts")||!existsSync(vars))throw Error("请在已有 .dev.vars 的鲸语项目根目录下运行。")
if(!["create","rotate","revoke"].includes(action)||!/^[a-z][a-z0-9-]{1,39}$/.test(alias??"")){
 throw Error("用法：node scripts/mcp-access.mjs create <别名> <custom|ds|qwen|glm|kimi|gpt> <模型名>，或 rotate / revoke <别名>")
}
const raw=readFileSync(vars,"utf8")
const clients=JSON.parse(parseEnv(raw).JINGYU_MCP_CLIENTS||"[]")
if(!Array.isArray(clients))throw Error("请检查 JINGYU_MCP_CLIENTS 格式")
let entry=clients.find(c=>c.alias===alias)
if(action==="create"){
 if(entry)throw Error("别名已存在，可使用 rotate 保留鲸鱼并生成新密钥。")
 const {validModelId}=await import("../app/data.ts")
 if(!["custom","ds","qwen","glm","kimi","gpt"].includes(provider)||!validModelId(model))throw Error("请检查模型来源和名称。")
 entry={alias,id:randomUUID(),provider,model}
 clients.push(entry)
}
if(!entry)throw Error("找不到这个别名。")
const location=join(root,alias+".env")
if(action==="revoke")entry.digest=null
else{
 const token="jy_mcp_"+randomBytes(32).toString("hex")
 entry.digest=createHash("sha256").update(token).digest("hex")
 mkdirSync(root,{recursive:true,mode:0o700})
 writeFileSync(location,"JINGYU_MCP_TOKEN="+token+"\n",{mode:0o600,flag:action==="create"?"wx":"w"})
}
const binding="JINGYU_MCP_CLIENTS='"+JSON.stringify(clients)+"'"
const pattern=/^JINGYU_MCP_CLIENTS=.*$/m
writeFileSync(vars,pattern.test(raw)?raw.replace(pattern,binding):raw.trimEnd()+"\n"+binding+"\n")
console.log(action==="revoke"?"已停用 "+alias:"凭证已保存至 "+location+"，请勿分享或提交此文件。")
console.log("重启开发服务后生效。")

