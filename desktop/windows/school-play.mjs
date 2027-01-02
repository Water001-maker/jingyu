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

// Keep a walking direction across rests. Turning towards the centre at
// every stop traps a cat in a strip only one stride wide.
export function catWalk(cat, area, others, pointer, random = Math.random) {
  const span = area.width - 144
  if (span < 100) return
  let dir = cat.walkDir || (cat.x < area.width / 2 ? 1 : -1)
  const room = d => d > 0 ? area.width - 72 - cat.x : cat.x - 72
  if (room(dir) < Math.min(280, span * .22)) dir *= -1
  const step = Math.min(760, span * (.25 + random() * .15))
  for (const sign of [dir,-dir]) {
    for (const factor of [1, 1.25, .65, .45]) {
      const dx = Math.min(room(sign),step * factor)
      if (dx < 90) continue
      const x = cat.x + sign * dx
      // Stay near the chosen walking height. Vary the path without
      // drifting into the middle of a document over successive trips.
      const y = clamp(cat.y + (area.height - 110 - cat.y) * .2 + (random() - .5) * 100, 70, area.height - 65)
      if (pointer && distance({x,y},pointer)<115) continue
      if (others.some(p => distance({x,y},p.trip?.target || p.slide?.to ||
        (p.route ? {x:p.route.target,y:p.route.targetY} : p)) < 145)) continue
      cat.walkDir = sign
      return {x,y}
    }
  }
}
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
  // The ball travels between fixed paw targets. Animated shoulders must not
  // feed back into its trajectory, even if the compositor drops a frame.
  const paw = (p, dir) => {
    const index = p===left ? 0 : p===right ? (pair.middle ? 2 : 1) : 1
    const home = form==="cat" && pair.origin?.[index]
    return home ? home.x + dir*54*(p.size || .9) : p.x + dir*48*(p.size || .9)
  }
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
    const from = paw(sender, facing)
    const to = paw(receiver, -facing)
    const x = from + (to - from) * t
    const arc = lob ? Math.min(116, sender.y + 16) : 24
    const y = sender.y + 34 - 4 * t * (1 - t) * arc
    return { x, y, spin: (x - (pair.origin?.[0].x ?? left.x)) / 10, sender, receiver, t }
  }
  const mid = (left.x + right.x) / 2,
    floor = (left.y + right.y) / 2
  if (form === "sailor") {
    const cuddle = Math.min(1, age / 900, (9000 - age) / 900)
    return { x: mid, y: floor - 81 - 5 * Math.sin(age / 360), cuddle, spin: 0 }
  }
  const phase = (age / 900) % 2
  const t = phase < 1 ? phase : 2 - phase
  const from = paw(left, 1), to = paw(right, -1)
  const x = from + (to - from) * t
  const y = floor + 34 - 4 * t * (1 - t) * (12 + 8 * Math.abs(Math.sin(age / 1250)))
  return { x, y, spin: (x - from) / 10, phase, sender:phase<1 ? left:right, receiver:phase<1 ? right:left }
}

// A lob peaks 82px above the ground line. Leave space for the rotating
// toy, the bubble shadow and a full 64-character reply, even at the top edge.
export function catSpeechTop(pair, h, height) {
  const floor = pair.origin[0].y
  const above = floor - h - 110
  return clamp(above >= 4 ? above : floor + 70, 4, height - h - 4)
}

// A stable native surface keeps Windows from recomposing a differently sized
// transparent window on every step. Only cover the band's actual trajectory.
export function catBounds(pair,area) {
  const points=[...pair.origin,pair.left,pair.middle,pair.right].filter(Boolean)
  const centre=(pair.origin[0].x+pair.origin.at(-1).x)/2
  const reach=Math.min(415,(area.width-144)/2)
  const anchor=clamp(centre,72+reach,area.width-72-reach)
  const x=Math.max(0,Math.floor(Math.min(anchor-reach,...points.map(p=>p.x))-122))
  const right=Math.min(area.width,Math.ceil(Math.max(anchor+reach,...points.map(p=>p.x))+122))
  const top=Math.min(...points.map(p=>p.y))
  const y=Math.max(0,Math.floor(top-292))
  const bottom=Math.min(area.height,Math.ceil(Math.max(...points.map(p=>p.y))+(top<292 ? 256 : 117)))
  return {x,y,width:right-x,height:bottom-y}
}

// The three cats share one timeline. The approach and retreat are mirrored
// steps, so nobody needs to turn around twice before a startled hop.
function catEncounter(pair, t, players, area, pinned, step, centre, anchor, reach, baseY) {
  const trio = players.length === 3
  const close = step(7200,1260) * (1-step(10800,1240))
  const ball = t < 7200 ? pairMotion(pair,pair.start+t) : null
  pair.pass = trio ? ball : null
  const ballFade = step(0,180)*(1-step(6780,420))
  const leave = 14400
  pair.stage = t<7200 ? "yarn" : t<10800 ? "nuzzle" : t<leave ? "hiss" : t<17000 ? "split" : "done"
  pair.poses = new Map()
  for (const [i,p] of players.entries()) {
    const side = i===0 ? -1 : p===pair.right ? 1 : 0
    const home = pair.origin[i]
    const inner = centre + side*(trio?66:34)
    const target = anchor + reach*(side || .21)
    const depart = step(leave+i*140,2300)
    const lane = trio ? Math.floor(t/1200) : 0
    const facing = side ? side<0 : (t<7200 ? lane>=2 && lane<=4 : t>=9490)
    const passing = ball && (!trio || p===ball.sender || p===ball.receiver)
    const u = !ball ? 0 : trio ? ball.t : ball.phase%1
    // Extend at contact, ease the sender back and let the receiver wind up
    // only as the toy approaches. Watchers track the high pass.
    const contact = ball?.sender===p ? u : 1-u
    const reachForBall = passing ? Math.max(0,1-contact/.38)**2*ballFade : 0
    const startleAt = 12000+i*(trio?355:490)
    const anger = t-startleAt
    const startled = anger>=0 && anger<1530
    const hopTime = clamp((anger-155)/455,0,1)
    const hop = 4*hopTime*(1-hopTime)
    const tense = step(startleAt,220)*(1-step(startleAt+1160,370))
    const strideX = (inner-home.x)*close + (target-home.x)*depart
    const strideY = (baseY-home.y)*close
    if (p!==pinned) {
      p.x = clamp(home.x+strideX+(facing?1:-1)*7*reachForBall+side*hop*10,70,area.width-70)
      p.y = clamp(home.y+strideY-16*hop,60,area.height-60)
    }
    // Accumulate travelled pixels instead of advancing the legs while stationary.
    const approach = Math.hypot(inner-home.x,baseY-home.y)
    const walking = p!==pinned && !ball && !startled &&
      ((approach>2 && close>0 && close<1) || (Math.abs(target-home.x)>2 && depart>0 && depart<1))
    // Short steps for the approach and for the middle cat's shorter exit.
    const exitDistance = Math.abs(target-home.x)
    const cycles = approach*close/54 + exitDistance*depart/clamp(exitDistance*.32,44,86)
    const f = depart>0 ? depart : close
    const speed = depart>0 ? Math.min(1,exitDistance/222) : .42
    const drive = walking ? Math.sqrt(Math.sin(Math.PI*f)) : 0
    const pose = {
      act:"", progress:0, dx:0, dy:0, running:walking,
      right: depart>0 ? target>home.x : facing,
      phase: (cycles+i*.22)*2*Math.PI, stride:{strength:drive*speed},
      effort:drive, social:true, breathing: Math.sin(t/290+i*1.7),
    }
    if (ball) {
      pose.act=passing?"pass":"watch"
      pose.progress = trio ? (p===ball.sender ? u*.5 : p===ball.receiver ? .5+u*.5 : .5) : ((ball.phase+i)%2)/2
      pose.reach=reachForBall
      pose.dy=clamp((ball.y-home.y-34)/100,-1,0)
    } else if (t>=8460 && t<10800) {
      const beat = (t-8460)/780
      pose.act = Math.floor(beat)%players.length===i ? "lick" : "purr"
      pose.progress = beat%1
      pose.dx = (facing?1:-1)*.65
      pose.dy = Math.sin(beat*2*Math.PI+i)*.55
    } else if (startled) {
      pose.act="hiss"
      pose.progress=anger/1530
      pose.flare=tense*(.88+.12*Math.sin(anger/72))
      pose.hop=hop
    }
    p.right = pose.right
    pair.poses.set(p,pose)
  }
  if (ball) return {...ball, cuddle:ballFade}
  const heart=step(7930,510)*(1-step(10400,550))
  if(heart>0)return {x:centre,y:Math.max(16,baseY-68)+3*Math.sin(t/230),spin:0,cuddle:heart,affection:true}
}

// One clock drives the toy, the reactions and each companion's departure.
export function encounter(pair,time,area,pinned) {
  const t=time-pair.start
  if(t<0)return
  const {left,middle,right,form}=pair
  const cats=form==="cat",fish=form==="whale"
  const players=middle?[left,middle,right]:[left,right]
  const playEnd=fish?6300:5700
  const leave=playEnd
  const span=2600
  const step=(start,ms)=>{
    const u=clamp((t-start)/ms,0,1)
    return u*u*(3-2*u)
  }
  if(!pair.origin)pair.origin=players.map(p=>({x:p.x,y:p.y}))
  const centre=(pair.origin[0].x+pair.origin.at(-1).x)/2
  const edge=(area.width-144)/2
  const reach=Math.min(cats?415:330,edge)
  const anchor=clamp(centre,72+reach,area.width-72-reach)
  const close=fish?step(2800,1200)*(1-step(5300,1000)):0
  const orbit=form==="sailor"?step(0,1050)*(1-step(4600,1100)):0
  const baseY=pair.origin.reduce((sum,p)=>sum+p.y,0)/players.length
  if(cats)return catEncounter(pair,t,players,area,pinned,step,centre,anchor,reach,baseY)
  const fade=1-step(playEnd-500,500)
  const motion=t<playEnd?pairMotion(pair,time):null
  pair.stage=t>=leave+span?"done":t>=leave?"split":"play"
  pair.poses=new Map()
  for(const [i,p] of players.entries()){
    const side=p===left?-1:p===right?1:0
    const home=pair.origin[i]
    const target=anchor+reach*(side||.21)
    const depart=step(leave+i*105,span-220)
    const inward=centre+side*(middle?64:33)
    const angle=Math.PI+i*2*Math.PI/players.length+step(700,4200)*Math.PI*2
    const previous=p.x
    if(p!==pinned){
      p.x=clamp(home.x+orbit*(centre+88*Math.cos(angle)-home.x)+(inward-home.x)*close+(target-home.x)*depart,70,area.width-70)
      p.y=clamp(home.y+orbit*(baseY+44*Math.sin(angle)-home.y)+close*(baseY-home.y)+(fish?Math.sin(t/220+i*2)*6*(1-depart)+depart*(side||-.5)*56:0),60,area.height-60)
    }
    const delta=p.x-previous
    const running=Math.abs(delta)>.05&&!motion
    const pose={act:"",right:running?delta>0:side?side<0:Math.sin(t/500)>0,
      dx:0,dy:0,effort:running?1:0,running,phase:t/102,progress:0}
    if(motion){
      if(form==="sailor"){
        pose.cuddle=motion.cuddle*fade*.35
        pose.running=orbit>.1
        pose.right=Math.abs(delta)>.05?delta>0:p.x<centre
        pose.effort=orbit*.75
      }else{
        pose.right=fish&&close>.35?side<0:motion.x>p.x
        pose.dy=-.75
        pose.dx=pose.right ? .8:-.8
        pose.effort=.3
      }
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
