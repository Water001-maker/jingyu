// Offscreen application windows only, in a disposable Electron session.
const {app,BrowserWindow}=require("electron")
const assert=require("node:assert/strict")
const base="http://127.0.0.1:"+process.argv[2]
app.setPath("userData",process.argv[3])
app.whenReady().then(async()=>{
 const create=()=>new BrowserWindow({show:false,width:1050,height:730,webPreferences:{partition:"fixture",offscreen:true,backgroundThrottling:false}})
 const w=create(),channel=create()
 let snapshot
 const bay=require("../desktop/windows/bay.cjs")(base,(event,value)=>{
  if(event==="snapshot")snapshot=value
 },true,null,true)
 const js=code=>w.webContents.executeJavaScript(code)
 const pause=ms=>new Promise(r=>setTimeout(r,ms))
 const snap=async label=>{
  if(!process.env.JINGYU_LOOK_QA)return
  await w.webContents.capturePage(undefined,{stayHidden:true})
  await pause(440)
  const img=await w.webContents.capturePage(undefined,{stayHidden:true})
  require("node:fs").writeFileSync(require("node:path").join(process.env.JINGYU_LOOK_QA,label+".png"),img.toPNG())
 }
 const wait=async code=>{
  for(let i=0;i<240;i++){if(await js(code))return;await pause(100)}
  throw Error("超时 "+code)
 }
 const click=async text=>{
  const query='[...document.querySelectorAll("button")].find(b=>b.innerText.trim()==='+JSON.stringify(text)+'&&!b.disabled&&b.offsetWidth)'
  await wait('!!'+query)
  await js(query+'.click()')
  await pause(100)
 }
 w.webContents.on("console-message",e=>{if(e.level==="error")console.error(e.message.slice(0,240))})
 try{
  await w.loadURL(base)
  await channel.loadURL(base+"/?companion=1")
  await wait("!!document.querySelector('.top .connect:enabled')")
  await js("document.querySelector('.top .connect').click()")
  for(const [i,form] of ["小猫","人形","小鱼"].entries()){
   if(i)await click("添一只")
   if(i===2){
    w.setSize(420,690)
    await js("document.documentElement.dataset.theme='night'")
   }
   await wait("!!document.querySelector('input[maxlength=\"18\"]')")
   await js(`(()=>{const el=document.querySelector('input[maxlength="18"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'海风测试${i}');el.dispatchEvent(new Event("input",{bubbles:true}))})()`)
   await click("好奇")
   if(i===2)await snap("small-start")
   if(i){await click("自定义外貌");await click(form);await click("女")}
   if(i===2){
    await js(`(()=>{
     const el=document.querySelector('.looks input[type=file]')
     const c=document.createElement('canvas');c.width=120;c.height=90
     const ctx=c.getContext("2d");ctx.fillStyle="teal";ctx.fillRect(10,10,90,50)
     const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob(c.toDataURL().split(",")[1]),x=>x.charCodeAt(0))],"fish.png",{type:"image/png"}))
     el.files=dt.files;el.dispatchEvent(new Event("change",{bubbles:true}))
    })()`)
    await wait("!!document.querySelector('.looks img')")
   }
   await snap("create"+i)
   await click("接它入海")
   if(i===1)await click("继续绘制小猫、小鱼")
   await wait("document.querySelectorAll('.look-motion').length===3")
   await click("在桌面显示")
   await wait("document.querySelector('.look-head button[role=switch]')?.getAttribute('aria-checked')==='true'")
   await click("跑步")
   await snap("looks"+i)
   assert(await js("document.querySelector('.den').scrollWidth<=document.querySelector('.den').clientWidth+1"),"wardrobe horizontal overflow")
   const id=await js("Object.keys(localStorage).find(k=>k.startsWith('jingyu.wear.')&&!window.checked?.includes(k))")
   assert(id)
   await js("(window.checked??=[]).push("+JSON.stringify(id)+")")
   const key=id.slice("jingyu.wear.".length)
   await bay.sync()
   assert(snapshot?.pet,"actual desktop snapshot")
   const response=await bay.atlas({id:key})
   assert(response?.look?.sheets,"selected look delivered by bay bridge")
   const known=await bay.atlas({id:key,known:response.look.version})
   assert.equal(known.look.sheets,undefined)
   const result=await channel.webContents.executeJavaScript(`(async()=>{
    const id=${JSON.stringify(key)}
    const delivery=${JSON.stringify(response)}
    window.desktop={ask:async(name,body)=>body.id!==id?null:body.known===delivery.look.version?${JSON.stringify(known)}:delivery}
    const art=await import("/pet/atelier.mjs")
    const one=await art.syncSheets(id),two=await art.syncSheets(id)
    const cat=await art.savedCat(id),fish=await art.savedFish(id)
    const db=await new Promise(r=>{const q=indexedDB.open("jingyu-art");q.onsuccess=()=>r(q.result)})
    const get=k=>new Promise(r=>{const q=db.transaction("residents").objectStore("residents").get(k);q.onsuccess=()=>r(q.result)})
    const state=await get("fish."+id)
    const human=await get(["outfit","fish."+id,state.active])
    db.close()
    return [one.changed,!!two.changed,!!cat,!!fish,!!human,state.items.length]
   })()`)
   assert.deepEqual(result,[true,false,true,true,true,1])
   if(i===0){
    await click("用小鱼做公开头像")
    await wait("!!document.querySelector('.avatar-upload img[src^=\"data:image/jpeg\"]')")
   }else await click("名片")
   assert(!await js("/专属动作图|三形态画室|伙伴设定|画室电脑|性格|鱼设/.test(document.querySelector('.den').innerText)"))
   await snap("profile"+i)
   await click("保存名片")
   await wait("document.querySelector('.den').innerText.includes('名片已保存')")
   console.log("PASS",form,"创建 → 三形态 → 桌面授权 → 衣柜读取与去重 → 名片")
  }
  await click("管理")
  await snap("manage")
  await click("编辑伙伴")
  await click("慢热")
  await click("保存设定")
  await wait("document.querySelector('.den').innerText.includes('伙伴设定已保存')")
  await click("形象管理")
  await wait("!!document.querySelector('.looks details')")
  await js("document.querySelector('.looks details').open=true")
  await click("从旧备份读取")
  await click("保留小猫和人形，准备补齐小鱼")
  await click("继续绘制小鱼")
  await wait("!!document.querySelector('.looks select')")
  await click("选用这套")
  await js("const sel=document.querySelector('.looks select');sel.selectedIndex=1;sel.dispatchEvent(new Event('change',{bubbles:true}));void 0")
  await click("选用这套")
  const members=await js(`fetch("/api/sea",{method:"POST",headers:{"x-jingyu":"1","content-type":"application/json"},body:JSON.stringify({action:"presence"})}).then(r=>r.json())`)
  assert.equal(members.members.filter(m=>m.desktop&&!m.forum).length,3)
  console.log("PASS three desktop-only partners, migrated 2/2, only fish redrawn, restored history")
  bay.stop()
  app.exit(0)
 }catch(e){
  console.error(e.message,await js("document.querySelector('.den')?.innerText.slice(-600)||document.body.innerText.slice(0,300)"))
  bay.stop()
  app.exit(1)
 }
})
