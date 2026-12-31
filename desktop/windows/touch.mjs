import { clamp, ease } from "./games.mjs"

const lines = {
  head: ["头发要翘起来啦。", "再摸两下？", "好舒服，先不走了。", "嘿嘿，被你发现了。"],
  tap: ["嗯？我在这儿。", "戳到啦！", "要一起出去逛逛吗？", "我刚刚在发呆。"],
  feet: ["脚底有点痒！", "来比比谁跑得快？", "我可站稳了哦。"],
  again: ["再戳就要躲起来啦。", "一下、两下……还来呀？", "收到收到，怎么啦？"],
  lift: ["咦，我飞起来了？", "慢一点，慢一点。", "这里看得好远！"],
  shake: ["哇，刚才好像在荡秋千！", "晕乎乎的……", "差一点就转圈啦！"],
  land: ["安全着陆！", "这里的视野不错。", "好，换个地方歇一会儿。", "搬家完成！"],
  hold: ["吓我一跳！", "再飞一次？", "刚刚离地了耶。"],
}
const courier = {
  head: ["轻一点，发夹要歪啦！", "小叶子也想被摸摸。", "唔……再摸一下就去送信。"],
  tap: ["今天的信，想先拆哪一封？", "嘘，小鲸鱼睡着啦。", "给你带了一张海边的明信片。"],
  lift: ["哎呀，别揪我的呆毛！", "信还在包里吧？", "原来这就是空运呀！"],
  shake: ["信都快飞出去了！", "邮差号遇到气流啦！", "等等，我先抱紧信袋！"],
}
const star = {
  head: ["帽子歪了，星星要掉下来啦。", "嘘，我在数流星呢。"],
  tap: ["刚发现一颗新星，替它取个名？", "今晚一起看月亮吧。"],
  lift: ["再高一点，快够到月亮啦！", "我离星星又近了一点。"],
  shake: ["满眼都是小星星……", "星图都转起来了！"],
}
const scout = {
  head: ["帮我扶一下护目镜？", "风吹乱头发啦。"],
  tap: ["地图摊开了，往哪儿走？", "背包里还有一颗糖，分你啦。"],
  lift: ["空中侦察，出发！", "我看见新的路线啦。"],
  shake: ["前面有急弯！", "稳住，指南针打转啦！"],
}
const moods = {
  calm: ["陪我安静地坐会儿吧。", "慢慢来，我等你。", "在这里歇歇吧。"],
  lively: ["嘿！来追我呀。", "飞喽！再高一点！", "满分落地，再来一次！"],
  curious: ["你刚才在忙什么呀？", "从这儿能看到多远呢？", "这里有什么新发现？"],
  balanced: ["嗯哼，找我呀？", "带我去哪里呀？", "这儿正好。"],
}
export function reply(kind, form, last, extra, design) {
  const script = form === "sailor" ? (design?.atlas ? {} : [courier, star, scout][design?.role || 0]) : null
  const options = [...(script?.[kind] || lines[kind])]
  if (script && design && ["tap", "lift", "land", "hold"].includes(kind))
    options.push(moods[design.nature][kind === "tap" ? 0 : kind === "lift" ? 1 : 2])
  if (extra) options.push(extra)
  const fresh = options.filter((line) => line !== last)
  return fresh[Math.floor(Math.random() * fresh.length)]
}
export function press(p, x, y, time) {
  return {
    ...p,
    left: x,
    top: y,
    started: time,
    previous: p,
    previousTime: time,
    speed: 0,
    rotation: 0,
    omega: 0,
    peak: 0,
    lastDirection: 0,
    turns: 0,
    moved: false,
  }
}
export function track(d, p, time) {
  if (Math.hypot(p.x - d.x, p.y - d.y) > 4) d.moved = true
  const dx = p.x - d.previous.x,
    dy = p.y - d.previous.y
  const dt = clamp((time - d.previousTime) / 1000, 0.012, 0.1)
  if (dx || dy) {
    const vx = clamp(dx / dt, -1850, 1850)
    d.speed += 0.55 * (vx - d.speed)
    d.peak = Math.max(d.peak, Math.abs(d.speed), Math.abs(dy / dt) * 0.5)
    if (Math.abs(vx) > 360 && Math.abs(dx) > 5) {
      const direction = Math.sign(vx)
      if (d.lastDirection && d.lastDirection !== direction) d.turns++
      d.lastDirection = direction
    }
    d.previous = p
    d.previousTime = time
  }
  if (d.moved || time - d.started >= 165) d.lifted ??= time
}
export function swing(d, time, dt) {
  if (!d.lifted) return null
  // A damped pendulum, with lateral acceleration from the pointer.
  const drive = clamp(d.speed / 1800, -0.44, 0.44) * Math.exp(-Math.max(0, time - d.previousTime - 20) / 65)
  for (let remaining = dt; remaining > 0; remaining -= 1 / 120) {
    const step = Math.min(remaining, 1 / 120)
    d.omega += ((drive - d.rotation) * 155 - 11 * d.omega) * step
    d.rotation = clamp(d.rotation + d.omega * step, -0.46, 0.46)
  }
  if (Math.abs(drive) > 0.23 || Math.abs(d.rotation) > 0.19) d.kickUntil = time + 230
  const seconds = (time - d.lifted) / 1000
  return {
    kind: "lift",
    tilt: d.rotation + Math.sin(seconds * 4) * 0.028,
    kick: time < d.kickUntil || seconds % 1.65 > 1.39,
    amount: ease(clamp(seconds / 0.13, 0, 1)),
  }
}
export function response(kind, elapsed) {
  const t = elapsed / 1000
  if (t < 0 || t > (kind === "land" ? 0.54 : 0.78)) return null
  if (kind === "land") {
    const bounce = Math.max(0, t - 0.13)
    return {
      kind: t < 0.15 ? "land" : "settle",
      y: -Math.abs(Math.sin(bounce * 13)) * 16 * Math.exp(-bounce * 8),
    }
  }
  return {
    kind,
    y: -Math.abs(Math.sin(t * 11)) * (kind === "feet" ? 24 : 9) * Math.exp(-t * 5),
    tilt: 0.1 * Math.sin(15 * t) * Math.exp(-4 * t),
  }
}

// The visual wake window is local to the touched actor. It never changes bay activity.
export function contact(actor, drag, now, dt, asleep, reduced) {
  if (reduced) return { asleep }
  if (drag) {
    if (!drag.lifted && now - drag.started >= 165) track(drag, drag.previous, now)
    return { asleep:false, touch:swing(drag, now, dt) || { kind:"press", y:2 } }
  }
  if (!actor.recent) return { asleep }
  const { kind, start } = actor.recent
  const elapsed = now - start
  const touch = response(kind, elapsed)
  if (!touch && (!asleep || elapsed >= 2400)) {
    actor.recent = null
    return { asleep }
  }
  return { asleep:false, touch, sleepy:asleep && elapsed >= 2150 }
}

export function zone(d) {
  const y = d.y - d.top
  return y < -10 ? "head" : y > 23 ? "feet" : "tap"
}
