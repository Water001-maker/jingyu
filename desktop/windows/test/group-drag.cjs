/* eslint-disable @typescript-eslint/no-require-imports */
const assert=require("node:assert/strict")
const {setTimeout:wait}=require("node:timers/promises")
const {readFileSync,writeFileSync}=require("node:fs")
const {join}=require("node:path")

// Send pointer input only to this test window, and sample the composited
// Electron page in desktop coordinates. Never move or capture the user's cursor.
exports.check=async function(pet,read,until,output){
  const area=await read("({x:s.area.x,y:s.area.y,width:s.area.width,height:s.area.height})")
  const {width,height}=area
  const cx=Math.floor(width/2),cy=Math.floor(height/2)
  const gap=Math.min(205,Math.floor(width/4))
  const points=[[cx,cy],[cx-gap,cy],[cx+gap,cy]]
  const js=code=>read("(()=>{"+code+"})()")
  const fish=n=>"data:image/svg+xml;base64,"+readFileSync(join(__dirname,"../../../public/buddy"+n+".svg")).toString("base64")
  await js(`
    s.close();s.stop();s.reader=s.quiet=false
    s.school.visitCats([{id:"guest5",name:"A",fishSrc:"${fish(1)}"},{id:"guest6",name:"B",fishSrc:"${fish(3)}"}])
    chat.next=chat.nextLook=s.school.encounterAfter=s.nextRoam=s.firstOffer=s.nextAct=Date.now()+360000
    for(const p of [s,...s.school.members])p.style.form="whale"
  `)
  await read("(async()=>{const image=new Image();image.src="+JSON.stringify(fish(2))+";await image.decode();s.style.avatarRig=(await import('./art.mjs')).rig(image);return true})()")
  await until(()=>read("s.school.members.every(m=>m.style.avatarRig)"))
  const group="[s,...s.school.members]"
  const coords=()=>read(group+".map(p=>[Math.round(p.x),Math.round(p.y)])")
  const input=(type,x,y)=>{
    const box=pet.getBounds()
    pet.webContents.sendInputEvent({type,x:Math.round(x+area.x-box.x),y:Math.round(y+area.y-box.y),
      button:"left",clickCount:1,modifiers:type==="mouseMove"?["leftButtonDown"]:[]})
  }
  const shots=[]
  const capture=async index=>{
    const box=pet.getBounds()
    const [x,y]=points[index]
    const rect={x:x+area.x-box.x-60,y:y+area.y-box.y-48,width:120,height:96}
    const frame=await pet.webContents.capturePage(rect,{stayHidden:true}).catch(e=>{console.error({index,box,rect});throw e})
    assert(!frame.isEmpty(),"missing capture for "+index)
    const bitmap=frame.toBitmap()
    let n=0,mx=0,my=0
    const w=frame.getSize().width
    for(let k=0;k<bitmap.length;k+=4)if(bitmap[k+3]>100){
      n++;mx+=(k/4)%w;my+=Math.floor(k/4/w)
    }
    if(shots.length<6)shots.push(frame.toPNG())
    assert(n>500,"empty pet "+index+" "+n)
    return {n,x:mx/n,y:my/n,bitmap}
  }
  for(let i=0;i<3;i++){
    await js(`
      s.close();s.stop();s.school.end();
      ${group}.forEach((p,k)=>{
        [p.x,p.y]=${JSON.stringify(points)}[k]
        p.route=p.slide=p.clip=null
        p.next=p.nextAct=Date.now()+360000
      })
      s.school.holdUntil=Date.now()+360000
      s.school.frame(Date.now())
      s.hit()
    `)
    await until(async()=>{
      // A hidden Chromium page may not paint between fixture teleports.
      await pet.webContents.capturePage(undefined,{stayHidden:true})
      return read("[s.school.members[0].el.offsetLeft,s.school.members[1].el.offsetLeft].join()=== '"+[cx-gap-55,cx+gap-55].join()+"' && document.getElementById('buddy').offsetLeft==="+(cx-66))
    })
    await wait(70)
    const [x,y]=points[i]
    const fixed=[0,1,2].filter(n=>n!==i)
    input("mouseDown",x,y)
    await until(()=>read(i===0?"!!s.drag":"s.school.drag?.m===s.school.members["+(i-1)+"]"))
    await wait(60)
    const base=await Promise.all(fixed.map(capture))
    const bounds=new Set()
    let maxDrift=0,changes=0,moved=0
    const dy=Math.min(255,cy-90)
    input("mouseMove",x,y-35)
    await wait(140)
    for(let frame=0;frame<36;frame++){
      const targetX=frame%2?width-100:100
      const targetY=cy+(frame%4<2?-dy:dy)
      input("mouseMove",targetX,targetY)
      await wait(20)
      bounds.add(JSON.stringify(pet.getBounds()))
      const positions=await coords()
      if(Math.abs(positions[i][0]-targetX)<3)moved++
      for(const [j,k] of fixed.entries()){
        assert.deepEqual(positions[k],points[k])
        const before=base[j],current=await capture(k)
        const drift=Math.hypot(before.x-current.x,before.y-current.y)
        maxDrift=Math.max(drift,maxDrift)
        if(!current.bitmap.equals(before.bitmap))changes++
      }
    }
    if(process.env.PET_DRAG_CANCEL){
      const target=i===0?"document.getElementById('buddy')":"s.school.members["+(i-1)+"].el"
      await read(target+".dispatchEvent(new PointerEvent('pointercancel',{pointerId:1,bubbles:true}))")
      assert(await read("!s.school.drag&&!s.drag"))
    }
    input("mouseUp",width-100,cy+dy)
    await until(()=>read("!s.school.drag&&!s.drag"))
    await wait(220)
    assert(await read("s.message?.kind!=='forms'"),"drag must not open the form picker")
    const after=pet.getBounds()
    const stats={drag:i,bystanderFrames:72,moved,bounds:bounds.size,maxDrift,changes}
    console.log(JSON.stringify(stats))
    assert(moved>=20,"drag did not follow input")
    assert.equal(bounds.size,1)
    assert.equal(changes,0)
    assert(after.width<width||after.height<height)
  }
  for(const [i,b] of shots.entries())writeFileSync(join(output,"stationary-"+i+".png"),b)
}
