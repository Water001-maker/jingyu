import { clamp } from "./games.mjs"

export const interests = { auto: "随性格", play: "玩耍", sea: "海边", trip: "旅行" }
// Pointer and pet positions are both relative to the display work area.
export function gaze(p, ui, time) {
  if (
    !(time - ui.moved < 2400) ||
    ui.pointer.x < 0 ||
    ui.pointer.x >= ui.area.width ||
    ui.pointer.y < 0 ||
    ui.pointer.y >= ui.area.height ||
    ui.opened ||
    ui.quiet ||
    ui.reduced ||
    ui.playing ||
    ui.drag ||
    ui.school?.drag
  )
    return
  const x = ui.pointer.x - p.x,
    y = ui.pointer.y - p.y,
    d = Math.hypot(x, y)
  const strength = clamp(1 - d / Math.max(780, ui.area.width * 0.65), 0.3, 1)
  const k = strength / Math.max(36, d)
  return { dx: x * k, dy: y * k }
}
export function follow(p, dx, dy, vy, moving, still) {
  p.dx = still ? 0 : (p.dx || 0) * 0.72 + dx * 0.28
  p.dy = still ? 0 : (p.dy || 0) * 0.72 + dy * 0.28
  if (!still && !moving && p.style.form !== "sailor" && Math.abs(dx) > 0.15) p.right = dx > 0
  const tilt = clamp(vy * 0.033 + p.dy * 0.26, -0.38, 0.38) * (p.right ? 1 : -1)
  p.angle = still ? 0 : (p.angle || 0) * 0.78 + tilt * 0.22
}

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
// Keep the drop point as the meeting place. Only clear overlapping silhouettes.
export function spaceApart(group, area) {
  const spots = []
  return group.map((p) => {
    const candidates = [{ x: p.x, y: p.y }]
    for (const q of spots) {
      for (const dx of [-138, 138, -276, 276])
        candidates.push({ x: clamp(q.x + dx, 68, area.width - 68), y: q.y })
      for (const dy of [-117, 117]) candidates.push({ x: q.x, y: clamp(q.y + dy, 66, area.height - 66) })
    }
    const clear = (v) => spots.every((q) => Math.abs(q.x - v.x) >= 125 || Math.abs(q.y - v.y) >= 106)
    const spot =
      candidates
        .filter(clear)
        .sort(
          (a, b) => distance(p, a) - distance(p, b) + 2 * (Math.abs(p.y - a.y) - Math.abs(p.y - b.y)),
        )[0] || candidates[0]
    spots.push(spot)
    return spot
  })
}

export function canPair(a, b) {
  return a.style.form === b?.style.form && ["cat", "sailor", "whale"].includes(a.style.form)
}
// One shared clock determines the toy position and both characters' contact frames.
export function pairMotion(pair, time) {
  const { left, right, start, form } = pair
  const age = time - start
  if (age < 0 || age >= (pair.middle ? 21600 : 9000)) return
  if (pair.middle && form !== "sailor") {
    // Return a short pass, then lob over the centre cat so it can turn in time.
    const steps = [left, pair.middle, left, right, pair.middle, right]
    const beat = age / 1200,
      i = Math.floor(beat) % steps.length,
      t = beat % 1
    const sender = steps[i],
      receiver = steps[(i + 1) % steps.length]
    const lob = sender !== pair.middle && receiver !== pair.middle
    const facing = sender.x < receiver.x ? 1 : -1
    const from = sender.x + facing * 48 * (sender.size || 0.9)
    const to = receiver.x - facing * 48 * (receiver.size || 0.9)
    const x = from + (to - from) * t
    const y = sender.y + 34 - 4 * t * (1 - t) * (lob ? 116 : 24)
    return { x, y, spin: (x - left.x) / 10, sender, receiver, t }
  }
  const mid = (left.x + right.x) / 2,
    floor = (left.y + right.y) / 2
  if (form === "sailor") {
    const cuddle = Math.min(1, age / 900, (9000 - age) / 900)
    return { x: mid, y: floor - 81 - 5 * Math.sin(age / 360), cuddle, spin: 0 }
  }
  const phase = (age / 900) % 2
  const t = phase < 1 ? phase : 2 - phase
  const from = left.x + 48 * (left.size || 0.9),
    to = right.x - 48 * (right.size || 0.9)
  const x = from + (to - from) * t
  const y = floor + 34 - 4 * t * (1 - t) * (12 + 8 * Math.abs(Math.sin(age / 1250)))
  return { x, y, spin: (x - from) / 10, phase }
}


// One clock drives the toy, the reactions and each companion's departure.
export function encounter(pair,time,area,pinned) {
  const t=time-pair.start
  if(t<0)return
  const {left,middle,right,form}=pair
  const cats=form==="cat",fish=form==="whale"
  const players=middle?[left,middle,right]:[left,right]
  const playEnd=cats?7200:fish?6300:5700
  const leave=cats?13600:playEnd
  const span=cats?2300:2600
  const step=(start,ms)=>{
    const u=clamp((t-start)/ms,0,1)
    return u*u*(3-2*u)
  }
  if(!pair.origin)pair.origin=players.map(p=>({x:p.x,y:p.y}))
  const centre=(pair.origin[0].x+pair.origin.at(-1).x)/2
  const edge=(area.width-144)/2
  const reach=Math.min(cats?415:330,edge)
  const anchor=clamp(centre,72+reach,area.width-72-reach)
  const close=cats?step(playEnd,1100)*(1-step(10300,880)):fish?step(2800,1200)*(1-step(5300,1000)):0
  const orbit=form==="sailor"?step(0,1050)*(1-step(4600,1100)):0
  const baseY=pair.origin.reduce((sum,p)=>sum+p.y,0)/players.length
  const fade=1-step(playEnd-500,500)
  const motion=t<playEnd?pairMotion(pair,time):null
  pair.stage=t>=leave+span?"done":t>=leave?"split":!cats?"play":t<playEnd?"yarn":t<10300?"nuzzle":"hiss"
  pair.poses=new Map()
  for(const [i,p] of players.entries()){
    const side=p===left?-1:p===right?1:0
    const home=pair.origin[i]
    const target=anchor+reach*(side||.21)
    const depart=step(leave+i*105,span-220)
    const inward=centre+side*(middle?64:33)
    const anger=t-10800-(middle?[0,470,940]:[0,700])[i]
    const angry=cats&&anger>0&&anger<1680
    const hop=angry?Math.sin(Math.PI*Math.min(1,anger/370)):0
    const angle=Math.PI+i*2*Math.PI/players.length+step(700,4200)*Math.PI*2
    const previous=p.x
    const chase=cats && motion && (!middle||p===motion.sender||p===motion.receiver) ? Math.sign(motion.x-home.x)*16*Math.sin(Math.PI*(middle?motion.t:motion.phase%1))**2 : 0
    if(p!==pinned){
      p.x=clamp(home.x+orbit*(centre+88*Math.cos(angle)-home.x)+chase+(inward-home.x)*close+(target-home.x)*depart+side*hop*13,70,area.width-70)
      p.y=clamp(home.y+orbit*(baseY+44*Math.sin(angle)-home.y)+close*(baseY-home.y)-13*hop+(fish?Math.sin(t/220+i*2)*6*(1-depart)+depart*(side||-.5)*56:0),60,area.height-60)
    }
    const delta=p.x-previous
    const running=Math.abs(delta)>.05&&!angry&&!motion
    const pose={act:"",right:running?delta>0:side?side<0:Math.sin(t/500)>0,
      dx:0,dy:0,effort:running?1:0,running,phase:t/(cats?77:102),progress:0}
    if(motion){
      if(form==="sailor"){
        pose.cuddle=motion.cuddle*fade*.35
        pose.running=orbit>.1
        pose.right=Math.abs(delta)>.05?delta>0:p.x<centre
        pose.effort=orbit*.75
      }else{
        pose.right=fish&&close>.35?side<0:motion.x>p.x
        if(cats){
          pose.act="pass"
          pose.progress=middle?(p===motion.sender?motion.t/2:p===motion.receiver ? .5+motion.t/2:.5):((motion.phase+i)%2)/2
        }else{
          pose.dy=-.75
          pose.dx=pose.right ? .8:-.8
          pose.effort=.3
        }
      }
    }else if(cats&&close>.9){
      const turn=Math.floor((t-playEnd)/680)%players.length
      pose.act=turn===i?"lick":"hum"
      pose.progress=((t-playEnd)%680)/680
      pose.right=side?side<0:turn===2
      pose.dx=side?-Math.cos(t/155):Math.sin(t/160)
      pose.dy=Math.sin(t/160+i)
    }else if(angry){
      pose.act="hiss"
      pose.progress=anger/1680
      pose.flare=Math.sin(Math.PI*pose.progress)
    }
    pair.poses.set(p,pose)
  }
  if(motion){
    if(fish && close>.5)return {x:centre,y:baseY-60+Math.sin(t/185)*3,spin:0,cuddle:close,heart:true}
    if(fish)motion.y-=55
    if(form==="sailor"){motion.x=centre;motion.y=baseY-68}
    motion.cuddle=(motion.cuddle??1)*fade
    return motion
  }
  if(close>.1)return {x:centre,y:left.y-66+4*Math.sin(t/180),spin:0,cuddle:close}
}
