/* eslint-disable @typescript-eslint/no-require-imports */
const {app,BrowserWindow}=require("electron")
const {join,resolve}=require("node:path")
const {pathToFileURL}=require("node:url")
const {mkdtempSync,writeFileSync,rmSync}=require("node:fs")
const {tmpdir}=require("node:os")
const assert=require("node:assert/strict")
const temp=mkdtempSync(join(tmpdir(),"jingyu-gallery-"))
app.setPath("userData",temp)
app.commandLine.appendSwitch("force-device-scale-factor","1")
// Chromium can still have a lock on its cache while Electron quits.
app.on("quit",()=>{
  try{rmSync(temp,{recursive:true,force:true,maxRetries:2})}
  catch(e){if(!["EBUSY","EPERM","ENOTEMPTY","EACCES"].includes(e.code))console.warn(e.code)}
})
app.whenReady().then(async()=>{
  const file=join(process.env.LOCALAPPDATA,"JingyuAtlas","library","index.html")
  const win=new BrowserWindow({show:false,width:1440,height:1600,useContentSize:true,webPreferences:{backgroundThrottling:false}})
  win.webContents.session.webRequest.onBeforeRequest((req,done)=>done({cancel:!req.url.startsWith("file:")}))
  const js=s=>win.webContents.executeJavaScript(s)
  await win.loadFile(file)
  const count=await js("cards.length")
  assert(count>0)
  assert(await js("views.every(v=>v.image.naturalWidth>0)"))
  assert(await js("views.every(v=>v.canvas.getContext('2d').getImageData(0,0,264,264).data.some(n=>n))"))
  await js("change(2);el('cards').querySelector('button').click()")
  assert(await js("el('detail').open && el('save').download.endsWith('.png')"))
  await js("el('detail').close();change(0);el('search').value=cards[0].name;filter()")
  assert.equal(await js("document.querySelectorAll('article:not([hidden])').length"),1)
  await win.loadFile(file,{query:{omit:process.env.OMIT_VERSION||"none"}})
  const height=await js("document.querySelector('main').offsetHeight")
  win.setContentSize(1440,height)
  await js("Promise.all(views.map(v=>v.image.decode()))")
  await new Promise(r=>setTimeout(r,300))
  const shot=await win.webContents.capturePage({x:0,y:0,width:1440,height})
  const output=resolve(__dirname,"../../../outputs/鲸群专属形象总览.png")
  writeFileSync(output,shot.toPNG())
  const src=pathToFileURL(resolve(__dirname,"../atlas.mjs")).href
  const list=await js("cards.map(c=>[c.name,c.version])")
  const shell=join(temp,"test.html")
  writeFileSync(shell,"<!doctype html><html></html>")
  await win.loadFile(shell)
  let ready=0
  for (const [name,version] of list) for (const kind of ["cat","human"]){
    const url=pathToFileURL(resolve(file,"..",version,kind+".png")).href
    try{
      const frames=await js(`(async()=>{
        const {prepareSet}=await import(${JSON.stringify(src)})
        const canvas=await prepareSet(${JSON.stringify(url)},${kind==="cat"})
        const ctx=canvas.getContext("2d",{willReadFrequently:true})
        return Array.from({length:16},(_,i)=>{
          const pixels=ctx.getImageData(i%4*288,Math.floor(i/4)*272,288,272).data
          let visible=0
          for(let j=3;j<pixels.length;j+=4)if(pixels[j]>68)visible++
          return visible
        })
      })()`)
      assert(Math.min(...frames)>1000)
      ready++
    }catch(e){console.error(name,kind,e.message)}
  }
  console.log("PASS offline gallery",count,"pairs, rendered",ready,"sheets,",ready*16,"frames",shot.getSize())
  assert.equal(ready,count*2)
  app.exit(0)
}).catch(e=>{console.error(e);app.exit(1)})
