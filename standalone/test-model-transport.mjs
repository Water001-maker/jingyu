import { test } from "node:test"
import assert from "node:assert/strict"
import { destination, publicAddress } from "./model-transport.mjs"

test("only routable IPv4 and IPv6 model destinations are eligible",()=>{
 for(const ip of ["0.0.0.0","10.0.0.9","100.100.100.200","127.0.0.1","169.254.169.254","172.16.1.1",
   "192.168.2.1","198.18.0.1","192.0.2.1","224.1.1.1","255.255.255.255","::","::1","::ffff:127.0.0.1",
   "fc00::1","fe80::1","64:ff9b::1","2001:db8::1","2002:7f00:1::","not-an-ip"])
   assert.equal(publicAddress(ip),false,ip)
 for(const ip of ["1.1.1.1","2606:4700:4700::1111"])assert.equal(publicAddress(ip),true,ip)
})

test("recheck DNS per request and reject mixed public/private DNS and non-HTTPS",async()=>{
 const ok={address:"1.1.1.1",family:4},blocked={address:"10.1.2.3",family:4}
 let resolutions=0
 const lookup=async()=>++resolutions===1?[ok]:[ok,blocked]
 const url="https://models.example/api/v1/chat/completions"
 assert.deepEqual(await destination(url,lookup),ok)
 await assert.rejects(destination(url,lookup),/Invalid destination/)
 await assert.rejects(destination(url,async()=>[]))
 for(const input of ["http://example.org","https://user:pass@example.org","https://example.org/?key=a","https://example.org/#k"])
  await assert.rejects(destination(input,async()=>[ok]))
})
