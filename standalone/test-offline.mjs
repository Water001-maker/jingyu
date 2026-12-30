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
    const portrait = payload.messages[0].content.includes("像素小鲸鱼")
    if (portrait && (chat || payload.messages.length!==2 || !input.includes("薄荷湾的夜猫子"))) throw new Error("Wrong design context")
    const result = portrait && payload.messages[0].content.includes("looks") ? {looks:[
      ["薄荷","猫耳","贝壳","星星眼","爱心尾","蜂蜜黄"],
      ["蜜桃","纸船","心形","笑眼","圆尾","葡萄紫"],
      ["薄荷","蝴蝶结","星光","圆眼","燕尾","湖蓝"]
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
