// Pure CPU inference. No image library, sample bank or outbound requests.
// The decoder emits the class logits for every pixel, including transparency.
import { randomInt } from "node:crypto"
import { inflateSync } from "node:zlib"
import weights from "./whale-weights.json" with { type: "json" }

const layers = weights.map(({ inputs, outputs, scale, data }) => {
  const values = new Int8Array(inflateSync(Buffer.from(data, "base64")))
  if (values.length !== (inputs + 1) * outputs) throw Error("Invalid portrait weights")
  return { inputs, outputs, scale, values }
})
const unit = () => (randomInt(0x1000000) + 0.5) / 0x1000000
function sample() {
  const normal = Math.sqrt(-2 * Math.log(unit())) * Math.cos(2 * Math.PI * unit())
  return Math.max(-1.9, Math.min(1.9, normal * 0.88))
}

function raster() {
  let x = Float32Array.from({length: layers[0].inputs}, sample)
  for (const layer of layers) {
    const { inputs, outputs, values, scale } = layer
    const y = new Float32Array(outputs)
    const output = layer === layers.at(-1)
    for (let i = 0, j = 0; i < outputs; i++) {
      let sum = 0
      for (let k = 0; k < inputs; k++) sum += x[k] * values[j++]
      sum = (sum + values[j++]) * scale
      y[i] = output ? sum : Math.tanh(sum)
    }
    x = y
  }
  let pixels = ""
  for (let i = 0; i < x.length; i += 7) {
    let best = 0
    for (let k = 1; k < 7; k++) if (x[i + k] > x[i + best]) best = k
    // Pool nearby shade predictions inside a fill, keeping single-pixel
    // outlines, highlights and droplets at full resolution.
    if (best === 2 || best === 3) {
      let shade = 2 * (x[i + 2] - x[i + 3])
      for (const j of [i - 448, i + 448, i - 7, i + 7]) {
        if (j < 0 || j >= x.length) continue
        if (Math.max(x[j + 2], x[j + 3]) > Math.max(x[j], x[j + 1], x[j + 5]))
          shade += x[j + 2] - x[j + 3]
      }
      best = shade > 0 ? 2 : 3
    }
    pixels += "ABCDEFG"[best]
  }
  return pixels
}

function color(hue, saturation, light) {
  return [0, 8, 4].map(offset => {
    const k = (offset + hue / 30) % 12
    const a = saturation * Math.min(light, 1 - light)
    const channel = light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(255 * channel).toString(16).padStart(2, "0")
  }).join("")
}

function palette(hue) {
  return ["000000", "0c295e", color(hue + 4, 0.72, 0.48), color(hue, 0.94, 0.60),
    color(hue - 11, 0.99, 0.77), "ffffff", "ff90a2"].join("")
}

// The small model has no language encoder. A theme affects the colors only.
export function paintWhales(theme = "") {
  const accents = [/mint|forest|green|leaf/i, /pink|rose|blossom/i, /gold|sunset|orange/i,
    /violet|purple|lavender/i, /ocean|sky|blue|sea/i]
  const tint = [...theme].reduce((n, ch) => (31 * n + ch.charCodeAt(0)) % 360, 0)
  const base = [166, 332, 32, 267, 208][accents.findIndex(re => re.test(theme))] ?? (theme ? tint : 213)
  const spread = randomInt(20, 48)
  return [base, base - spread, base + spread].map(h => {
    const hue = (h + randomInt(-8, 9) + 360) % 360
    return "whale:art1:64:48:" + palette(hue) + ":" + raster()
  })
}
