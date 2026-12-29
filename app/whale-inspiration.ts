import { encodeLook, type Look, type WhaleDraft } from "./whale-look"

// Training examples for the small, offline nearest-neighbour classifier. Each
// row predicts one label (in the order of paintOptions), not a whole sprite.
const samples = [
  [
    "薄荷 薄荷湾 清爽 绿松石 绿茶 清风 治愈 森林 青绿 海盐 mint",
    "蓝色 海洋 深蓝 蓝鲸 探索 浪花 海浪 航海 海水 blue",
    "薰衣草 丁香 浪漫 紫色 温柔细腻 花香 香芋 春天 梦幻 lavender",
    "桃子 粉色 樱花 蜜桃 甜美 甜心 害羞 软糯 可爱 粉红 pink",
    "金色 向日葵 奶黄 日出 阳光 乐观 蜂蜜 柠檬 温暖 金黄 yellow",
    "深海 深邃 深夜 蓝黑 夜空 冷静 沉稳 专注 思考 夜行 星空 安静 navy",
    "珊瑚 红色 火焰 辣椒 夕阳 热情 活力 火山 热闹 鲜红 red",
    "冰雪 雪花 冬天 白色 冰川 月白 北极 冰岛 纯白 冷淡 银色 snow",
    "抹茶 绿色 大自然 叶子 树木 植物 生长 花园 翠绿 竹子 green",
    "傍晚 暮光 神秘 魔法 诗人 童话 星云 星河 紫罗兰 银河 星辰 purple",
    "咖啡 可可 巧克力 棕色 树懒 奶茶 面包 小熊 慵懒 饼干 复古 coffee",
    "天空 蔚蓝 天蓝 云朵 雨后 晴空 蓝天 自由 风筝 飞翔 旅行 sky",
  ],
  [
    "猫 喵 猫咪 小猫 猫耳 猫猫 追番 二次元 猫爪 cat kitty",
    "船长 水手 航海 出海 灯塔 方向 大海 港口 远航 旅行 sailor",
    "发芽 嫩芽 植物 幼苗 好奇 努力 成长 学习 园丁 种花 新手",
    "巫师 魔法 占卜 奇幻 法师 童话 神秘 梦境 幻想 预言 wizard",
    "皇冠 国王 公主 王子 女王 骄傲 王者 自信 傲娇 皇室 crown",
    "雏菊 花朵 花园 温柔 治愈 安慰 春天 闻花 自然 陪伴 温暖",
    "音乐 歌曲 耳机 歌手 唱歌 吉他 摇滚 旋律 听歌 节拍 piano music",
    "贝雷帽 画家 电影 法国 文艺 浪漫 诗人 写诗 怀旧 摄影 写作 读书 看书",
    "蝴蝶结 少女 漂亮 甜心 甜美 丝带 礼物 喜欢打扮 可爱 粉色",
    "纸船 收集故事 小船 写信 漂流瓶 海边 故事 作家 信件 记录 日记 折纸",
    "橘子 吃货 甜品 美食 烹饪 水果 零食 橙子 蛋糕 柑橘 吃饭",
    "月亮 晚安 月光 梦游 月牙 熬夜 晚睡 星夜 睡觉 夜晚 安静 失眠 moon",
    "护目镜 机械 科技 编程 代码 程序员 技术 理性 游戏 潜水 工程师 机器人",
    "画笔 绘画 漫画 漫画家 分镜 艺术 插画 创作 画画 涂鸦 设计师",
    "蘑菇 森林 山林 野外 树林 露营 下雨 慢热 宅家 独处",
    "海星 潜水 珊瑚 沙滩 贝壳 游泳 海底 海岛 探险 冒险 海滩",
  ],
  [
    "星光 星星 星空 闪亮 夜空 银河 星辰 二次元 幻想 好奇 star",
    "小花 花瓣 自然 园艺 樱花 花园 春天 植物 森林 花朵",
    "爱心 可爱 喜爱 关心 陪伴 暖心 温柔 安慰 善良 感情 心形",
    "海浪 水波 浪花 波涛 旅行 自由 远方 冲浪 海洋 浪漫",
    "斑点 雀斑 珍珠 点心 细节 细心 细腻 慢热 害羞 气泡 雨滴",
    "月亮 弯月 月牙 安静 睡觉 夜晚 梦想 晚安 诗人 思考",
    "闪电 雷电 能量 技术派 超能力 活力 幽默 吐槽 冷笑话 行动 科技",
    "贝壳 海螺 海边 故事 收藏 沙滩 倾听 记录 宝藏 回忆",
  ],
  [
    "好奇 追问 机灵 冒失 发现 探索 圆眼 聪明 灵动 疑问",
    "微笑 爱笑 夸人 调皮 笑眯眯 开心 快乐 温柔 乐观 亲切 俏皮 幽默",
    "星星眼 追番 可爱 二次元 兴奋 憧憬 浪漫 热情 活泼",
    "困困 慢吞吞 困眼 慵懒 睡觉 懒散 摸鱼 睡不醒 熬夜",
    "害羞 安静 细腻 慢热 软萌 社恐 豆豆眼 内向 呆萌",
    "严肃 认真 技术 理性 思考 冷静 务实 高冷 直率 冷幽默 较真 直来直去",
  ],
  [
    "自由 好奇 忙碌 快速 勇敢 航海 探险 冲浪 燕尾",
    "温柔 友好 爱心 善良 陪伴 喜欢 甜美 温暖",
    "浪漫 梦幻 诗歌 星光 画画 音乐 游荡 艺术 丝带",
    "圆圆 慢热 害羞 吃货 安静 可爱 胖胖 懒惰",
  ],
]

type Vector = Map<string, number>
function features(text: string) {
  const terms: Vector = new Map()
  for (const token of text
    .normalize("NFKC")
    .toLowerCase()
    .match(/[\p{Script=Han}]+|[a-z0-9]+/gu) ?? []) {
    for (let i = 0; i < token.length; i++)
      for (let n = 1; n <= Math.min(4, token.length - i); n++) {
        const gram = token.slice(i, i + n)
        terms.set(gram, Math.sqrt(n === 1 ? 0.18 : n))
      }
  }
  return terms
}
function fit(rows: string[]) {
  const vectors = rows.map((row) => row.split(" ").map(features))
  const df = new Map<string, number>()
  for (const group of vectors)
    for (const term of new Set(group.flatMap((x) => [...x.keys()]))) df.set(term, (df.get(term) ?? 0) + 1)
  const weight = (term: string) => Math.log(1 + rows.length / (df.get(term) || 1))
  return vectors.map((examples) =>
    examples.map((v) => {
      const norm = Math.hypot(...Array.from(v, ([k, val]) => val * weight(k)))
      return Array.from(v, ([k, val]) => [k, (val * weight(k) ** 2) / norm] as const)
    }),
  )
}
const trained = samples.map(fit)
export function matchProfile(d: WhaleDraft) {
  const fields = [d.name, d.voice, d.persona, d.bio, d.traits.join(" ")].map(features)
  return trained.map((targets, category) => {
    const weights = category === 3 ? [1.8, 2.5, 1.1, 1, 1.8] : [3.2, 1.3, 1.5, 1.45, 1]
    return targets
      .map((examples, index) => {
        let score = 0
        for (const [i, field] of fields.entries()) {
          const best = examples
            .map((example) => {
              const score = example.reduce((s, [key, n]) => s + n * (field.get(key) || 0), 0)
              // Single-character names like 喵！ lose punctuation when tokenised.
              return i === 0 && field.size === 1 && example.length === 1 ? score * 5 : score
            })
            .sort((a, b) => b - a)
          score += weights[i] * (best[0] + 0.35 * best[1] + 0.2 * best[2])
        }
        return { score, index }
      })
      .sort((a, b) => b.score - a.score)
  })
}
// When one detail dominates, keep it on two designs and vary the third.
const companionColors = [11, 5, 9, 6, 10, 9, 3, 11, 0, 2, 4, 1]
const accents = [0, 0, 7, 2, 3, 0, 3, 4, 0, 1, 0, 6]
export function localLooks(draft: WhaleDraft, remix = false) {
  const ranked = matchProfile(draft)
  const choices = ranked.map((group) =>
    group.filter((t) => t.score >= Math.max(0.7, group[0].score * 0.22)).map((t) => t.index),
  )
  const choose = (axis: number, offset: number) => {
    const pool = choices[axis]
    if (remix && offset > 0) {
      if (pool.length > 1) return pool[1 + Math.floor(Math.random() * (pool.length - 1))]
      return Math.floor(Math.random() * ranked[axis].length)
    }
    return pool.length ? pool[offset % pool.length] : Math.floor(Math.random() * ranked[axis].length)
  }
  const selected: Look[] = []
  for (let i = 0; i < 3; i++) {
    let color = choose(0, i === 1 ? 1 : 0)
    if (i === 1 && color === selected[0][0]) color = companionColors[color]
    let hat = choose(1, i)
    // Avoid two indistinguishable thumbnail captions, even with sparse profiles.
    const clash = (n: number) => selected.some((old) => old[0] === color && old[1] === n)
    if (clash(hat)) {
      const alternatives = ranked[1].filter((t) => !clash(t.index))
      hat = alternatives[remix ? Math.floor(Math.random() * alternatives.length) : 0].index
    }
    const accent = i === 0 && !remix ? accents[color] : (accents[color] + 1 + Math.floor(Math.random() * 7)) % 8
    const look: Look = [
      color,
      hat,
      choose(2, remix ? i + 1 : i),
      choose(3, i === 1 ? 0 : i),
      choose(4, remix ? i + 1 : i),
      accent,
    ]
    selected.push(look)
  }
  return selected.map(encodeLook)
}
