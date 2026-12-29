import { decodeLook, type Look } from "./whale-look"

// Body, shadow and soft backdrop in the same order as the versioned palette.
const tones = [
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
const accents = ["#ffca40", "#ff91b7", "#fff0ce", "#69e7fa", "#bf91ff", "#7ade82", "#ff7252", "#daff75"]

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
const eyes = [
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
function blend(a: string, b: string, amount: number) {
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

function sprite([color, hat, mark, eye, tail, accent]: Look, seed: number) {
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
      (outline ? path(ink, Object.values(parts).join(""), 3) : "") +
      Object.entries(parts)
        .map(([k, d]) => path(palette[k], d))
        .join("")
    )
  }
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

const cache = new Map<string, string>()
export function whaleBackground(picture?: string) {
  const decoded = decodeLook(picture)
  return decoded ? tones[decoded.features[0]][2] : undefined
}
export function whaleSrc(face: number, picture?: string) {
  const decoded = decodeLook(picture)
  if (!picture || !decoded) return "/buddy" + face + ".svg"
  let src = cache.get(picture)
  if (!src) {
    src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(sprite(decoded.features, decoded.seed))
    if (cache.size >= 96) cache.delete(cache.keys().next().value!)
    cache.set(picture, src)
  }
  return src
}
