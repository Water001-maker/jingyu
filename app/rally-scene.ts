import { type Rally } from "./rally"

const ink = "#273c67"
const peach = "#ff774d"
const cream = "#fffacd"
const white = "#fffefa"
const teal = "#3af8dc"

export function drawRally(c: CanvasRenderingContext2D, round: Rally, image: HTMLImageElement, seconds: number) {
  c.imageSmoothingEnabled = false
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  const disk = (x: number, y: number, r: number, color: string) => {
    for (let i = -r; i <= r; i++) {
      const span = Math.round(Math.sqrt(r * r - i * i))
      box(x - span, y + i, 2 * span + 1, 1, color)
    }
  }
  // Dusk and a path of reflected light out to the horizon.
  const sky = ["#578cd5", "#71a3e4", "#8fbae9", "#abcbea", "#d3cdea", "#edcde0", "#ffcdbc", "#ffdb9a"]
  sky.forEach((color, i) => box(0, i * 10, 240, 10, color))
  disk(120, 64, 21, "#ffdc94")
  disk(120, 64, 18, cream)
  for (const [x, y, w] of [
    [-10, 29, 37],
    [37, 18, 22],
    [163, 36, 39],
    [201, 12, 18],
    [88, 56, 21],
  ]) {
    const dx = x + 3 * Math.sin(seconds / 8 + x)
    box(dx, y, w, 3, "#ffd2c6")
    box(dx + 6, y - 4, w * 0.56, 5, "#fff0db")
    box(dx + 10, y - 7, w * 0.3, 5, "#fff0db")
    box(dx - 5, y, w, 1, "#fff6df")
    box(dx + w + 2, y, 7, 2, "#ffcfc9")
  }
  for (const [x, y] of [
    [73, 36],
    [81, 30],
    [142, 47],
  ]) {
    box(x - 3, y, 2, 1, "#556299")
    box(x - 1, y + 1, 3, 1, "#556299")
    box(x + 2, y, 2, 1, "#556299")
  }
  for (let i = 0; i < 120; i++) {
    const h = Math.max(0, (1 - i / 86) * (14 + 6 * Math.sin(i * 0.14)))
    box(i, 79 - h, 1, h + 1, "#a393bf")
    box(239 - i, 78 - h * 0.8, 1, h + 2, "#978fc4")
  }
  // Pixel lighthouse on the breakwater.
  box(0, 75, 40, 5, "#665f9d")
  box(0, 71, 30, 6, "#665f9d")
  box(7, 68, 16, 5, "#5479a0")
  box(14, 44, 9, 29, ink)
  box(15, 45, 7, 26, white)
  for (const y of [51, 62]) box(15, y, 7, 5, "#ed6651")
  box(12, 45, 13, 2, ink)
  box(14, 40, 9, 5, ink)
  box(16, 41, 5, 4, "#ffed7d")
  box(13, 39, 11, 2, ink)
  box(15, 37, 7, 2, peach)
  box(17, 35, 3, 2, peach)
  box(0, 79, 240, 61, "#388cca")
  box(0, 79, 240, 8, "#9de2e7")
  box(0, 87, 240, 13, "#5bc7dc")
  box(0, 100, 240, 21, "#35afd0")
  box(0, 121, 240, 19, "#2b95c7")
  for (let i = 0; i < 94; i++) {
    const y = 81 + ((i * 17) % 58),
      x = ((i * 67) % 240) + Math.sin(seconds * 1.7 + i) * 3
    box(x, y, 2 + (i % 7), 1, Math.abs(x - 120) < 14 + (i % 8) ? "#ffe9b0" : i % 3 ? "#97e3e8" : "#66cadb")
  }
  for (let i = 0; i < 11; i++) box(100 + ((i * 11) % 24), 80 + i * 2, 14 + (i % 9), 1, "#fff2b5")
  const { phase, t, canHit, position: ball } = round
  const bounce = phase === "outgoing" && t < 0.22 ? Math.sin((t / 0.22) * Math.PI) : 0
  const lift =
    phase === "incoming" && t < 0.2 ? 1 - t / 0.2 : phase === "outgoing" ? Math.max(0, (t - 0.72) / 0.28) : 0
  const whaleY = 87 - 8 * lift + Math.sin(seconds * 2) * 1.6
  box(160, 115, 52, 3, "#2284b6")
  box(166, 118, 38, 1, "#72e3ed")
  if (image.complete && image.naturalWidth) {
    const scale = Math.min(63 / image.naturalWidth, 52 / image.naturalHeight)
    const width = Math.round(image.naturalWidth * scale),
      height = Math.round(image.naturalHeight * scale)
    c.drawImage(image, Math.round(187 - width / 2), Math.round(whaleY - height / 2), width, height)
  }
  for (let i = 0; i < 7; i++) box(154 + 10 * i, 111 + 2 * Math.sin(i + seconds * 3), 8, 2, "#bbf9f8")
  // A striped life ring and a pair of inward arrows mark the playable window.
  const y = 110 - bounce * 7
  if (canHit) {
    box(20, 57, 52, 54, "#75ffdc68")
    for (let i = 0; i < 5; i++) {
      box(13 + i, 81 + i, 3, 10 - i * 2, cream)
      box(77 - i, 81 + i, 3, 10 - i * 2, cream)
    }
  }
  box(22, 118, 48, 3, "#2581ac")
  for (const [dy, w] of [
    [0, 36],
    [2, 44],
    [5, 48],
    [9, 42],
    [11, 34],
  ]) {
    box(46 - w / 2, y + dy, w, 4, ink)
  }
  box(26, y + 3, 40, 7, canHit ? teal : peach)
  box(29, y + 2, 34, 10, canHit ? teal : peach)
  box(32, y + 2, 6, 10, white)
  box(54, y + 2, 6, 10, white)
  box(35, y + 4, 22, 4, ink)
  box(37, y + 5, 18, 2, "#5ec7db")
  box(32, y + 12, 28, 1, "#a6695d")
  if (phase === "miss") {
    for (let i = 0; i < 8; i++) box(17 + 5 * i, 106 - ((i * 7) % 14), 2, 3, white)
  } else {
    const { x, y } = ball
    if (round.playing)
      for (let i = 1; i <= 3; i++) {
        disk(x + (phase === "incoming" ? 1 : -1) * i * 5, y - (2 * t - 1) * i * 7, 4 - i, "#fffad0a6")
      }
    disk(x, y, 9, ink)
    disk(x, y, 8, white)
    for (let i = -7; i <= 7; i++) {
      const width = Math.floor(Math.sqrt(64 - i * i))
      const d = Math.round(width * 0.55 * Math.sin(i * 0.22 + seconds * 5))
      box(x + d - 2, y + i, 5, 1, "#ff5851")
      box(x - width, y + i, Math.max(1, width * 0.46), 1, "#ffbf37")
    }
    box(x - 3, y - 5, 3, 2, white)
  }
  if (phase === "won" || bounce > 0 || lift > 0) {
    const count = phase === "won" ? 40 : 9
    for (let i = 0; i < count; i++) {
      const x = phase === "won" ? (i * 67) % 240 : (bounce ? 46 : 177) + i * 7 - 27
      const y = phase === "won" ? (i * 19 + seconds * 26) % 102 : 92 - ((i * 13) % 24)
      box(x, y, 2, 3, [white, teal, "#ffba39", "#ff6765"][i % 4])
    }
  }
}
