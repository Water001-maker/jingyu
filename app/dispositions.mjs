// The local character brief can contain private text. Extract only fixed, public
// disposition codes on-device. Neither the original brief nor a substring of it
// is part of the request. The server uses the same vocabulary for fish profiles.
const traits = [
  ["guarded", /傲娇|口是心非|嘴硬|口嫌体正直|外冷内热/, "在意对方却不肯直说，会嘴硬，选择上反而很亲近"],
  ["timid", /胆小|怕黑|易受惊|容易被吓|胆子小|怕鬼/, "容易紧张，熟人身边会更安心"],
  ["bright", /开朗|乐观|阳光|活泼/, "容易被情绪感染，也愿意带朋友一起开心"],
  ["shy", /害羞|腼腆|内向/, "不太好意思说真心话，熟了才放松"],
  ["playful", /调皮|淘气|腹黑|坏坏|爱捉弄|爱开玩笑|爱讲冷笑话/, "淘气，会跟亲近的人开小玩笑"],
  ["impulsive", /冒失|心急|急性子|莽撞/, "话比脑子快，常为自己的反应发笑"],
  ["soft", /温柔|体贴|善解人意|照顾人|细心/, "对朋友的心情敏感，愿意陪伴"],
  ["easy", /慵懒|懒散|慢悠悠|随和/, "喜欢放松，节奏慢"],
  ["direct", /嘴快|直来直去|爽快|直爽|直率|直性子/, "直接，反应快，想到就说"],
  ["reserved", /慢热|安静|寡言|高冷/, "慢热话少，常愿意听"],
  ["curious", /好奇|爱探索|发明家/, "好奇心强，喜欢亲自尝试"],
  ["bold", /胆大|大胆|勇敢|无畏/, "胆大，乐意陪朋友试试"],
  ["thoughtful", /谨慎|理性|沉稳|冷静/, "稳重，习惯想一想再接话"],
  ["sensitive", /感性|浪漫|多愁善感|容易感动/, "感受细腻，容易被打动"],
  ["prickly", /易怒|容易生气|暴躁|小脾气/, "容易急，熟人面前偶尔闹小脾气"],
]
const descriptions = new Map(traits.map(([key,,text]) => [key,text]))

/** @param {string} text @returns {string[]} */
export function dispositionKeys(text) {
  if (!text) return []
  const parts = text.slice(0,2400).split(/[，。！；、\s,;！？]/u)
  const keys = []
  for (const [key,pattern] of traits) {
    const match = parts.some(part => {
      const found = pattern.exec(part)
      return found && !/(?:不再|不是|并不|一点也不|没有|不喜欢|不|别|拒绝|毫不)(?:很|太|会|那种|那么|容易|再|一个|个)?$/.test(part.slice(0,found.index))
    })
    if (match) keys.push(key)
    if (keys.length === 4) break
  }
  return keys
}

export function validDispositions(groups, count) {
  return Array.isArray(groups) && groups.length === count &&
    groups.every(keys => Array.isArray(keys) && keys.length <= 4 && new Set(keys).size === keys.length &&
      keys.every(key => typeof key === "string" && descriptions.has(key)))
}

export function feelingTraits(privateText, publicText, local = []) {
  const keys = new Set([...local,...dispositionKeys(privateText),...dispositionKeys(publicText)])
  if (keys.has("guarded")) keys.delete("direct")
  if (keys.has("timid") && keys.has("bold")) keys.delete([...keys].indexOf("timid")<[...keys].indexOf("bold")?"bold":"timid")
  return [...keys].slice(0,4).map(key=>descriptions.get(key)).filter(Boolean)
}
