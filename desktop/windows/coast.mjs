// Draw each scene once at a low resolution. The same landscape supplies its
// small game cartridge, the full playfield and the return postcard.
const scenes = new Map()
const skies = {
  run: ["#55b4ed", "#ffedd2", "#64cedd", "#148dbc", "#5789ac", "#397798", "#ffedaa"],
  rain: ["#292563", "#9f82d6", "#696dc1", "#22295d", "#625899", "#403a81", "#fff4c4"],
  shells: ["#ff9184", "#ffeaba", "#5fcdd4", "#2186ab", "#a094a8", "#6c7394", "#ffffcd"],
  sling: ["#747ada", "#ffd6b1", "#a393d7", "#45479a", "#796da6", "#535090", "#ffeda6"],
  baseball: ["#6ad6ea", "#ffedbe", "#59d1be", "#24899d", "#559fa7", "#31788a", "#fffad1"],
  fetch: ["#fc8d83", "#ffdf91", "#ffae91", "#ca5781", "#ba6e8b", "#8f5077", "#fff8c2"],
  letter: ["#ed7598", "#ffdf95", "#fb988e", "#a2508d", "#a85f94", "#653d79", "#fffacc"],
  home: ["#246abb", "#87e9ed", "#2aaac8", "#15488b", "#348cb4", "#2e639a", "#ffeb99"],
}
function paint(kind, w, h) {
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext("2d")
  let seed = kind.charCodeAt(1) * 217 + 12
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const rect = (x, y, width, height, color) => {
    c.fillStyle = color
    c.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height))
  }
  const fade = (y, len, a, b) => {
    const gradient = c.createLinearGradient(0, y, 0, y + len)
    gradient.addColorStop(0, a)
    gradient.addColorStop(1, b)
    rect(0, y, w, len, gradient)
  }
  const dot = (x, y, r, color) => {
    for (let j = -r; j <= r; j++) {
      const half = Math.floor(Math.sqrt(r * r - j * j))
      rect(x - half, y + j, half * 2 + 1, 1, color)
    }
  }
  const stars = (n, limit) => {
    for (let i = 0; i < n; i++) {
      const x = rnd() * w,
        y = rnd() * limit
      rect(x, y, 1, 1, "#fffff6bb")
      if (i % 9 === 0) {
        rect(x - 1, y, 3, 1, "#fff5bd")
        rect(x, y - 2, 1, 5, "#fff5bd")
      }
    }
  }
  if (kind === "dive") {
    fade(0, h, "#28c7c4", "#132f71")
    for (let x = 0; x < w; x += 18) {
      const len = rnd() * h * 0.68 + 12
      for (let j = 0; j < len; j++) rect(x - j * 0.4, j, 6 + Math.floor(rnd() * 2), 1, "#a9ffef18")
    }
    for (let i = 0; i < 45; i++) {
      const x = rnd() * w,
        y = rnd() * h
      rect(x, y, 2, 1, "#b0f3fa66")
      if (i % 3 === 0) {
        rect(x - 1, y + 1, 1, 2, "#d1fcff66")
        rect(x + 2, y + 1, 1, 2, "#d1fcff66")
        rect(x, y + 3, 2, 1, "#d1fcff66")
      }
    }
    for (let i = 0; i < 2; i++)
      for (let x = 0; x < w; x += 3) {
        const y = h * (0.8 + i * 0.1) + Math.sin(x * 0.055) * h * 0.06 + rnd() * 4
        rect(x, y, 3, h, i ? "#132955" : "#154679")
        if (rnd() < 0.24)
          for (let j = 0, jm = rnd() * h * 0.12; j < jm; j++)
            rect(x + Math.sin(j * 0.4) * 2, y - j, 2, 1, i ? "#1c6186" : "#175080")
      }
    for (let i = 0; i < 12; i++) {
      const x = rnd() * w,
        y = h * 0.16 + rnd() * h * 0.54
      rect(x, y, 5, 2, "#1e699677")
      rect(x - 2, y - 1, 2, 4, "#1e699677")
    }
    return canvas
  }
  const [high, low, water, deep, far, near, sun] = skies[kind]
  const night = kind === "rain",
    banner = kind === "home"
  const horizon = Math.round(h * (banner ? 0.72 : 0.61))
  fade(0, horizon, high, low)
  fade(horizon, h - horizon, water, deep)
  if (night || kind === "sling" || banner) stars(Math.round(w / 3), horizon)
  const xSun = w * (banner ? 0.7 : kind === "sling" ? 0.25 : 0.72),
    ySun = horizon - h * (night ? 0.28 : 0.15)
  const radius = Math.max(5, Math.round(h * 0.11))
  if (night) {
    // Clip the crescent and its halo against the sky, leaving the gradient intact.
    for (const [r, color] of [
      [radius + 4, "#fff4c41a"],
      [radius + 2, "#fff4c433"],
      [radius, sun],
    ]) {
      for (let y = -r; y <= r; y++) {
        const half = Math.floor(Math.sqrt(r * r - y * y))
        for (let x = -half; x <= half; x++) {
          if (Math.hypot(x - radius * 0.45, y + radius * 0.34) > radius * 0.95)
            rect(xSun + x, ySun + y, 1, 1, color)
        }
      }
    }
  } else {
    dot(xSun, ySun, radius + 5, "#ffffec21")
    dot(xSun, ySun, radius + 2, "#ffffeb40")
    dot(xSun, ySun, radius, sun)
  }
  for (let i = 0; i < 9; i++) {
    const x = rnd() * w,
      y = horizon * (0.24 + 0.61 * rnd()),
      l = 6 + rnd() * w * 0.12
    const a = night ? "#bfaae054" : "#fffbf197"
    rect(x, y, l, 2, a)
    rect(x + l * 0.2, y - 2, l * 0.34, 2, a)
    rect(x + l * 0.29, y - 4, l * 0.15, 2, a)
    rect(x + l + 2, y, 4, 1, a)
  }
  for (let layer = 0; layer < 2; layer++) {
    for (let x = 0; x < w; x += 2) {
      const d = Math.abs(x / w - 0.51) * 2
      const peak =
        h *
        (0.04 + 0.25 * d * d) *
        (0.55 + 0.3 * Math.sin(x * 0.071 + 2 * layer) + 0.15 * Math.cos(x * 0.13 + layer))
      const ht = Math.floor(peak * (layer ? 0.67 : 1) + rnd() * 1.6)
      rect(x, horizon - ht + layer * 3, 2, ht + 1, layer ? near : far)
    }
  }
  for (let i = 0; i < w * 0.8; i++) {
    const x = rnd() * w,
      y = horizon + 4 + rnd() * (h - horizon - 5)
    rect(x, y, 2 + rnd() * 9, 1, i % 3 === 0 ? "#e3fcff62" : "#183e7129")
  }
  for (let i = 0; i < 52; i++) {
    const y = rnd() * (h - horizon)
    rect(xSun + (rnd() - 0.5) * (radius * 1.25 + y * 0.48) - 3, horizon + y, 1 + rnd() * 7, 1, "#fff5afaa")
  }
  const bx = Math.round(w * (kind === "sling" ? 0.77 : banner ? 0.88 : 0.13)),
    base = horizon + 5
  const k = h > 110 ? 2 : 1,
    ink = "#263b69"
  function block(x, y, a, b, color) {
    rect(bx + x * k, base + y * k, a * k, b * k, color)
  }
  for (let i = 0; i < 14; i++) block(-13 + i * 2, -Math.floor(3 * Math.sin(i * 0.23)), 2, 5, near)
  block(-4, -15, 8, 13, ink)
  block(-3, -14, 6, 12, "#fff4cc")
  block(1, -14, 2, 12, "#c9bdd2")
  block(-3, -10, 6, 3, "#ef5d54")
  block(-1, -6, 2, 4, ink)
  block(-5, -16, 10, 2, ink)
  block(-3, -21, 6, 5, ink)
  block(-2, -20, 4, 4, "#ffdf63")
  block(-1, -20, 1, 3, "#fffee5")
  block(-4, -22, 8, 2, ink)
  block(-3, -23, 6, 2, "#ed5e54")
  block(-1, -25, 2, 2, ink)
  block(5, -7, 6, 5, "#ffdab9")
  block(4, -8, 8, 2, "#ed6458")
  block(6, -5, 2, 3, ink)
  for (let i = 0; i < 3; i++) {
    const x = w * (0.41 + i * 0.06),
      y = h * (0.28 + Math.sin(i * 2) * 0.07)
    rect(x - 3, y, 2, 1, ink)
    rect(x - 1, y + 1, 2, 1, ink)
    rect(x + 1, y, 2, 1, ink)
  }
  if (!night && !banner) {
    const x = w * (kind === "shells" ? 0.77 : 0.57),
      y = h * 0.73
    rect(x - 6, y, 13, 1, ink)
    rect(x - 5, y + 1, 10, 1, ink)
    rect(x, y - 11, 1, 11, ink)
    for (let i = 1; i < 10; i++) rect(x - i * 0.6, y - 11 + i, Math.ceil(i * 0.6), 1, "#fff6d2")
    for (let i = 1; i < 7; i++) rect(x + 1, y - 8 + i, i * 0.7, 1, "#fa7365")
  }
  return canvas
}
export function coast(kind, w = 320, h = 192) {
  const id = kind + ":" + w + ":" + h
  if (!scenes.has(id)) scenes.set(id, paint(kind, w, h))
  return scenes.get(id)
}
