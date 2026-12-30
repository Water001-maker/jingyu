import { artAlphabet, decodeArt, decodeLook, type Look } from "./whale-look"

// Body, shadow and soft backdrop in the same order as the versioned palette.
export const tones = [
  ["#39cebc", "#158c9a", "#d4faf1"],
  ["#458eff", "#2957be", "#ddedff"],
  ["#af87f7", "#7552c4", "#efe5ff"],
  ["#ff99b2", "#d6568b", "#ffe5ec"],
  ["#ffc552", "#e78237", "#fff0c5"],
  ["#596ab6", "#374386", "#e1e8ff"],
  ["#ff7569", "#cf4961", "#ffe1d9"],
  ["#c9edfc", "#7ab6e4", "#dff6fe"],
  ["#94d564", "#519a76", "#edfade"],
  ["#8a6cda", "#543f9d", "#e7e4ff"],
  ["#d59a76", "#a36356", "#ffead7"],
  ["#50c7fc", "#2784ce", "#d9f6ff"],
]
export const accents = ["#ffca40", "#ff91b7", "#fff0ce", "#69e7fa", "#bf91ff", "#7ade82", "#ff7252", "#daff75"]

// Two-pixel stitches. Dots are transparent. Stamp a one-pixel ink outline
// around each accessory so it stays legible over light and dark seas.
const hats = [
  ["B.........B", "BB.......BB", "BWB.....BWB", "BPWB...BWPB", "BPPBBBBBPPB", "BBSBBBBBSBB"],
  ["...WWWWW...", "WWWWWAWWWWW", "WWWADADAWWW", ".WWWWAWWWW.", ".DDDDDDDDD.", "..AAAAAAA..", "....DDDDD.."],
  ["........LLL", "GGG...LLLLG", "GLLGG.LLGG.", ".GGGLGLG...", "....GGG....", ".....G.....", ".....G....."],
  ["......AAA..", "....VVV.A..", "...VHVV....", "..VVVVVV...", "..AAAAAA...", ".VVVVVVVV..", "VVVHHVVVVVV"],
  [".....A.....", "A...AWA...A", "AA.AAAAA.AA", "AAAAAAAAAAA", "AAPAACAAPAA", ".YYYYYYYYY.", ".AAAAAAAAA."],
  ["....WWW....", "...WWWWW...", ".WWWYYYWWW.", ".WWAYWYAWW.", ".WWWYYYWWW.", "..WWWWWWW..", ".GG.WWW.GG."],
  [
    "..DDDDDDD..",
    ".DDAAAAADD.",
    "DD.......DD",
    "D.........D",
    "DA.......AD",
    "DAA.....AAD",
    "DWA.....AWD",
    "DAA.....AAD",
  ],
  [".....DD....", "...AAAAAA..", ".AAWAAAAAA.", "AAWAAAAAAAA", "AAAAAAAAAAA", ".DDDDDDDD.."],
  ["AAA.....AAA", "AWAA...AAWA", "AAWAA.AAWAA", "AAADWWWDAAA", "AAADWWWDAAA", "AAAA...AAAA", "AAA.....AAA"],
  [".....W.....", "....WWC....", "...WWWCC...", "..WWWWCCC..", "WWWWWWWWWWW", ".CAAAAAAAC.", "..CCCCCCC.."],
  [".....GGLLL.", "...L.GGGG..", "...YYYYY...", "..YWWYYYY..", "..YWYYYYY..", "..YYYYYYY..", "...OOOOO..."],
  ["....YYY....", "..YYY....A.", "..YY....AAA", ".YYY.....A.", ".YYYY....Y.", "..YYYYYYY..", "....YYY...."],
  ["..DD...DD..", ".ACCAAACCA.", "ACWCCACCWCC", "ACCCCACCCCA", ".ACC...CCA.", "..DD...DD.."],
  [
    "........OOO",
    ".......OOWO",
    "......OWWO.",
    ".....OWWO..",
    "....CCCO...",
    "..AAACC....",
    ".AWAAA.....",
    "AAAA.......",
  ],
  ["....AAA....", "..AWAAAAA..", ".AWWAAAWAA.", "AAAAAAWWAAA", "AAAAAAAAAAA", "...WWWWW...", "...WCCWW..."],
  [
    ".....A.....",
    "....AWA....",
    "....AAA....",
    "AAAAAAAAAAA",
    ".AAAYYYAAA.",
    "...AAAAA...",
    "..AAA.AAA..",
    "..A.....A..",
  ],
]

const markings = [
  ["...X...", "..XXX..", "XXXXXXX", "..XXX..", "...X..."],
  ["..XX..", "X.XX.X", "XXWWXX", "..XX..", ".XXXX."],
  [".XX.XX.", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."],
  ["..XX..X", ".XXXX.X", "XX..XX.", ".......", "..XX..."],
  ["XX...X", "XX....", "...XX.", "...XX.", "X....."],
  ["..XXX.", ".XX...", "XX....", "XXX..X", ".XXXX."],
  ["...XXX", "..XXX.", ".XXXX.", "..XX..", ".XX..."],
  [".X.X.X.", "XWXWXWX", "XWXWXWX", ".XXXXX.", "..XXX.."],
]
export const eyes = [
  [".DDD.", "DDWWD", "DDWDD", "DDDDD", ".DDD."],
  ["..DD..", ".DDDD.", "DD..DD", "D....D"],
  [".DDD.", "DDWDD", "DWWWD", "DDWDD", ".DDD."],
  ["......", "D....D", "DD..DD", ".DDDD."],
  [".....", ".DDD.", ".DDD.", ".DDD."],
  ["DD....", ".DDDD.", "..DDD.", "..DDD."],
]

// Separate flukes meet the same tail stock at (50, 29).
const tails = [
  "M39 16h6v2h4v3h3v-3h3v-2h7v6h-2v3h-3v2h-4v4h-6v-4h-4v-3h-2v-3h-2Z",
  "M39 18h2v-2h7v2h2v2h2v-2h2v-2h6v2h2v6h-2v2h-3v2h-4v3h-6v-3h-3v-2h-3v-2h-2Z",
  "M42 13h4v2h3v4h2v3h2v-3h4v-2h5v3h-2v3h-2v2h-3v2h-2v4h-6v-5h-3v-3h-2v-5h-2v-3h2Z",
  "M39 19h2v-2h6v2h2v3h3v-3h2v-2h6v2h2v6h-2v2h-7v4h-6v-4h-6v-2h-2Z",
]
export function blend(a: string, b: string, amount: number) {
  return (
    "#" +
    [1, 3, 5]
      .map((i) => {
        const start = parseInt(a.slice(i, i + 2), 16)
        return Math.round(start + (parseInt(b.slice(i, i + 2), 16) - start) * amount)
          .toString(16)
          .padStart(2, "0")
      })
      .join("")
  )
}

// On a 32 × 26 grid a cell is one chunky stitch. Small facial details and
// highlights are stitched afterwards at twice that resolution.
function swim(
  [color, hat, mark, eye, tail, accent]: Look,
  seed: number,
  faceLeft: boolean,
  palette: Record<string, string>,
  stamp: (x: number, y: number, rows: string[], scale?: number, outline?: boolean) => string,
) {
  let state = seed
  function pick(count: number) {
    // Mix before sampling so adjacent seeds change more than the direction.
    state = (state + 0x9e3779b9) >>> 0
    let z = Math.imul(state ^ (state >>> 16), 0x21f0aaad)
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97)
    return ((z ^ (z >>> 15)) >>> 0) % count
  }
  const build = seed % 3
  const [base, shade] = tones[color]
  const trim = accents[accent]
  const coat = blend(base, pick(2) ? trim : "#65dfff", pick(23) / 100)
  const dark = blend(shade, "#283479", pick(22) / 100)
  Object.assign(palette, {
    B: coat, S: dark, M: blend(coat, dark, 0.46), T: blend(coat, trim, 0.46),
    I: blend(coat, "#ffffff", 0.51), U: blend("#daefff", coat, 0.2),
    X: color === 7 ? blend(trim, dark, 0.56) : blend(trim, "#fffdee", 0.28),
    P: blend("#ff859c", trim, 0.19),
  })
  const grid = Array.from({ length: 26 }, () => Array<string>(32).fill("."))
  const put = (x: number, y: number, token: string) => {
    if (x >= 1 && x <= 30 && y >= 1 && y <= 24) grid[y][x] = token
  }
  // The flukes sit on the end of a rising, tapering quadratic tail stock.
  const cx = 10 + pick(2)
  const top = 8 + pick(2)
  const height = [15, 11, 13][build] + pick(2)
  const cy = top + Math.floor(height / 2)
  const tx = 24 + pick(3)
  const ty = [13, 12, 10][build] + pick(3)
  const bend = cy + 5 + pick(4)
  const tip = pick(2) ? "T" : "I"
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, r = 1 - t
    const px = 15 * r * r + 2 * r * t * tx + t * t * tx
    const py = (cy + 1) * r * r + 2 * r * t * bend + t * t * ty
    const width = 1.55 + 2.8 * r * r
    for (let y = Math.floor(py - width); y <= py + width; y++) {
      for (let x = Math.floor(px - width); x <= px + width; x++) {
        if (Math.hypot(x - px, y - py) <= width)
          put(x, y, y > py + width * 0.48 || x > px + width * 0.5 ? "S" : "B")
      }
    }
  }
  for (const sign of [-1, 1]) {
    const span = 4 + pick(2)
    const lift = [5, 3, sign < 0 ? 7 : 3, 2][tail] + pick(2)
    for (let i = 0; i <= span; i++) {
      const t = i / span
      const y = ty - Math.round(lift * (1 - (1 - t) ** 1.55))
      const round = Math.sin(t * Math.PI)
      const width = Math.round([1 - t + round, 0.85 + 1.9 * round, 1 - t + 0.85 * round, 1 + round][tail])
      for (let d = -width; d <= width; d++) {
        put(tx + sign * i, y + d, d === -width ? tip : d === width ? "S" : t > 0.65 ? "T" : "B")
      }
    }
  }
  // Independently curve the forehead, back and underside. A higher power
  // squares off the snout while a lowered rear makes a diving pose.
  const right = [9, 11, 10][build] + pick(2)
  const brow = 2 + pick(12) / 10
  const tilt = pick(3) + (build === 2 ? 1 : 0)
  const pattern = pick(5)
  const phase = pick(6)
  const mouth = cy + 2
  const browLine: number[] = []
  for (let x = 1; x <= cx + right; x++) {
    const dx = (x - cx) / (x < cx ? cx - 0.3 : right + 0.3)
    const arc = Math.sqrt(1 - Math.abs(dx) ** (dx < 0 ? brow : 1.85))
    const high = Math.round(cy - arc * (cy - top) + Math.max(0, dx) * tilt)
    const low = Math.min(23, Math.round(cy + arc * (height - (cy - top)) + Math.max(0, dx)))
    browLine[x] = high
    for (let y = high; y <= low; y++) {
      const depth = y - high
      const belly = mouth + Math.max(0, Math.floor((x - cx + 3) * 0.49))
      const band = (x + phase + Math.floor(depth / 2)) % 5
      let pigment = "B"
      if (depth < 4 || x > cx + 5) {
        if (pattern === 0 && band < 2) pigment = "M"
        if (pattern === 1 && depth < 2 + Math.round(Math.sin(x))) pigment = "T"
        if (pattern === 2 && (x + y + phase) % 6 < 2) pigment = "I"
        if (pattern === 3 && pick(5) === 0) pigment = "T"
        if (pattern === 4 && depth < 2) pigment = "M"
      }
      if (x <= cx && depth === 0) pigment = "I"
      if (low - y < 2) pigment = "S"
      if (y >= belly) pigment = low - y < 2 ? "U" : "W"
      put(x, y, pigment)
    }
  }
  const ex = 11 + pick(4), ey = cy * 2 - 4 + pick(2)
  const fin = 2 * cx + 3 + pick(4)
  const finRows = ["IIB.", "BBBM", ".MMS", "..S."].map((row, i) =>
    ".".repeat(build === 1 ? i : Math.floor(i / 2)) + row,
  )
  const hatX = 2 * cx - 11 + pick(5) - 1
  const hatY = top * 2 + 2 - hats[hat].length * 2
  const flip = build === 1 || (build === 2 && pick(2))
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 52" shape-rendering="crispEdges">',
    flip && !faceLeft ? '<g transform="translate(64 0) scale(-1 1)">' : "<g>",
    stamp(0, 0, grid.map(row => row.join("")), 2, true),
    stamp(7, browLine[4] * 2 + 2, ["..WWW", "WWW.."]),
    stamp(ex, ey, eyes[eye]),
    stamp(ex + 4, ey + 5, ["PWPWP", "PPPPP"]),
    stamp(2, mouth * 2 - 1, pick(2) ? ["DD.....D", ".DDDDDD."] : ["DD...DD", ".DDDDD.", "..PPP.."]),
    stamp(2 * cx + 4 + pick(4), cy * 2 - 5 + pick(2), markings[mark]),
    stamp(fin, Math.min(39, mouth * 2), finRows, 2, true),
    stamp(hatX, hatY, hats[hat], 2, true),
    "</g></svg>",
  ].join("")
}

function sprite(features: Look, seed: number, procedural: boolean, faceLeft: boolean) {
  const [color, hat, mark, eye, tail, accent] = features
  const [base, shade] = tones[color]
  const ink = "#173663",
    white = "#ffffff",
    detail = accents[accent]
  const coat = blend(base, detail, (seed & 31) / 196)
  const light = blend(coat, white, 0.52)
  const palette: Record<string, string> = {
    W: white,
    B: coat,
    S: shade,
    D: "#14294d",
    A: detail,
    C: "#9ae3fc",
    P: "#ff96aa",
    X: blend(detail, white, 0.36),
    G: "#329165",
    L: "#90ed74",
    Y: "#ffbf34",
    O: "#ec743a",
    V: "#7763bb",
    H: "#bda0fe",
  }
  const path = (fill: string, d: string, outline = 0) =>
    '<path fill="' +
    fill +
    '" ' +
    (outline ? 'stroke="' + ink + '" stroke-width="' + outline + '" paint-order="stroke" ' : "") +
    'd="' +
    d +
    '"/>'
  function stamp(x: number, y: number, rows: string[], scale = 1, outline = false) {
    const parts: Record<string, string> = {}
    // A solid silhouette only needs the outer spans. Duplicating all the
    // coloured stitches in the stroke layer nearly doubles a textured whale.
    let mask = ""
    if (procedural && outline) {
      const solid = rows.map(row => row.replace(/[^.]/g, "#"))
      for (let j = 0; j < solid.length; ) {
        const line = solid[j], top = j++
        while (solid[j] === line) j++
        for (const span of line.matchAll(/#+/g)) {
          const left = x + span.index * scale
          mask += "M" + left + " " + (y + top * scale) + "h" + span[0].length * scale +
            "v" + (j - top) * scale + "H" + left + "Z"
        }
      }
    }
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; ) {
        const token = row[i],
          start = i++
        while (row[i] === token) i++
        if (token !== ".")
          parts[token] =
            (parts[token] || "") +
            "M" +
            (x + start * scale) +
            " " +
            (y + j * scale) +
            "h" +
            (i - start) * scale +
            "v" +
            scale +
            "H" +
            (x + start * scale) +
            "Z"
      }
    })
    return (
      (outline ? path(ink, mask || Object.values(parts).join(""), 3) : "") +
      Object.entries(parts)
        .map(([k, d]) => path(palette[k], d))
        .join("")
    )
  }
  if (procedural) return swim(features, seed, faceLeft, palette, stamp)
  const spots = Array.from({ length: 4 }, (_, i) => {
    const part = seed >>> (8 + i * 6)
    const size = 1 + (part & 1)
    const x = 18 + i * 4 + ((part >> 1) & 1),
      y = 19 + ((part >> 2) & 3) + (i === 3 ? 1 : 0)
    return path(part & 32 ? light : shade, "M" + x + " " + y + "h" + size + "v" + size + "h-" + size + "Z")
  })
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 52" shape-rendering="crispEdges">',
    path(coat, tails[tail], 4),
    path(light, tail === 2 ? "M43 16h3v3h-3ZM55 21h3v2h-3Z" : "M42 19h4v2h-4ZM55 19h4v2h-4Z"),
    path(detail, "M45 22h3v2h-3ZM54 22h3v2h-3Z"),
    path(
      shade,
      "M3 28h2v-5h3v-3h4v-2h5v-2h12v1h5v2h3v2h3v3h2v4h2v3h4v-3h5v5h-2v4h-3v3h-4v2h-5v2h-6v2H15v-1h-5v-2H7v-3H5v-3H3Z",
      4,
    ),
    path(coat, "M3 28h2v-5h3v-3h4v-2h5v-2h12v1h5v2h3v2h3v3h2v4h2v3h4v2h-4v2h-6v2h-7v2H7v-2H3Z"),
    path(light, "M3 30v-2h2v-5h3v-3h4v-2h5v-2h12v1h5v2H16v2h-5v2H8v3H6v4Z"),
    path(white, "M9 23h4v2H9ZM13 21h3v2h-3Z"),
    ...spots,
    path("#c8ecfb", "M3 35h16v1h5v2h5v2h5v2h5v2h-6v2H15v-1h-5v-2H7v-3H5v-3H3Z"),
    path(white, "M3 35h16v1h5v2h4v2h3v2H16v1h-6v-1H7v-2H5v-3H3Z"),
    path(ink, "M3 34h4v1h2v-1h2v2H9v1H6v-1H3Z"),
    stamp(12, 28, eyes[eye]),
    path("#ff90a6", "M17 33h5v2h-5Z"),
    path("#ffcfcd", "M18 33h1v1h-1ZM20 33h1v1h-1Z"),
    stamp(27 + ((seed >> 5) & 3), 26, markings[mark]),
    path(shade, "M25 35h4v2h3v2h3v2h-2v1h-5v-1h-2v-2h-1Z", 3),
    path(light, "M25 35h4v2h3v1h-5v-1h-2Z"),
    stamp(12, 18 - hats[hat].length * 2, hats[hat], 2, true),
    "</svg>",
  ].join("")
}

// Trace exact horizontal runs in the model's raster. Each colour needs at
// most one path and transparent pixels never draw over the surrounding sea.
function renderArt({ width, height, palette, pixels }: NonNullable<ReturnType<typeof decodeArt>>) {
  const paths = palette.map(() => "")
  const counts = palette.map(() => 0)
  let dominant = 1
  for (let y = 0; y < height; y++) {
    const row = y * width
    for (let x = 0; x < width; ) {
      const start = x++, token = pixels[row + start]
      while (x < width && pixels[row + x] === token) x++
      if (token === "A") continue
      const index = artAlphabet.indexOf(token)
      counts[index] += x - start
      if (counts[index] > counts[dominant]) dominant = index
      paths[index] += `M${start} ${y}h${x - start}`
    }
  }
  const strokes = paths.map((d, i) => d ? `<path stroke="#${palette[i]}" d="${d}"/>` : "").join("")
  // Keep tall images inside the avatar. Equal, whole-pixel margins avoid
  // shifting the original columns by half a pixel on odd widths.
  const margin = Math.max(0, Math.ceil((height - width) / 2))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width + 2 * margin}" height="${height}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges"><g fill="none" transform="translate(0 .5)">${strokes}</g></svg>`
  // In the classic raster, ink often covers more area than the coat.
  const classic = width === 64 && height === 52 && palette[1] === "16345f" && palette.length > 2
  return { svg, background: classic ? blend("#" + palette[2], "#ffffff", 0.78) : blend("#" + palette[dominant], "#eff8ff", 0.82) }
}

const cache = new Map<string, { src: string; background: string }>()
function renderPicture(picture?: string, faceLeft = false) {
  if (!picture) return
  const key = (faceLeft ? "left:" : "original:") + picture
  const cached = cache.get(key)
  if (cached) return cached
  const art = decodeArt(picture)
  let drawing
  if (art) drawing = renderArt(art)
  else {
    const decoded = decodeLook(picture)
    if (!decoded) return
    drawing = {
      svg: sprite(decoded.features, decoded.seed, decoded.version === 2, faceLeft),
      background: tones[decoded.features[0]][2],
    }
  }
  const image = {
    src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(drawing.svg),
    background: drawing.background,
  }
  if (cache.size >= 96) cache.delete(cache.keys().next().value!)
  cache.set(key, image)
  return image
}
export function whaleBackground(picture?: string) {
  return renderPicture(picture)?.background
}
// Native swimming bends the right-hand tail. Keep the RNG stream and the
// original avatar unchanged, skipping only the final procedural reflection.
export function whaleSrc(face: number, picture?: string, faceLeft = false) {
  return renderPicture(picture, faceLeft)?.src ?? "/buddy" + face + ".svg"
}
