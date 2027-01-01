/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict")
const { setTimeout: wait } = require("node:timers/promises")

// Real pointer events in the hidden Electron window, with a separate test profile.
exports.check = async (pet, read, until, shot) => {
  const team = "[s,...s.school.members]"
  const arg = process.argv.find(a=>/^--(local-fish|bay-team)=/.test(a))
  const live=arg.startsWith("--bay-team=")
  const ids = arg.split("=")[1].split(",")
  await until(() => read((live?"s.school.linked && !s.school.localVisit":"s.school.localVisit")+" && s.school.members.length===2"))
  assert.deepEqual(await read(team + ".map(p=>p.pet.id)"), ids)
  await read("s.close(),s.school.encounterAfter=chat.next=chat.nextLook=Date.now()+120000")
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
    assert.deepEqual(await read("s.school.lines.map(line=>line[0])"),[ids[1],ids[2],ids[0]])
    await read("s.school.end()")
    console.log("PASS real team path: actor-specific status, private logs, model revisions, forum and school turns (fixture API)")
  }
  for(const form of ["cat","sailor","whale"]){
    const images = []
    for(const i of [0,1,2]){
      await click(i ? "[data-test-member='"+(i-1)+"']" : "#buddy")
      await until(() => read("s.message?.kind==='forms' && s.panelActor==="+team+"["+i+"]"))
      assert.equal(await read("s.panel.querySelectorAll('.form').length"),3)
      assert(await read("!!s.panelActor.style.catAtlas && !!s.panelActor.style.design.atlas && !!s.panelActor.style.avatarRig"))
      const selector = '[data-id="school.form.'+form+'"]'
      images.push(await read("document.querySelector("+JSON.stringify(selector)+").querySelector('canvas').toDataURL()"))
      if(form==="cat")await shot("picker-"+i)
      await click(selector)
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
        await click(i?'[data-id="school.details"]':'[data-id="deck"]')
        await until(()=>read("s.opened==="+JSON.stringify(i?"mate":"deck")))
        if(!i){
          await click('[data-id="acts"]')
          await until(()=>read("s.opened==='acts'"))
        }
        await click(i===0?'[data-id="yarn"]':i===1?'[data-id="school.play"]':'[data-id="school.act.wand"]')
        await until(()=>read("!s.opened && !!"+team+"["+i+"].clip?.manual"))
        await wait(680)
        assert(await read(team+"["+i+"].clip?.act==="+JSON.stringify(i===2?"wand":"yarn")))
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
    console.log("PASS",form,"3 distinct previews, independent left clicks, saved forms")
  }
}
