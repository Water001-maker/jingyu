/* eslint-disable @typescript-eslint/no-require-imports */
const { spawn } = require("node:child_process")
const { once } = require("node:events")
const { join } = require("node:path")
const { writeFileSync } = require("node:fs")
const { setTimeout: wait } = require("node:timers/promises")
const assert = require("node:assert/strict")

// Sample the hidden renderer and its compositor independently. Encoded duplicate
// frames are never counted towards the measured frame rate.
exports.check = async (pet, read, until, output) => {
  const wc = pet.webContents
  wc.setFrameRate(60)
  const demo = process.argv.includes("--bay-team=qa-a,qa-b,qa-c")
  const edge = process.env.PET_QA_EDGE === "1"
  await until(()=>read("s.school.linked && s.school.members.length===2 && s.chat.model.revision && [s,...s.school.members].every(p=>!p.atelier.state.loading)"))
  await read(`(async()=>{
    s.close(); s.stop(); s.reader=s.quiet=false
    document.documentElement.style.setProperty("background","#1b1e26","important")
    const g=s.school, later=Date.now()+90000, actors=[s,...g.members]
    g.end()
    const {previewCat}=await import("./kitten.mjs")
    const x=${edge} ? s.area.width-90 : Math.floor(s.area.width/2)
    actors.forEach((p,i)=>{
      if(${demo})p.style.catAtlas=previewCat(i)
      p.style.form="cat"
      p.x=x+(${edge} ? [0,-420,-210] : [0,-230,230])[i]
      p.y=${edge} ? 96 : Math.floor(s.area.height/2)
      p.next=p.nextAct=later;p.clip=p.route=p.recent=null
    })
    if(actors.some(p=>!p.style.catAtlas) || new Set(actors.map(p=>p.style.catAtlas.toDataURL())).size!==3)
      throw Error("Expected three different cat sheets")
    if(!g.automatic)action("school.auto")
    s.close()
    s.nextRoam=chat.next=chat.nextLook=g.encounterAfter=later
    g.holdUntil=g.next=0
    s.screenMode="front"
    g.readPage=async()=>({keys:["kitten"],mark:"LOCAL_ONLY"})
    if(!g.gather(true))throw Error("cannot gather for animation check")
    const log=window.audit={frames:[],speech:[],stages:[],clipped:0,overlap:0}
    function sample(){
      const pair=g.pair, b=g.bubble, toy=g.toy
      if(!pair && log.frames.length)return
      requestAnimationFrame(sample)
      if(!pair || Date.now()<pair.start)return
      const time=Date.now()-pair.start
      if(pair.stage && !log.stages.includes(pair.stage))log.stages.push(pair.stage)
      if(g.at && !b.hidden && !log.speech.includes(b.firstChild.textContent))log.speech.push(b.firstChild.textContent)
      if(!toy.hidden){
        const rect=toy.getBoundingClientRect()
        if(rect.x<0 || rect.y<0 || rect.right>innerWidth || rect.bottom>innerHeight)log.clipped++
      }
      if(!b.hidden){
        const r=b.getBoundingClientRect()
        if(r.x<0 || r.y<0 || r.right>innerWidth || r.bottom>innerHeight)log.clipped++
        if(!toy.hidden && Number(toy.style.opacity)>.2){
          const a=toy.getBoundingClientRect()
          if(a.bottom>r.top && a.top<r.bottom && a.right>r.left && a.left<r.right)log.overlap++
        }
      }
      log.frames.push([time,...actors.map(p=>[p.x-s.view.x,p.y-s.view.y])])
    }
    requestAnimationFrame(sample)
  })()`)
  await until(()=>read("!!s.school.pair?.middle"))
  const info = await read("({...s.school.pair.bounds,start:s.school.pair.start,names:s.school.pets.map(p=>p.name)})")
  const { width, height, start } = info
  const file = name => join(output, (demo?"sample-":"")+(edge?"edge-":"")+"cats"+name)
  const encode=process.env.PET_RECORD_PLAY!=="metrics"
  const encoder=encode && spawn(process.env.PET_RECORD_PLAY,["-y","-loglevel","error","-f","rawvideo","-pix_fmt","bgra",
    "-s",width+"x"+height,"-r","60","-i","pipe:0","-an","-vf","pad=ceil(iw/2)*2:ceil(ih/2)*2",
    "-c:v","libx264","-crf","15","-preset","veryfast","-pix_fmt","yuv420p","-movflags","+faststart",file(".mp4")],
    {windowsHide:true,stdio:["pipe","ignore","inherit"]})
  const done = encode && once(encoder,"close")
  let prev, frames=0, last=0, resized=0
  const gaps=[], paints=[], snapshots=[], shots=[600,2980,8800,13050,15300,16800]
  // Store one foreground sample per 4x4 block, not hundreds of raw frames.
  const cols=Math.ceil(width/4)
  const paint = (_,dirty,image)=>{
    const t=Date.now()-start
    if (t<0 || t>=17000) return
    const size=image.getSize()
    if (size.width!==width || size.height!==height) { resized++;return }
    const data=image.toBitmap()
    const mask=Buffer.alloc(cols*Math.ceil(height/4))
    let j=0
    for(let y=0;y<height;y+=4)for(let x=0;x<width;x+=4){
      const k=(y*width+x)*4
      mask[j++]=Number(Math.abs(data[k]-38)+Math.abs(data[k+1]-30)+Math.abs(data[k+2]-27)>55)
    }
    paints.push([t,mask])
    gaps.push(t-last);last=t
    if(t>=shots[0])snapshots.push([shots.shift(),image])
    if(!encode)return
    const index=Math.floor(t*60/1000)
    if(index<frames)return
    while(frames<index){encoder.stdin.write(prev||data);frames++}
    encoder.stdin.write(data);frames++;prev=data
  }
  wc.on("paint",paint)
  await wait(Math.max(0,start+17100-Date.now()))
  wc.off("paint",paint)
  if(encode){
    while(prev && frames<1020){encoder.stdin.write(prev);frames++}
    encoder.stdin.end()
    assert.equal((await done)[0],0)
  }
  const {frames:poses, ...audit}=await read("window.audit")
  for(const [time,image] of snapshots)writeFileSync(file("-"+time+".png"),image.toPNG())
  let cursor=0, missing=0, maxStep=0
  for(const [t,mask] of paints){
    while(cursor+1<poses.length && poses[cursor+1][0]<=t)cursor++
    for(const [x,y] of poses[cursor].slice(1)){
      let ink=0
      for(let r=Math.floor(y/4)-11;r<=y/4+11;r++)
        for(let c=Math.floor(x/4)-8;c<=x/4+8;c++) ink+=mask[r*cols+c]||0
      if(ink<30)missing++
    }
  }
  for(let i=1;i<poses.length;i++)for(let j=1;j<=3;j++){
    const [x,y]=poses[i][j], [a,b]=poses[i-1][j]
    const dt=Math.max(16,poses[i][0]-poses[i-1][0])
    maxStep=Math.max(maxStep,Math.hypot(x-a,y-b)*16/dt)
  }
  gaps.push(17000-last)
  const maxAt=paints[gaps.indexOf(Math.max(...gaps))]?.[0] ?? 17000
  const animationGap=Math.max(...poses.map(([t],i)=>t-(poses[i-1]?.[0]??0)))
  gaps.sort((a,b)=>a-b)
  const report={...audit, samples:paints.length, p95:gaps[Math.floor(gaps.length*.95)], maxGap:gaps.at(-1),
    maxAt,animationGap,resized,missing,maxStep:+maxStep.toFixed(2),demo,edge}
  const checks={
    cadence:report.samples>=765 && report.p95<=34 && report.maxGap<=100 && animationGap<=100,
    stable:!resized && !missing && maxStep<8,
    dialogue: audit.speech.length===3 && info.names.every(n=>audit.speech.includes(n)),
    readable:!audit.clipped && !audit.overlap,
    timeline:["yarn","nuzzle","hiss","split"].every((v,i)=>audit.stages[i]===v) && poses.at(-1)[0]>=16900,
  }
  writeFileSync(file(".json"),JSON.stringify({report,checks},null,2))
  console.log(JSON.stringify({report,checks}))
  assert(Object.values(checks).every(Boolean),"Failed checks: "+Object.keys(checks).filter(k=>!checks[k]).join())
}
