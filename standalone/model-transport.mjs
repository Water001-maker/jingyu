import { lookup } from "node:dns/promises"
import { request } from "node:https"
import { isIP } from "node:net"
import ipaddr from "ipaddr.js"

// Only public, routable addresses. In particular, never send credentials to
// loopback, cloud metadata, private networks, or IPv4 transition addresses.
export function publicAddress(address) {
  if (!isIP(address) || address.includes("%")) return false
  const ip = ipaddr.parse(address)
  if (ip.range() !== "unicast") return false
  if (ip.kind() === "ipv4") return address !== "168.63.129.16"
  return ip.match(ipaddr.parse("2000::"),3) &&
    !ip.match(ipaddr.parse("2001::"),23) && !ip.match(ipaddr.parse("3fff::"),20)
}

export async function destination(endpoint,resolve=lookup) {
  const url = new URL(endpoint)
  if (url.protocol !== "https:" || url.username || url.password || url.hash || url.search)
    throw new Error("Invalid endpoint")
  const host = url.hostname.replace(/^\[|\]$/g,"")
  if (!isIP(host) && (!host.includes(".") || host.endsWith("."))) throw new Error("Invalid host")
  let timer
  try {
    const records = await Promise.race([
      resolve(host,{all:true,verbatim:true}),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("DNS timeout")),5000)})
    ])
    if (!records.length || !records.every(r=>publicAddress(r.address))) throw new Error("Invalid destination")
    return records.find(r=>r.family===4) || records[0]
  } finally { clearTimeout(timer) }
}

export const modelTransport = {
  async validate(base) { await destination(base) },
  async send(endpoint,{body,headers,signal}) {
    // Resolve again on every call. Pin the socket to the verified result,
    // retaining the original hostname for Host, SNI and certificate checks.
    const pin = await destination(endpoint)
    signal.throwIfAborted()
    return new Promise((resolve,reject)=>{
      const req=request(new URL(endpoint),{
        method:"POST",agent:false,signal,headers,family:pin.family,
        lookup:(_host,_opts,done)=>done(null,pin.address,pin.family)
      },res=>{
        const status=res.statusCode
        if (status!==200) {
          res.destroy()
          resolve(new Response(null,{status:status>=300 && status<=599?status:502}))
          return
        }
        let size=0
        const chunks=[]
        res.on("error",reject)
        res.on("data",chunk=>{
          if ((size+=chunk.length)>2*1024*1024) {
            res.destroy(new Error("Model response too large"))
            return
          }
          chunks.push(chunk)
        })
        res.on("end",()=>resolve(new Response(Buffer.concat(chunks),{status})))
      })
      req.on("error",reject)
      req.end(body)
    })
  }
}
