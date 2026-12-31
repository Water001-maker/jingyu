import { random } from "./games.mjs"
export const forms = { whale: "小鱼", cat: "小猫", dog: "小狗", sailor: "小信使" }
export const acts = { bubbles: "吹泡泡", star: "追星光", nap: "打个盹", hum: "哼小调", hello: "打招呼" }
export const nature = { balanced: "随性", calm: "安静", lively: "活泼", curious: "好奇" }
export const choose = (list) => list[Math.floor(Math.random() * list.length)]
export function preference(storage, id) {
  const key = "form." + (id || "guest")
  const saved = storage.getItem(key)
  let form
  try {
    form = JSON.parse(saved || storage.getItem("form.guest") || "null")?.form
  } catch {}
  const value = { form: Object.hasOwn(forms, form) ? form : "whale" }
  if (saved || id) storage.setItem(key, JSON.stringify(value))
  if (id && !saved) storage.removeItem("form.guest")
  return value
}
export function actionPool(pet, last) {
  const weights = {
    calm: { nap: 6, bubbles: 3 },
    lively: { hum: 6, hello: 3 },
    curious: { star: 6, bubbles: 3 },
  }
  const context = {
    rain: "nap",
    visit: "hello",
    return: "hello",
    camera: "star",
    shelf: "star",
    swim: "bubbles",
  }[pet?.action]
  const w = weights[pet?.temperament]
  return Object.keys(acts)
    .filter((k) => k !== last)
    .flatMap((k) => Array((w ? w[k] || 1 : 2) + (context === k ? 4 : 0)).fill(k))
}
export function actionTiming(pet, act) {
  const interval = { calm: [44, 70], lively: [17, 31], curious: [22, 40] }[pet?.temperament] || [28, 48]
  const duration = { nap: 7200, hello: 3200 }[act] || 4800
  return { duration, delay: duration + random(...interval) * 1000 }
}
export function available(pet, offline) {
  return !!pet && !offline && !pet.destination && !pet.returned && pet.status === "在家休息"
}
const topics = {
  debug: "报错的地方，要不要换个角度再看一次？",
  code: "这一行代码里能给我留个小窝吗？",
  design: "想把这片海的颜色也放进画板里。",
  sheet: "格子排得好整齐，像我的贝壳收藏。",
  reading: "读到喜欢的那一句，念给我听吧。",
  video: "给我留个前排的位置吧！",
  writing: "要不要把今天的浪花写进故事里？",
  route: "要去哪里呀？我也想一起去。",
  music: "这一首，适合跟着节奏摆尾巴吗？",
  task: "做完一件事，就奖励自己一颗星星吧。",
  food: "闻到香味了，今天有什么好吃的？",
  game: "我在旁边给你加油！",
  desktop: "今天的桌面上，你最想让我留意哪里？",
  companion: "旁边好像也有个小家伙！",
  nature: "这片风景里，也有能让我游泳的地方吗？",
  animal: "画面里好像有只小动物，我也想凑近看看。",
}
const allowed = new Set([
  ...Object.keys(topics),
  ..."pink blue green gold purple left right above below moved near split bright dark colorful".split(" "),
])
export function observation(result, previous) {
  const [scene, ...words] = result.split(" ")
  if (!Object.hasOwn(topics, scene)) return null
  const cues = words.filter((w) => allowed.has(w)).slice(0, 7)
  const direction = cues.filter((w) => ["left", "right", "above", "below", "near"].includes(w)).join()
  if (scene === "companion" && previous?.scene === scene && previous.direction !== direction)
    cues.unshift("moved")
  return { scene, cues: cues.slice(0, 7), line: topics[scene], direction }
}
export function request(id, revision, history, question, observation) {
  const lines = question ? history.slice(-6) : history.filter((l) => l.role === "assistant").slice(-2)
  const safe = observation && Object.hasOwn(topics, observation.scene)
  return {
    whale: id,
    revision,
    history: lines.map(({ role, text }) => ({ role, text })),
    question,
    scene: safe ? observation.scene : "idle",
    cues: safe ? observation.cues.filter((c) => allowed.has(c)).slice(0, 7) : [],
  }
}
export function remark(first, form, pet, last) {
  if (first) return ["我来陪你啦。先跟我击个掌？", "击掌", "啪！送你一颗闪闪的好运星。"]
  const lines = [
    ["我在想，浪花打到岸上会不会痒？", "会吧", "难怪每次一靠岸，我就想笑。"],
    ["刚才偷偷练了个新动作，要看吗？", "看看", "锵锵！送你一小把星星。"],
    ["来比赛眨眼吧，谁先眨谁输。", "开始", "哎呀，我一笑就眯眼了。你赢啦！"],
    ["要和我一起伸个懒腰吗？", "一起", "手举高一点，呼——舒服多啦。"],
    {
      whale: ["我能吹一串泡泡。你要圆的还是星星的？", "星星的", "接住啦！这颗闪得最亮。"],
      cat: ["我把爪子收起来了，像不像小面包？", "像极了", "刚烤好的，还会咕噜咕噜响。"],
      dog: ["我的尾巴好像有自己的想法。", "它说啥", "它说，见到你就停不下来！"],
      sailor: ["船长，今天想往哪边开？", "追着云", "收到！下一站就叫棉花糖岛。"],
    }[form],
  ]
  const h = new Date().getHours()
  lines.push(
    h >= 6 && h < 11
      ? ["早呀，今天第一口水喝了吗？", "这就喝", "咕噜。我也陪你喝一口。"]
      : h >= 11 && h < 14
        ? ["今天午饭吃什么？我想听听菜单。", "你猜", "我猜有一样是你最喜欢的。"]
        : h >= 14 && h < 18
          ? ["要不要一起看十秒钟远处的东西？", "好啊", "我找到了天边一朵很像你的云。"]
          : ["夜里的海面好安静。要听个秘密吗？", "说吧", "星星掉进海里，就变成了发光的小鱼。"],
  )
  if (pet?.destination)
    lines.push(["去" + pet.destination + "的路上，要替你捎点什么？", "一阵风", "好，我把它藏进下一封信里。"])
  return choose(lines.filter((l) => l[0] !== last))
}
