export function parseExport(text:string){
 text=text.replace(/^\uFEFF/,"").trim()
 if(!/^[\[{]/.test(text))return text
 let j
 try{j=JSON.parse(text)}catch{return text}
 const lines:string[]=[]
 function visit(v:any){
 if(!v||typeof v!=="object")return
 if(Array.isArray(v)){v.forEach(visit);return}
 if(v.mapping){Object.values(v.mapping).forEach(visit);return}
 for(const key of ["conversations","messages","message","fragments","chats","data"])if(v[key]&&typeof v[key]==="object"){visit(v[key]);return}
 const role=String(v.role||v.author?.role||v.type||v.sender||"").toLowerCase()
 if(/think|reason|search|system|tool|developer/.test(role))return
 const value=v.content?.parts||v.content||v.text
 const s=typeof value==="string"?value:Array.isArray(value)?value.map(i=>typeof i==="string"?i:i?.text||"").join(" "):""
 if(s.trim())lines.push((/user|request|human/.test(role)?"主人：":/assistant|response|model|bot/.test(role)?"鲸鱼：":"")+s.trim())
 }
 visit(j)
 if(!lines.length)throw Error("未找到对话文字，可以改用 TXT 或粘贴片段。")
 return lines.join("\n")
}
export function redact(text:string){return text.replace(/sk-[\w-]{8,}|[\w.-]+@[\w.-]+\.\w+|1[3-9]\d{9}|\b\d{17}[0-9Xx]\b/g,"[已遮盖]")}
