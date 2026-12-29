import { randomInt } from "node:crypto"
import { execFile } from "node:child_process"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"
import sharp from "sharp"

const run = promisify(execFile)
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
const prompt = "pixel art, (cute baby whale:1.15), whale spouting white water, small fountain on head, simple navy outline, rounded blue whale, raised tail, shiny black dot eye and pink cheek, white belly, cheerful, flat bright colors, clean pixel edges, side view, 16 bit game sprite, plain sky blue background, PIXARFK"
const negative = "blurry, realism, grainy, stripes, complex details, muted colors, gradient, extra eyes, cropped, text, letters, multiple animals, background scenery, hat, clothes, person, decoration"
const width = 64, height = 48, scale = 8
const tile = width * scale, rows = height * scale
const raw = { width, height, channels: 4 }

// Guide the sampler with the whole spouting whale, never an accessory bank.
// Each cell has different proportions, pose and color conditioning.
export async function referenceSheet(target) {
  const icon = fileURLToPath(new URL("../../public/blue-spout.png", import.meta.url))
  const frames = []
  const shift = randomInt(-8, 9)
  for (let i = 0; i < 3; i++) {
    const w = randomInt(460, 493), h = randomInt(320, 359)
    const input = await sharp(icon).resize(w, h, { fit: "fill", kernel: "nearest" })
      .modulate({ hue: shift + (i === 0 ? 0 : (i === 1 ? -1 : 1) * randomInt(18, 48)) })
      .png().toBuffer()
    frames.push({ input, left: i * tile + Math.floor((tile - w) / 2), top: Math.floor((rows - h) / 2) })
  }
  await sharp({ create: { width: tile * 3, height: rows, channels: 3, background: "#9cd4f8" } })
    .composite(frames).png().toFile(target)
}

// Sample the background at the edges. Remove only connected sky, preserving
// the droplets, white belly and eye highlights even when they are one pixel.
function cutPaper(rgba) {
  const outside = new Uint8Array(width * height)
  const queue = []
  const bg = [0, 1, 2].map(c => {
    const border = Array.from({ length: width }, (_, i) => rgba[i * 4 + c])
    return border.sort((a, b) => a - b)[width / 2]
  })
  function visit(i) {
    if (outside[i]) return
    const j = 4 * i
    if (Math.abs(rgba[j] - bg[0]) > 49 || Math.abs(rgba[j + 1] - bg[1]) > 48 ||
        Math.abs(rgba[j + 2] - bg[2]) > 48 || rgba[j] > 215) return
    outside[i] = 1
    queue.push(i)
  }
  for (let i = 0; i < outside.length; i++) {
    if (i < width || i >= outside.length - width || i % width === 0 || i % width === width - 1) visit(i)
  }
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n]
    if (i % width) visit(i - 1)
    if (i % width < width - 1) visit(i + 1)
    if (i >= width) visit(i - width)
    if (i + width < outside.length) visit(i + width)
  }
  if (queue.length < outside.length * 0.12 || queue.length > outside.length * 0.9)
    throw Error("Missing image silhouette")
  for (const i of queue) rgba[4 * i + 3] = 0
}

async function packArtwork(rgba) {
  cutPaper(rgba)
  // PNG supports 1/2/4/8-bit indices. Keep flat fills and sharp pixel edges.
  const indexed = await sharp(rgba, { raw }).png({ palette: true, colours: 16, dither: 0 }).toBuffer()
  const pixels = await sharp(indexed).ensureAlpha().raw().toBuffer()
  const colors = new Map()
  let data = ""
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) { data += alphabet[0]; continue }
    const color = pixels.toString("hex", i, i + 3)
    if (!colors.has(color)) colors.set(color, colors.size + 1)
    data += alphabet[colors.get(color)]
  }
  if (colors.size < 2 || colors.size > 63) throw Error("Invalid palette size " + colors.size)
  return "whale:art1:" + width + ":" + height + ":000000" + [...colors.keys()].join("") + ":" + data
}

export async function packSheet(file) {
  const sheet = sharp(file)
  const meta = await sheet.metadata()
  if (meta.width !== 3 * tile || meta.height !== rows) throw Error("Incomplete sheet")
  return Promise.all([0, 1, 2].map(async i => {
    // The diffusion decoder uses 8-pixel cells. Take the center of each
    // cell so no surrounding white or neighboring color bleeds into it.
    const rgba = await sheet.clone().extract({ left: i * tile, top: 0, width: tile, height: rows })
      .resize(width, height, { kernel: "nearest" }).modulate({ saturation: 1.12 })
      .ensureAlpha().raw().toBuffer()
    return packArtwork(rgba)
  }))
}

export async function drawWhales(dir, theme, signal) {
  if (typeof theme !== "string" || !/^[a-zA-Z ,]{0,128}$/.test(theme)) throw Error("Invalid theme")
  const root = resolve(tmpdir())
  const cwd = await mkdtemp(join(root, "jingyu-paint-"))
  try {
    await referenceSheet(join(cwd, "guide.png"))
    await writeFile(join(cwd, "prompt.txt"), [prompt, theme, "<lora:pixel:0.34>"].filter(Boolean).join(", "))
    await run(join(dir, "runtime", process.platform === "win32" ? "sd-cli.exe" : "sd-cli"), [
      "-m", join(dir, "DreamShaper8_LCM.safetensors"), "--lora-model-dir", dir,
      "--backend", "te=cpu", "--vae-tiling", "--attn-type", "flash", "--type", "q8_0", "-t", "6",
      "--sampling-method", "lcm", "--scheduler", "lcm", "--steps", "10", "--cfg-scale", "1.55",
      "-s", String(randomInt(0x7fffffff)), "-W", String(3 * tile), "-H", String(rows),
      "-i", "guide.png", "--strength", "0.34",
      "--prompt-file", "prompt.txt", "-n", negative, "-o", "painted.png",
    ], { cwd, windowsHide: true, timeout: 100000, signal })
    return await packSheet(join(cwd, "painted.png"))
  } finally {
    if (dirname(cwd) === root && cwd.startsWith(join(root, "jingyu-paint-")))
      await rm(cwd, { recursive: true, force: true })
  }
}
