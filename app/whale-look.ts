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

// Only literal pixels and RGB colours cross the model boundary. Trim empty
// margins before comparing silhouettes so a shifted copy is still a duplicate.
export type Sketch = { coat: string; accent: string; hat: string[]; mark: string[] }
export function silhouette(rows: string[]) {
  return rows.map(row => row.replace(/[123]/g,"1")).join("/")
}
function grid(value: unknown, maxWidth: number, maxHeight: number) {
  if (typeof value !== "string" || value.length > (maxWidth+1)*maxHeight || /[^0-3/]/.test(value)) return
  const rows = value.split("/")
  if (rows.length > maxHeight || rows.some(r => !r || r.length > maxWidth)) return
  while (rows.length && !/[123]/.test(rows[0])) rows.shift()
  while (rows.length && !/[123]/.test(rows[rows.length-1])) rows.pop()
  const filled = rows.join("").replaceAll("0","").length
  if (rows.length < 3 || filled < (maxWidth > 7 ? 9 : 4)) return
  const left = Math.min(...rows.map(r => r.search(/[123]/)).filter(x => x >= 0))
  const right = Math.max(...rows.map(r => r.replace(/0+$/,"").length))
  if (right-left < 3 || filled === (right-left)*rows.length) return
  return rows.map(r => r.padEnd(right,"0").slice(left,right))
}
export function designFromModel(input: unknown): Sketch[] | null {
  if (!Array.isArray(input) || input.length !== 3) return null
  const result: Sketch[] = []
  for (const row of input) {
    if (!Array.isArray(row) || row.length !== 4) return null
    const [coat,accent,head,back] = row
    if (![coat,accent].every(v=>typeof v==="string" && /^#?[0-9a-fA-F]{6}$/.test(v))) return null
    const hat = grid(head,13,8), mark = grid(back,7,6)
    if (!hat || !mark || result.some(s=>silhouette(s.hat)===silhouette(hat))) return null
    result.push({coat:"#"+coat.slice(-6).toLowerCase(),accent:"#"+accent.slice(-6).toLowerCase(),hat,mark})
  }
  return result
}
