// A complete indexed image, one character per pixel in row-major order.
// Slot zero is transparent. Black in any other slot is opaque.
export const artAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
export function decodeArt(value?: string) {
  if (typeof value !== "string" || value.length > 4500) return null
  const match = /^whale:art1:(\d{2}):(\d{2}):(000000(?:[a-f0-9]{6}){1,63}):([A-Za-z0-9_-]+)$/.exec(value)
  if (!match) return null
  const width = Number(match[1]), height = Number(match[2]), pixels = match[4]
  if (width < 16 || width > 64 || height < 16 || height > 64 || pixels.length !== width * height) return null
  const palette = match[3].match(/.{6}/g)!
  let visible = false
  for (const ch of pixels) {
    const index = artAlphabet.indexOf(ch)
    if (index < 0 || index >= palette.length) return null
    if (index !== 0) visible = true
  }
  return visible ? { width, height, palette, pixels } : null
}

// Preserve the original palette order for saved v1 and v2 avatars.
export const paintOptions = [
  ["薄荷", "海蓝", "丁香", "蜜桃", "琥珀", "深海", "珊瑚", "冰川", "抹茶", "暮紫", "可可", "青空"],
  [
    "猫耳",
    "船长帽",
    "嫩芽",
    "星星巫师帽",
    "小皇冠",
    "雏菊",
    "耳机",
    "贝雷帽",
    "蝴蝶结",
    "纸船",
    "小橘子",
    "月牙",
    "护目镜",
    "画笔",
    "小蘑菇",
    "海星",
  ],
  ["星光", "小花", "心形", "海浪", "雀斑", "月亮", "闪电", "贝壳"],
  ["圆眼", "笑眼", "星星眼", "困眼", "豆豆眼", "认真脸"],
  ["燕尾", "爱心尾", "飘带尾", "圆尾"],
  ["蜂蜜黄", "樱花粉", "奶油白", "湖蓝", "葡萄紫", "草绿", "橘红", "青柠"],
] as const
export type WhaleDraft = { name: string; voice: string; persona: string; bio: string; traits: string[] }
export type Look = [number, number, number, number, number, number]
export const lookPrefix = "whale:v2:"
const legacyPrefix = "whale:v1:"

export function decodeLook(value?: string) {
  if (typeof value !== "string") return null
  const version = value.startsWith(lookPrefix) ? 2 : value.startsWith(legacyPrefix) ? 1 : 0
  if (!version) return null
  const code = value.slice(lookPrefix.length)
  if (code.length !== 14 || !/^[0-9a-f]+$/.test(code)) return null
  const features = Array.from(code.slice(0, 6), (v) => parseInt(v, 16)) as Look
  if (features.some((v, i) => v >= paintOptions[i].length)) return null
  return { version, features, seed: parseInt(code.slice(6), 16) }
}
// New dressed whales use the classic silhouette. Keep existing v2 and art1
// pictures untouched, including when switching back from a preview.
export function encodeLook(features: Look) {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, "0")
  return legacyPrefix + features.map((v) => v.toString(16)).join("") + seed
}
export function designFromModel(input: unknown) {
  if (!Array.isArray(input) || input.length !== 3) return null
  const looks: Look[] = []
  for (const item of input) {
    if (!Array.isArray(item) || item.length !== paintOptions.length) return null
    const features = paintOptions.map((choices, i) => (choices as readonly string[]).indexOf(item[i])) as Look
    if (features.some((v) => v < 0)) return null
    looks.push(features)
  }
  return new Set(looks.map((v) => v[1])).size === 3 ? looks : null
}
