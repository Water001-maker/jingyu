// Preloaded only by test-server. Never copied into the deployment package.
if (process.env.MYSQL_DATABASE !== "deepocean_e2e") throw new Error("Fixture database required")
globalThis.fetch = async (url,options) => {
  if (url === "https://api.deepseek.com/chat/completions") {
    const payload = JSON.parse(options.body)
    if (options.headers.Authorization !== "Bearer fixture-only-token" || payload.model !== "deepseek-flash")
      throw new Error("Unexpected connection")
    const input = JSON.stringify(payload.messages)
    const chat = input.includes("独立版测试的口令是什么")
    if (chat !== input.includes("蓝橘子")) throw new Error("Wrong private memory scope")
    const portrait = payload.messages[0].content.includes("像素小鲸鱼")
    if (portrait && (chat || payload.messages.length!==2 || !input.includes("薄荷湾的夜猫子"))) throw new Error("Wrong design context")
    const result = portrait ? {looks:[
      ["薄荷","猫耳","星光","困眼","爱心尾","葡萄紫"],
      ["薄荷","月牙","贝壳","笑眼","圆尾","蜂蜜黄"],
      ["暮紫","猫耳","月亮","星星眼","燕尾","奶油白"]
    ]} : chat ? {text:"蓝橘子"} : {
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
