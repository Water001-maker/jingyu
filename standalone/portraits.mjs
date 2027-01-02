import { drawSet, kinds } from "../desktop/windows/atlas-zhient.mjs"

// One live draw per member. No storage, job IDs or publicly fetchable result URLs.
export function portraitService({ key, allowed, brief, draw = drawSet }) {
  const active = new Set()
  const fail = (status,error) => Response.json({error},{status})
  return async (owner, input, signal) => {
    if (!owner || /^(guest|retired|mcp):/.test(owner)) return fail(401,"请先登录海湾。")
    if (!key || !allowed(owner)) return fail(403,"此账号尚未连接测试画室。")
    const { whale, target, gender, appearance = "", first, reference = "", personality = "" } = input || {}
    if (typeof whale !== "string" || !whale || whale.length > 80 ||
        !kinds.includes(first) || (target!==undefined && (!kinds.includes(target)||target!==first&&!reference)) || !["女","男","中性","未指定"].includes(gender) ||
        typeof appearance !== "string" || appearance.length > 400 ||
        typeof personality !== "string" || personality.length > 240 ||
        typeof reference !== "string" || reference.length > 235000 ||
        (reference && !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(reference)))
      return fail(400,"请检查形态、性别、外貌提示词和参考图。")
    const actor = await brief(owner,whale)
    if (!actor) return fail(404,"请在自己的海湾选择伙伴。")
    const revision = actor.revision
    if (active.has(owner) || active.size >= 4) return fail(409,"画室正在绘制，请等当前任务完成。")
    if (signal.aborted) return fail(409,"已取消绘制。")
    active.add(owner)
    // Whitespace keeps a slow draw alive across the reverse proxy. The final
    // body remains a plain JSON document. Disconnect aborts both sibling calls.
    const stream = new ReadableStream({
      async start(controller) {
        const send = text => controller.enqueue(Buffer.from(text))
        const timer = setInterval(() => { if (!signal.aborted) send("\n") },15000)
        try {
          const sheets = await draw(actor.forms,signal,key,{
            gender,appearance,personality,first,...(target?{target}:{}),reference:reference ? Buffer.from(reference.split(",")[1],"base64") : undefined,
          })
          if (signal.aborted) return
          if ((await brief(owner,whale))?.revision !== revision) throw Error()
          send(JSON.stringify({sheets}))
        } catch {
          if (!signal.aborted) send(JSON.stringify({error:"未完成整套绘制。请检查鱼设或稍后再试，原造型已保留。"}))
        } finally {
          active.delete(owner)
          clearInterval(timer)
          controller.close()
        }
      }
    })
    return new Response(stream, {headers:{"content-type":"application/json","x-accel-buffering":"no"}})
  }
}
