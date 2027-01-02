/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict")
const { setTimeout: wait } = require("node:timers/promises")

// Real pointer events in the hidden Electron window, with a separate test profile.
exports.check = async (pet, read, until, shot, activity) => {
  const team = "[s,...s.school.members]"
  const arg = process.argv.find(a=>/^--(local-fish|bay-team)=/.test(a))
  const live=arg.startsWith("--bay-team=")
  const ids = arg.split("=")[1].split(",")
  await until(() => read((live?"s.school.linked && !s.school.localVisit":"s.school.localVisit")+" && s.school.members.length===2"))
  assert.deepEqual(await read(team + ".map(p=>p.pet.id)"), ids)
  await read("s.close(),s.school.encounterAfter=chat.next=chat.nextLook=Date.now()+120000")
  if (live && process.env.PET_CHECK_AUTO) return checkAuto(read,until,ids,activity)
  const click = async selector => {
    await until(() => read("innerWidth===s.view.width && innerHeight===s.view.height"))
    const point = await read(`(()=>{
      const el=document.querySelector(${JSON.stringify(selector)})
      const r=el.getBoundingClientRect()
      const x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2)
      return {x,y,hit:el.contains(document.elementFromPoint(x,y))}
    })()`)
    assert(point.hit, selector)
    for(const type of ["mouseDown","mouseUp"])
      pet.webContents.sendInputEvent({ type, x:point.x, y:point.y, button:"left", clickCount:1 })
    await wait(70)
  }
  const expected = ["whale","whale","whale"]
  await read("s.school.members.forEach((m,k)=>m.el.dataset.testMember=k)")
  if(live){
    for(const i of [0,1,2]){
      await click(i ? "[data-test-member='"+(i-1)+"']" : "#buddy")
      await until(()=>read("s.message?.kind==='forms' && s.panelActor==="+team+"["+i+"]"))
      assert(await read("s.panel.innerText.includes(s.panelActor.pet.status)"))
      await shot("team-picker-"+i)
      await click('[data-id="school.direct"]')
      await until(()=>read("s.opened==='chat'"))
      assert(await read("s.panelActor==="+team+"["+i+"] && s.currentChat.log.length===0"))
      await read("s.currentChat.draft='独立私聊"+i+"',s.currentChat.send()")
      assert.equal(await read("s.currentChat.log.at(-1).text"),"reply-"+ids[i])
      await read("s.close()")
    }
    assert.deepEqual(await read(team+".map(p=>p.chat.log.at(-1).text)"),ids.map(id=>"reply-"+id))
    await read("action('school.forum')")
    assert.equal(await read("s.panel.querySelectorAll('.post-link').length"),3)
    await shot("team-forum")
    await read("s.close()")
    assert(await read("s.school.start(s.school.members[0].pet.id)"))
    await until(()=>read("s.school.lines[1]?.[1]?.endsWith('turn1')"))
    assert.deepEqual(await read("s.school.round.team"),[ids[1],ids[2],ids[0]])
    await read("s.school.end()")
    await read("action('menu')")
    await click('[data-id="school"]')
    await click('[data-id="school.visible.0"]')
    await until(()=>read("s.school.visibleMembers.length===1 && s.school.members[0].el.hidden"))
    await shot("visibility")
    await click('[data-id="school.visible.0"]')
    await until(()=>read("s.school.visibleMembers.length===2 && !s.school.members[0].el.hidden"))
    await click('[data-id="back"]')
    await click('[data-id="school.auto"]')
    await until(()=>read("s.school.automatic && s.opened==='menu'"))
    await click('[data-id="school.auto"]')
    await until(()=>read("!s.school.automatic"))
    await click('[data-id="close"]')
    console.log("PASS hide, show, return and automatic chat toggle")
    console.log("PASS real team path: actor-specific status, private logs, model revisions, forum and school turns (fixture API)")
  }
  for(const form of ["cat","sailor","whale"]){
    const images = []
    for(const i of [0,1,2]){
      await click(i ? "[data-test-member='"+(i-1)+"']" : "#buddy")
      await until(() => read("s.message?.kind==='forms' && s.panelActor==="+team+"["+i+"]"))
      assert.deepEqual(await read("Array.from(s.panel.querySelectorAll('footer button'),el=>el.innerText)"),["聊一聊","论坛动态","更多互动"])
      assert.equal(await read("s.panel.querySelectorAll('.form').length"),0)
      await click('[data-id="school.details"]')
      await until(()=>read("s.opened==='menu'"))
      assert.equal(await read("s.panel.querySelectorAll('.form').length"),3)
      assert(await read("!!s.panelActor.style.catAtlas && !!s.panelActor.style.design.atlas && !!s.panelActor.style.avatarRig"))
      const selector = '[data-id="school.form.'+form+'"]'
      images.push(await read("document.querySelector("+JSON.stringify(selector)+").querySelector('canvas').toDataURL()"))
      if(form==="cat")await shot("picker-"+i)
      await click(selector)
      await until(()=>read("s.panelActor.style.form==="+JSON.stringify(form)))
      await click('[data-id="wardrobe"]')
      await until(()=>read("['closet','wardrobe'].includes(s.opened)"))
      if(live){
        assert.equal(await read("s.panelActor.atelier.state.id"),ids[i])
        if(form==="cat"){
          await until(()=>read("!s.panelActor.atelier.state.loading"))
          await shot("wardrobe-"+i)
          await click('[data-id="variant.2"]')
          await until(()=>read("s.panelActor.style.variants.cat===2"))
          await click('[data-id="variant.0"],[data-id^="studio.wearCat."]')
          await until(()=>read("!s.panelActor.style.variants.cat && !s.panelActor.atelier.state.busy"))
        }
      }
      await click('[data-id="back"]')
      await until(()=>read("s.opened==='menu' && s.panelActor==="+team+"["+i+"]"))
      await click('[data-id="acts"]')
      await click('[data-id="back"]')
      await until(()=>read("s.opened==='menu' && s.panelActor==="+team+"["+i+"]"))
      await click('[data-id="close"]')
      await until(() => read("!s.opened"))
      expected[i]=form
      assert.deepEqual(await read(team+".map(p=>p.style.form)"),expected)
      assert.equal(await read("JSON.parse(localStorage.getItem("+ (i ? "s.school.formKey(s.school.members["+(i-1)+"])" : "'form.'+s.pet.id") + ")).form"),form)
      await wait(80)
    }
    assert.equal(new Set(images).size,3)
    await shot("independent-"+form)
    if (form === "cat") {
      const statuses = await read(team+".map(p=>p.pet.status)")
      await read(team+".forEach(p=>{p.pet.status='在家睡觉';p.recent=p.clip=p.route=null})")
      await shot("sleep-initial")
      await wait(450)
      // Compare the body only. The sleep glyphs above it keep floating.
      const frame = i => read("(()=>{const c=("+team+"["+i+"].el||document.querySelector('#buddy')).querySelector('canvas');return Array.from(c.getContext('2d').getImageData(c.width/2-92,c.height/2-48,184,130).data).filter((_,i)=>i%4===3).map(a=>a>110?1:0).join('')})()")
      for (const i of [0,1,2]) {
        const before = await frame(i)
        await click(i ? "[data-test-member='"+(i-1)+"']" : "#buddy")
        await until(()=>read("s.opened==='bubble' && !!"+team+"["+i+"].recent"))
        await shot("sleep-tap-"+i)
        const delta = image => [...image].filter((a,j)=>before[j]!==a).length / image.length
        const change=delta(await frame(i))
        console.log("tap",i,change,await read("Date.now()-"+team+"["+i+"].recent?.start"))
        assert(change > 0.05, "sleeping actor "+i+" did not respond")
        assert.deepEqual(await read(team+".map(p=>!!p.recent)"),[0,1,2].map(k=>k===i))
        assert(await read(team+".every(p=>p.pet.status==='在家睡觉')"))
        await read("s.close()")
        await until(()=>read("!"+team+"["+i+"].recent"))
        await wait(320)
        await shot("sleep-again-"+i)
        const drift = delta(await frame(i))
        assert(drift < 0.025, "silhouette change "+drift+" "+ "actor "+i+" did not resume its sleeping pose")
      }
      for(const i of [0,1,2]){
        await click(i ? "[data-test-member='"+(i-1)+"']" : "#buddy")
        await until(()=>read("s.opened==='bubble' && s.panelActor==="+team+"["+i+"]"))
        await click('[data-id="school.details"]')
        await until(()=>read("s.opened==='menu'"))
        await click('[data-id="acts"]')
        await until(()=>read("s.opened==='acts'"))
        const last=await read(team+"["+i+"].lastAct")
        await click(i===0?'[data-id="yarn"]':i===1?'[data-id="school.play"]':'[data-id="wand"]')
        await until(()=>read("!s.opened && !!"+team+"["+i+"].clip?.manual"))
        await wait(680)
        assert(await read(team+"["+i+"].clip?.act==="+JSON.stringify(i===2 || (i===1 && last==="yarn")?"wand":"yarn")))
        assert.deepEqual(await read(team+".map(p=>!!p.clip?.manual)"),[0,1,2].map(k=>k===i),await read("JSON.stringify([s.opened,s.message?.kind,s.reduced,s.clip,s.asleep])"))
        assert(await read(team+".every(p=>p.pet.status==='在家睡觉')"))
        await shot("sleep-play-"+i)
        await until(()=>read("!"+team+"["+i+"].clip"))
      }
      await read("action('school')")
      await until(()=>read("!!s.panel.querySelector('[data-id=\"school.gather\"]')"))
      await click('[data-id="school.gather"]')
      await until(()=>read("s.school.pair?.invited && !s.school.toy.hidden"))
      assert(await read(team+".every(p=>s.school.playingTogether(p)&&p.pet.status==='在家睡觉')"))
      await shot("invited-asleep")
      await read("s.school.end()")
      console.log("PASS 3 individual manual actions from a sleeping state via real buttons")
      await read(team+".forEach((p,i)=>p.pet.status="+JSON.stringify(statuses)+"[i])")
      console.log("PASS 3 independent wake, touch, settle and sleep cycles")
    }
    if(live){
      await click("[data-test-member='1']")
      await click('[data-id="school.details"]')
      await click('[data-id="games"]')
      await shot("games-"+form)
      await click('[data-id="chance"]')
      await click('[data-id="find.0"]')
      await until(()=>read("!!s.prize && !!s.school.members[1].clip?.manual && !s.clip?.manual"))
      await shot("gift-"+form)
      await read("s.close(),s.school.members[1].clip=null")
      await click("[data-test-member='1']")
      await click('[data-id="school.details"]')
      await click('[data-id="games"]')
      await click('[data-id="run"]')
      await until(()=>read("stage.game?.kind==='run' && stage.actor===s.school.members[1]"))
      await read("stage.end(true)")
      await until(()=>read("!s.playing && stage.actor===null && !s.school.members[1].el.hidden"))
    }
    console.log("PASS",form,"3 distinct previews, independent left clicks, saved forms")
  }
  if(live) await checkAuto(read,until,ids)
}

async function checkAuto(read,until,ids,activity){
  await read(`(()=>{
    s.close();s.stop()
    s.presented=s.pet.returned?.at
    chat.next=chat.nextLook=Date.now()+90000
    const g=s.school
    g.end()
    for(const p of [s,...g.members]){
      p.style.form="cat"
      p.recent=p.clip=p.slide=p.route=null
      p.pet.status="在家休息"
      p.next=p.nextAct=Date.now()+60000
    }
    if(!g.automatic) action("school.auto")
    s.close()
    g.holdUntil=g.next=0
    s.screenMode="front"
    g.readPage=async()=>({keys:["coffee"],mark:"LOCAL_ONLY"})
    g.encounterAfter=Date.now()+60000
    s.quiet=true
    g.frame(Date.now())
    return true
  })()`)
  assert(await read("s.school.automatic && !s.school.pair && !s.school.speaking"))
  if(activity && process.env.PET_CHECK_AUTO==="natural"){
    activity.sample("game")
    await until(()=>read("s.hidden"))
    await read("s.quiet=false")
    await wait(2400)
    assert(await read("!s.school.pair && !s.school.speaking"))
    activity.sample("office")
    await until(()=>read("!s.hidden"))
    const start=Date.now(),xmin=[Infinity,Infinity,Infinity],xmax=[0,0,0],pairs=new Set()
    await read("s.pin=false,s.nextRoam=0,s.school.encounterAfter=Date.now()+8000,s.school.members.forEach(m=>m.next=0)")
    while(Date.now()-start<90000){
      const [xs,duo]=await read("[[s,...s.school.members].map(p=>p.x),s.school.pair && !s.school.pair.middle && [s.school.pair.left,s.school.pair.right].map(p=>p.pet.id).sort().join(',')]")
      xs.forEach((x,i)=>{xmin[i]=Math.min(xmin[i],x);xmax[i]=Math.max(xmax[i],x)})
      if(duo)pairs.add(duo)
      const spans=xmax.map((x,i)=>Math.round(x-xmin[i]))
      if(pairs.size>=2 && spans.every(x=>x>320)){
        console.log("PASS natural travel after game, spans",spans,"distinct pairs",pairs.size)
        return
      }
      await wait(160)
    }
    throw Error("Automatic play did not resume twice")
  }
  await read("s.quiet=false")
  const openers=[]
  for(let i=0;i<2;i++){
    await until(()=>read("!s.school.pair && s.school.round?.scene==='page' && s.school.lines[1]?.[1]?.endsWith('turn1')"))
    const speakers=await read("s.school.round.team")
    assert.deepEqual([...speakers].sort(),[...ids].sort())
    openers.push(speakers[0])
    await read("s.school.at=1")
    await until(()=>read("s.school.lines[1]?.[1]?.endsWith('turn2')"))
    await read("s.school.at=1")
    await until(()=>read("s.school.lines.length===1 && s.school.at>1"))
    await read("s.school.at=1")
    await until(()=>read("!s.school.speaking"))
    assert(await read("!s.school.pair && s.school.next-Date.now()>10000 && s.school.next-Date.now()<=15000"))
    if(!i) {
      await read("s.school.next=0,s.school.frame(Date.now())")
      await until(()=>read("s.school.pageStatus==='等待页面更新' && !s.school.speaking"))
      await read("s.school.readPage=async()=>({keys:['film'],mark:'LOCAL_ONLY_2'}),s.school.next=0")
    }
  }
  assert.notEqual(openers[0],openers[1])
  await read(`(()=>{
    s.stop()
    const g=s.school
    s.x=120
    const [a,b]=g.members
    a.x=650;b.x=805;a.y=b.y=s.y
    s.swimTo({x:420,y:s.y},3,"roam")
    g.encounterAfter=g.holdUntil=0
    a.route={start:Date.now(),x:a.x,y:a.y,target:820,targetY:a.y}
    g.frame(Date.now())
  })()`)
  assert(await read("s.school.pair && !s.school.pair.middle && !s.school.inPair(s) && s.trip?.kind==='roam'"))
  console.log("PASS quiet, two page topics, rotating opener, two peers play while primary walks")
}
