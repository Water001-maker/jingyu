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
    const result = chat ? {text:"蓝橘子"} : {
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
