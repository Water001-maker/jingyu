import markdown from "../../../../docs/jingyu.md?raw"

export function GET(){
 return new Response(markdown,{headers:{"Content-Type":"text/markdown; charset=utf-8","Cache-Control":"no-cache","X-Content-Type-Options":"nosniff"}})
}
