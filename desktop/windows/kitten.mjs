import { prepareSet } from "./atlas.mjs"
const { sin, cos, PI } = Math
const clip = (v) => Math.max(0, Math.min(1, v))
const smooth = (v) => clip(v) ** 2 * (3 - 2 * clip(v))
export function animalMotion({ act, progress: u = 0, touch, rest }) {
  const weight = touch || rest ? 0 : smooth(Math.min(u, 1 - u) * 7)
  const yarnWeight = act === "yarn" ? weight : 0
  const lick = (1 - cos(u * 10 * PI)) / 2
  const wash = act === "wash" ? weight : 0,
    turn = act === "groom" ? weight : 0,
    hiss = act === "hiss" ? weight : 0
  const cycle = (u * 4) % 1,
    flight = 4 * cycle * (1 - cycle)
  const reach = yarnWeight * (1 - smooth(Math.min(cycle, 1 - cycle) * 5))
  return { wash, turn, hiss, lick, reach, yarnWeight, ballX: -45 - 21 * flight, ballY: 33 - 14 * flight }
}

let previews
export async function loadKittens() {
  previews = await Promise.all(
    ["rag", "cow", "rex"].map((name) => prepareSet("art/cat-" + name + ".png", true)),
  )
}

function toy(c, x, y, spin) {
  c.save()
  c.translate(Math.round(x), Math.round(y))
  c.rotate(spin)
  c.fillStyle = "#ed658a"
  c.strokeStyle = "#612f49"
  c.lineWidth = 2
  c.beginPath()
  c.arc(0, 0, 10, 0, 2 * PI)
  c.fill()
  c.stroke()
  c.strokeStyle = "#ffd2bc"
  for (const i of [-5, 0, 5]) {
    c.beginPath()
    c.moveTo(-7, i - 2)
    c.quadraticCurveTo(-2, i + 6, 7, i)
    c.stroke()
  }
  c.restore()
}
function wand(c, u) {
  const x = -53 - 16 * sin(u * PI * 6),
    y = -22 - 20 * cos(u * PI * 6)
  c.strokeStyle = "#533748"
  c.lineWidth = 3
  c.beginPath()
  c.moveTo(-86, -69)
  c.lineTo(-57, -62)
  c.stroke()
  c.lineWidth = 1.5
  c.beginPath()
  c.moveTo(-57, -62)
  c.quadraticCurveTo(-72, y - 15, x, y)
  c.stroke()
  for (const [j, color] of ["#009d93", "#ff6b84", "#ffc357"].entries()) {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x + 5 * (j - 1), y + 4, 3, 9, (1 - j) * 0.6, 0, 2 * PI)
    c.fill()
  }
}
export function catFrame(p) {
  const { act, progress: u, t, touch } = p
  if (p.arcade?.cat != null) return p.arcade.cat
  if (touch?.kind === "lift" || p.airborne) return 13
  if (touch?.kind === "land") return 15
  if (touch?.kind === "feet" || touch?.kind === "again") return 2
  if (touch?.kind === "press") return 1
  if (touch && touch.kind !== "settle") return 14
  if (p.rest > 0.4) return 8
  if (p.walk) return 4 + (Math.floor((Math.abs(p.phase) * 2) / PI) % 4)
  if (act === "lick") return 9
  if (act === "purr") return 14
  if (act === "watch") return p.social ? 0 : 15
  if (act === "groom") return u < 0.12 || u > 0.88 ? 9 : sin(PI * 6 * u) > 0 ? 10 : 11
  if (act === "wash") return sin(PI * 8 * u) > 0.55 ? 1 : 9
  if (act === "yarn") return animalMotion(p).reach > 0.12 ? 3 : 15
  if (act === "pass") return p.social ? 3 : u < 0.21 || u > 0.92 ? 3 : u > 0.72 ? 2 : 15
  if (act === "wand") return cos(PI * 6 * u) < -0.4 ? 3 : 2
  if (act === "hello" || act === "star") return p.wave > 0.45 || act === "star" ? 2 : 0
  if (act === "hiss" || act === "startle") return 12
  if (act === "hum" || p.held) return 14
  if (p.social) return 0
  if (p.closed) return 1
  return t % 17 > 15.6 ? 15 : 0
}
export function kitten(c, atlas, p) {
  const i = catFrame(p),
    u = p.progress
  const play = !p.touch && !p.walk && !p.rest
  const jump = play && p.act === "wand" ? Math.max(0, cos(PI * 6 * u)) * 17 : 0
  const x = play && p.act === "pass" && i === 3 ? -6*(p.reach ?? 1) : p.dx*3
  const sprint = p.walk ? p.stride?.strength || 0 : 0
  const flight = sprint * Math.max(0, -cos(2 * p.phase))
  const y = (p.walk ? -flight * 4 : p.dy * 2) - jump - p.dance * 2
  // Ground the hind paws at the normalized atlas baseline. A lick is a
  // forward reach, a startle is a crouch, spring, landing and recovery.
  if (play && p.social) {
    const arch=p.act==="hiss" ? sin(PI*u) : 0
    const flick=p.act==="lick" ? (1-cos(PI*4*u))*.5 : 0
    const reach=p.reach || 0
    const breathe=p.breathing || 0
    const compress=arch*(.05*cos(PI*9*u)-.1*(p.hop||0))+.05*reach
    c.translate(-3.5*flick-2*reach,44)
    c.rotate(-.083*flick-.057*reach+.018*breathe+.032*arch*sin(PI*7*u)-.075*(p.dy || 0))
    c.scale(1+compress*.45,1-compress+.018*breathe)
    c.translate(0,-44)
  }
  if (sprint) c.rotate(-0.055 * sprint + 0.035 * flight)
  c.drawImage(
    atlas || previews[0],
    (i % 4) * 288,
    Math.floor(i / 4) * 272,
    288,
    272,
    x - 62,
    y - 59,
    124,
    117,
  )
  if (play && p.act === "lick") {
    const lick=Math.max(0,sin(PI*4*u))
    c.fillStyle="#f58796"
    if(lick>.2)c.fillRect(x-31-Math.round(lick*4),y-6,6,4)
  }
  if (play && p.act === "wand") wand(c, u)
  if (play && p.act === "yarn") {
    const m = animalMotion(p)
    toy(c, m.ballX, m.ballY, m.ballX / 10)
  }
}
export const previewCat = (n) => previews[n % 3]
