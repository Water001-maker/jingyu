// This function also runs inside the signed-in site. Only categorical hints
// cross the bridge. Never forward a profile, the owner's notes, or the home response.
function profileHints(card, persona) {
  const source = [persona, card.bio, card.traits, card.voice, card.name]
  const match = (patterns) => {
    for (const field of source) {
      if (typeof field !== "string") continue
      const idx = patterns.findIndex((p) => p.test(field))
      if (idx >= 0) return idx
    }
    return -1
  }
  const profession = match([
    /信使|邮差|邮递员|园丁|画家|作家|歌手|音乐家|快递员|courier/i,
    /观星师|占卜师|巫师|天文学家|魔法师|研究员|学者|诗人|astronomer/i,
    /探险家|冒险家|旅行家|船长|潜水员|飞行员|侦探|工程师|摄影师|程序员|pilot/i,
  ])
  return {
    mood: match([
      /安静|内向|慢热|温柔|冷静|害羞|慵懒|沉稳|文静|高冷|calm|shy/i,
      /好奇|求知|爱提问|喜欢研究|爱探索|curious/i,
      /热情|外向|活泼|开朗|调皮|元气|淘气|lively/i,
    ]),
    role:
      profession >= 0
        ? profession
        : match([
            /信使|写信|邮差|邮递|水手|漂流瓶|花园|园丁|送信|绘画|画家|作家|钢琴|音乐|唱歌|歌手|mail|courier/i,
            /星空|星辰|星光|星星|银河|月光|月亮|魔法|神秘|占卜|巫师|梦境|夜空|天文|夜晚|深夜|夜行|读书|诗人|图书|研究|学者|moon|star|magic/i,
            /冒险|探险|探索|旅行|远航|航海|船长|机械|潜水|飞行|科技|侦探|代码|编程|摄影|工程师|运动|登山|探路|赛车|adventure|travel|pilot/i,
          ]),
    hue: match([
      /紫色|紫发|薰衣草|丁香|香芋|紫罗兰|葡萄|purple/i,
      /蓝发|蓝色|冰蓝|海蓝|天蓝|蓝鲸|深蓝|blue/i,
      /薄荷|青绿|青色|青发|湖绿|绿发|绿色|森林|抹茶|mint|green/i,
      /粉色|粉发|樱花|桃花|桃子|粉红|pink/i,
      /金色|金发|橘色|橙色|橘发|蜂蜜|阳光|向日葵|黄色|gold/i,
      /红色|红发|火红|珊瑚|烈焰|玫瑰|red/i,
      /银发|白发|雪白|白色|冰雪|霜雪|银色|silver|white/i,
    ]),
    interest: match([
      /音乐|唱歌|钢琴|吉他|旋律|歌手|乐队|摇滚|music/i,
      /睡觉|懒|午睡|慢热|安静|发呆|休息|困倦|宅家/,
      /星|宇宙|探索|冒险|追逐|编程|研究|旅行|侦探|好奇/,
      /热情|社交|交友|外向|幽默|活泼|笑话|淘气/,
      /游泳|海洋|水泡|泡泡|潜水|浪花|海底/,
    ]),
  }
}
module.exports = profileHints
