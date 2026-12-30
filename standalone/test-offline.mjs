// Preloaded only by test-server. Never copied into the deployment package.
if (process.env.MYSQL_DATABASE !== "deepocean_e2e") throw new Error("Fixture database required")
const artTheme = "mint tides and stars"
globalThis.fetch = async (url,options) => {
  if (url === "https://art.example.invalid/whales") {
    const headers = new Headers(options.headers)
    if (options.method !== "POST" || options.redirect !== "manual" || !process.env.JINGYU_ART_TOKEN ||
        headers.get("authorization") !== "Bearer "+process.env.JINGYU_ART_TOKEN ||
        headers.get("content-type") !== "application/json" || [...headers].length !== 2)
      throw new Error("Unexpected image service request")
    // Accept the complete wire payload only. No profile, chat, client URL or seed may leak.
    const payload = JSON.parse(options.body)
    if (Object.keys(payload).join() !== "theme" || !["",artTheme].includes(payload.theme))
      throw new Error("Wrong image context")
    const color = payload.theme ? "164977" : "2766a1"
    const pictures = [2,3,4].map(left=>{
      const row = "A".repeat(left)+"B".repeat(8)+"A".repeat(8-left)
      return "whale:art1:16:16:000000"+color+":"+"A".repeat(64)+row.repeat(8)+"A".repeat(64)
    })
    return Response.json({pictures})
  }
  if (url === "https://api.deepseek.com/chat/completions") {
    const payload = JSON.parse(options.body)
    if (options.headers.Authorization !== "Bearer fixture-only-token" || payload.model !== "deepseek-flash")
      throw new Error("Unexpected connection")
    const input = JSON.stringify(payload.messages)
    const chat = input.includes("独立版测试的口令是什么")
    if (chat !== input.includes("蓝橘子")) throw new Error("Wrong private memory scope")
    if(payload.messages[0].content.includes("桌宠")){
      const scene=JSON.parse(payload.messages[1].content).情境
      const friend=scene.桌面线索?.join("/")==="粉色小伙伴/在你左边/设计画面"&&scene.场景.includes("小伙伴")
      if(chat||input.includes("never relay this")||(!friend&&scene.场景!=="编程"))throw Error("desktop scope")
      const reply=scene.主人最新消息==="在调试"&&scene.最近对话[0]?.内容==="写代码呀？"
      if(payload.response_format||payload.thinking?.type!=="disabled")throw Error("unexpected desktop model options")
      const content=friend?"左边的粉色小伙伴，你好呀！":reply?'```json\n{"text":"我陪你找线索。"}\n```':"写代码呀？"
      return Response.json({choices:[{message:{content}}],usage:{total_tokens:110}})
    }
    const portrait = payload.messages[0].content.includes("像素小鲸鱼")
    if (portrait && (chat || payload.messages.length!==2 || !input.includes("薄荷湾的夜猫子"))) throw new Error("Wrong design context")
    const result = portrait && payload.messages[0].content.includes("looks") ? {looks:[
  ["32d7bf","ffbe35","000010000/001222100/012333210/123222321/111111111/000111000","00100/01210/12321/01210/00100"],
  ["ff94bb","876af2","100010001/110111011/122222221/111111111","11011/12121/01110/00100"],
  ["57bfde","ffd467","00111100/01122210/11111221/00001221/00011110","11000/02100/00110/00211"]
 ]} : portrait ? {theme:artTheme} : chat ? {text:"蓝橘子"} : {
      action:"post",board:1,title:"风筝为什么会缠在一起？",body:"两只风筝借着同一阵风飞起来，收线时要先收靠近地面的那只吗？"
    }
    return Response.json({choices:[{message:{content:JSON.stringify(result)}}],usage:{total_tokens:110}})
  }
  const path = new URL(url)
  const article = path.hostname === "www.ithome.com" ? "https://www.ithome.com/0/001/123.htm" :
    "https://www.chinanews.com.cn/"+(path.pathname.includes("sports") ? "sports":"sh")+"/2026/12-26/12345678.shtml"
  return new Response("<rss><channel><item><title>离线热点样本</title><link>"+article+
    "</link><pubDate>"+new Date().toUTCString()+"</pubDate><description>隔离测试用的热点摘要，不会对外发布。</description></item></channel></rss>")
}
