const assert = require("node:assert/strict")
const {setTimeout:wait}=require("node:timers/promises")

exports.check=async(pet,read,until,shot)=>{
  const key=async()=>{
    for(const type of ["keyDown","keyUp"])pet.webContents.sendInputEvent({type,keyCode:"Space"})
    await wait(30)
  }
  const click=async()=>{
    const point=await read(`(()=>{
      const r=document.querySelector("#field").getBoundingClientRect()
      return {x:Math.floor(r.x+r.width*.38), y:Math.floor(r.y+r.height*.5)}
    })()`)
    for(const type of ["mouseDown","mouseUp"])
      pet.webContents.sendInputEvent({type,...point,button:"left",clickCount:1})
    await wait(35)
  }
  for(const form of ["cat","whale","sailor"]){
    for(const game of ["run","dive","baseball"]){
      await read("action('form."+form+"')")
      await read("action('"+game+"')")
      await read("stage.entry=0,stage.update(0)")
      await until(()=>read("stage.direct && innerWidth===s.view.width"))
      assert(await read("document.querySelector('#controls').hidden && s.style.form==='"+form+"'"))
      await key()
      await until(()=>read("stage.game.phase!=='ready'"))
      if(game==="run"){
        assert.equal(await read("stage.game.jumps"),1)
        await read('document.dispatchEvent(new KeyboardEvent("keydown",{code:"Space",repeat:true}))')
        assert.equal(await read("stage.game.jumps"),1)
        await click()
        assert.equal(await read("stage.game.jumps"),2)
      }else if(game==="dive"){
        await until(()=>read("stage.game.vy<0"))
        await click()
        assert(await read("stage.game.vy>0"))
      }else{
        await click()
        assert.equal(await read("stage.game.phase"),"result")
      }
      const frames=new Set()
      for(let i=0;i<7;i++){
        await read("new Promise(r=>requestAnimationFrame(()=>r(true)))")
        frames.add(await read("document.querySelector('#buddy canvas').toDataURL()"))
        await wait(34)
      }
      if(frames.size<3)await shot("debug-"+form+"-"+game)
      assert(frames.size>=3,form+" "+game+" needs movement")
      if(game!=="baseball")await shot("direct-"+form+"-"+game)
      if (game==="run") {
        await read("stage.game.crabs=[{x:8000},{x:8400}],stage.game.y=130,stage.game.vy=0,stage.game.landing=0")
        await wait(100)
        assert.equal(await read("stage.game.stride.strength"),0)
        await shot("walk-"+form)
        await read("stage.game.score=80")
        await wait(65)
        const middle=await read("stage.game.stride.strength")
        assert(middle>=0 && middle<1)
        await until(()=>read("stage.game.stride.strength===1"))
        await shot("sprint-"+form)
      }
      await read("action('pause')")
      const state=await read("JSON.stringify(stage.game)")
      await key()
      await click()
      assert.equal(await read("JSON.stringify(stage.game)"),state)
      assert(await read("!stage.direct && !document.querySelector('#field').classList.contains('tap')"))
      await read("action('end')")
      console.log("PASS",form,game,frames.size,"distinct frames, key, click, pause")
    }
  }
}
