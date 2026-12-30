"use client"
import { whaleSrc } from "./whale-sprite"
import { memo, useEffect, useRef } from "react"
import { BayIcon } from "./BayIcon"
import { Island } from "./Islands"
import { bayHour } from "./bay-life"

// Draw straight onto a small native pixel grid. Repaint only when the landscape changes.
function paint(canvas: HTMLCanvasElement, sky: string, weather: number, sea: number) {
  const c = canvas.getContext("2d")
  if (!c) return
  const h = 160,
    w = (canvas.width = Math.min(
      880,
      Math.max(225, Math.round((h * canvas.offsetWidth) / Math.max(1, canvas.offsetHeight))),
    ))
  canvas.height = h
  const night = sky === "night",
    late = sky === "dusk",
    rain = weather === 2
  let seed = 78789 + sea * 101
  const rnd = (n: number) => {
    seed = (seed * 16807) % 2147483647
    return Math.floor((seed * n) / 2147483647)
  }
  function box(x: number, y: number, b: number, d: number, f: string) {
    c!.fillStyle = f
    c!.fillRect(Math.round(x), Math.round(y), Math.round(b), Math.round(d))
  }
  function oval(x: number, y: number, a: number, b: number, f: string) {
    for (let i = -b; i <= b; i++) {
      const l = Math.round(a * Math.sqrt(1 - (i / (b + 0.25)) ** 2))
      box(x - l, y + i, l * 2 + 1, 1, f)
    }
  }
  function grad(y: number, z: number, p: string[]) {
    const g = c!.createLinearGradient(0, y, 0, y + z)
    p.forEach((f, i) => g.addColorStop(i / (p.length - 1), f))
    c!.fillStyle = g
    c!.fillRect(0, y, w, z)
  }
  const sun = w * 0.765
  grad(
    0,
    82,
    night
      ? ["#162051", "#314686", "#6366aa", "#ee9d9d"]
      : late
        ? ["#6b7ed9", "#fa9895", "#ffd17e", "#fff3b4"]
        : rain
          ? ["#678cbd", "#a2c8df", "#e6ebec"]
          : ["#4aa9ef", "#80d9fc", "#b2ecff", "#fff9d1"],
  )
  for (let i = 0; i < (night ? 130 : 42); i++) {
    const x = rnd(w),
      y = rnd(75)
    box(x, y, night ? 1 : 6 + rnd(29), 1, night ? "#fff6d4aa" : "#ffffff22")
    if (night && i % 15 === 0) {
      box(x - 1, y, 3, 1, "#fffbdc")
      box(x, y - 1, 1, 3, "#fffbdc")
    }
  }
  if (!rain) {
    oval(sun, 33, 25, 25, "#ffef9730")
    oval(sun, 33, 20, 20, "#fff7bd40")
    oval(sun, 33, 15, 15, night ? "#fffadd" : "#fffbd8")
    if (night) oval(sun + 6, 29, 12, 12, "#364c89")
  }
  if (weather === 3 && !night)
    for (let i = 0; i < 6; i++) {
      c.fillStyle = ["#ff9399", "#ffc681", "#ffefa4", "#99edc5", "#85cef8", "#baaaff"][i] + "b0"
      for (let y = 5; y < 79; y++) {
        const r = 83 - i * 3,
          dx = Math.sqrt(r * r - (82 - y) ** 2)
        if (dx > 0) {
          box(w * 0.8 - dx, y, 4, 1, c.fillStyle)
          box(w * 0.8 + dx, y, 4, 1, c.fillStyle)
        }
      }
    }
  const pale = night ? "#787aab" : late ? "#ffcfaf" : rain ? "#d5e6f0" : "#fffef3"
  function cloud(x: number, y: number, k: number) {
    const shadow = night ? "#484e89" : late ? "#e98f96" : rain ? "#97b8d3" : "#bde9ff"
    const parts = [
      [0, 16, 13],
      [-15, 12, 10],
      [14, 12, 8],
      [25, 11, 5],
      [-29, 12, 5],
      [35, 8, 3],
    ]
    for (const [dx, a, b] of parts) oval(x + dx * k, y - b * k, Math.floor(a * k), Math.floor(b * k), shadow)
    for (const [dx, a, b] of parts)
      oval(x + (dx - 2) * k, y - (b + 2) * k, Math.floor(a * k), Math.floor(b * k), pale)
    box(x - 46 * k, y - 2, 96 * k, 4, shadow)
    box(x - 50 * k, y - 3, 84 * k, 2, pale)
    box(x - 56 * k, y + 3, 30 * k, 1, pale)
    box(x + 32 * k, y + 5, 22 * k, 1, pale)
  }
  for (let i = 0; i < w; i += 68) cloud(i, 73 + rnd(8), 0.8 + rnd(10) * 0.06)
  cloud(w * 0.08, 37, 1.32)
  cloud(w * 0.41, 31, 0.59)
  cloud(w * 0.99, 43, 1.55)
  cloud(w * 0.64, 55, 0.51)
  if (weather === 1 || rain) {
    cloud(w * 0.78, 40, 0.85)
    cloud(w * 0.31, 15, 0.84)
  }
  // Far islands and mist.
  for (let j = 0; j < 2; j++) {
    let prev = 0
    for (let x = 0; x < w; x += 2) {
      prev = Math.min(4, Math.max(-4, prev + rnd(3) - 1))
      const d =
        Math.max(0, Math.round(5 + prev + 6 * Math.sin(x * 0.045 + j * 4) + 4 * Math.cos(x * 0.1))) *
        (j ? 0.68 : 1)
      box(
        x,
        82 - Math.round(d),
        2,
        d,
        night ? ["#474d87", "#323e74"][j] : late ? ["#ca96a1", "#99789a"][j] : ["#94d2df", "#5ab2c7"][j],
      )
    }
  }
  grad(
    82,
    78,
    night
      ? ["#5e80bf", "#2d72a1", "#154a88", "#132f68"]
      : late
        ? ["#d7969d", "#638fba", "#4a7fa5", "#265989"]
        : rain
          ? ["#75bccc", "#3886ab", "#206592"]
          : ["#31b7da", "#53e5de", "#19c5d5", "#158dd2", "#115ba9"],
  )
  box(0, 82, w, 1, night ? "#9abde6" : "#faffee")
  for (let i = 0; i < w * 2; i++) {
    const x = rnd(w),
      y = 83 + rnd(77)
    box(x, y, rnd(9) + 1, 1, i % 2 ? "#d5ffff55" : "#00388221")
  }
  for (let i = 0; i < 90; i++) {
    const y = rnd(68)
    box(
      sun - 7 + rnd(y + 15) - y / 2,
      83 + y,
      2 + rnd(10),
      1,
      night ? "#d6ebff88" : late ? "#ffde97b0" : "#fffddb9e",
    )
  }
  const ink = night ? "#14214b" : "#183f63",
    wood = night ? "#684254" : "#995043",
    tile = night ? "#984559" : "#dc4b39"
  function boat(x: number, y: number) {
    box(x - 7, y, 15, 2, ink)
    box(x - 6, y + 2, 12, 1, ink)
    box(x - 9, y + 4, 22, 1, "#d4ffff")
    box(x, y - 13, 1, 13, wood)
    for (let j = 0; j < 10; j++) {
      box(x - 1 - Math.floor(j * 0.55), y - 12 + j, Math.floor(j * 0.55) + 1, 1, "#fffddb")
      box(x + 2, y - 11 + j, Math.floor(j * 0.48), 1, "#ff985d")
    }
    box(x + 1, y - 14, 4, 2, "#e34950")
  }
  boat(w * 0.875, 87)
  for (let j = 0; j < 5; j++) {
    const x = w * 0.51 + j * 10,
      y = 26 + Math.sin(j * 0.9) * 6 + (j % 2) * 6
    box(x, y, 2, 1, ink)
    box(x - 2, y - 1, 2, 1, ink)
    box(x + 2, y - 1, 2, 1, ink)
  }
  function leaves(x: number, y: number, s: number) {
    const greens = night
      ? ["#173557", "#105064", "#1b6d72", "#438c83"]
      : late
        ? ["#224964", "#216268", "#488c62", "#b9c663"]
        : ["#064966", "#057d72", "#30ae6d", "#87da59"]
    oval(x, y, s, s, greens[0])
    oval(x - 1, y - 2, s - 1, s - 1, greens[1])
    for (let j = 0; j < s * 3; j++) {
      const dx = rnd(2 * s) - s,
        dy = rnd(s + 3) - s
      if (dx * dx + dy * dy <= s * s) box(x + dx, y + dy, 2 + rnd(4), 2, greens[dy < -s / 2 ? 3 : 2])
    }
  }
  function rock(x: number, y: number, s: number) {
    for (let j = 0; j < s; j += 2) {
      const b = s - Math.floor(j * 0.44) - rnd(2)
      box(x - b, y - j, b * 2, 3, ink)
      box(x - b + 2, y - j, b + 2, 2, night ? "#334473" : "#407595")
      box(x - b + 3, y - j, b - 4, 2, night ? "#536591" : "#83aec0")
    }
  }
  function palm(x: number, y: number, dir: number) {
    for (let j = 0; j < 32; j++) {
      const dx = dir * Math.floor((j * j) / 120)
      box(x + dx, y - j, 4, 1, ink)
      box(x + dx + 1, y - j, 2, 1, j % 5 < 2 ? wood : "#efa26a")
    }
    x += dir * 8
    y -= 31
    for (const d of [-1, 1])
      for (let arm = 0; arm < 3; arm++)
        for (let i = 0; i < 18; i++) {
          const dy = Math.floor(i * i * 0.05 - i * (arm * 0.57 + 0.35))
          const dx = Math.floor(i * (arm === 2 ? 0.7 : 1))
          box(x + d * dx, y + dy, 2, i < 12 ? 5 : 3, night ? "#0a4656" : "#086654")
          if (i % 4 !== 3)
            box(x + d * dx, y + dy, 2, i < 12 ? 3 : 1, night ? "#236d73" : arm === 0 ? "#48b64d" : "#89df55")
        }
    box(x - 2, y, 5, 3, wood)
    box(x + 2, y + 2, 2, 2, "#fcbd4b")
  }
  const cx = Math.floor(w * (w < 320 ? 0.23 : 0.25))
  if (!sea) {
    for (let i = 0; i < 28; i++) box(cx + rnd(114) - 60, 100 + rnd(39), 3 + rnd(20), 2, "#005a963d")
    oval(cx - 5, 98, 79, 9, night ? "#5587b7" : "#c0fff2")
    oval(cx - 6, 96, 76, 8, night ? "#31699b" : "#18c8cb")
    oval(cx - 5, 93, 70, 9, night ? "#ab826d" : "#e8ad6d")
    oval(cx - 6, 91, 69, 8, night ? "#d7aa78" : "#ffe3a1")
    for (let j = 0; j < 14; j++) rock(cx - 68 + j * 9, 91 + rnd(7), 5 + rnd(6))
    for (let j = 0; j < 15; j++) leaves(cx - 64 + j * 8, 80 + rnd(6), 9 + rnd(6))
    palm(cx - 40, 87, -1)
    palm(cx + 33, 81, 1)
    // Red and ivory lighthouse with a lantern room.
    const lx = cx - 24
    for (let j = 0; j < 46; j++) {
      const b = 6 + Math.floor(j / 11)
      box(lx - b, 32 + j, b * 2, 1, ink)
      box(lx - b + 1, 32 + j, 2 * b - 2, 1, j % 20 < 10 ? "#fffbdb" : tile)
      box(lx + b - 5, 32 + j, 4, 1, j % 20 < 10 ? "#a8c9d6" : "#ad3840")
      if (j % 13 < 4) box(lx - 2, 32 + j, 3, 1, ink)
    }
    box(lx - 10, 30, 20, 3, ink)
    box(lx - 7, 20, 14, 10, ink)
    box(lx - 5, 21, 10, 8, "#ffc64f")
    box(lx - 3, 22, 5, 5, "#fff7ac")
    box(lx + 2, 21, 1, 9, ink)
    box(lx, 9, 1, 8, ink)
    box(lx + 1, 9, 6, 3, "#fc6251")
    for (let j = 0; j < 5; j++) box(lx - 2 * j, 15 + j, 4 * j + 1, 2, j === 4 ? ink : tile)
    for (let j = 0; j < 4; j++) leaves(cx - 40 + j * 7, 83, 8)
    // Timber cottage, sunlit shingle roof and windows.
    const a = cx + 5
    box(a + 12, 41, 7, 18, ink)
    box(a + 13, 42, 4, 12, wood)
    box(a + 11, 41, 9, 3, ink)
    for (let j = 0; j < 4; j++) oval(a + 16 + j * 3, 37 - j * 5, 2 + j, 2 + j, "#fffde593")
    box(a - 25, 62, 51, 27, ink)
    box(a - 23, 64, 47, 23, "#ffd886")
    for (let j = 0; j < 5; j++) box(a - 23, 67 + j * 4, 47, 1, "#e59551")
    for (let j = 0; j < 12; j++) {
      const x = a - 17 - j
      box(x - 2, 43 + j * 2, 2, 3, ink)
      box(x + 34 + j * 2, 43 + j * 2, 2, 3, ink)
      if (j === 0) box(x, 42, 34, 2, ink)
      box(x, 44 + j * 2, 34 + j * 2, 3, j % 2 ? tile : "#ff8051")
      for (let k = 0; k < 6; k++) box(x + 1 + rnd(31 + j * 2), 44 + j * 2, 2, 1, "#ffb476")
    }
    box(a - 31, 68, 62, 3, ink)
    for (const dx of [-17, 15]) {
      box(a + dx - 4, 72, 10, 10, wood)
      box(a + dx - 3, 73, 8, 8, "#fff3ae")
      box(a + dx - 2, 74, 6, 6, night ? "#ffc344" : "#57b2c2")
      box(a + dx, 73, 1, 8, wood)
      box(a + dx - 3, 77, 8, 1, wood)
      box(a + dx - 5, 82, 12, 2, ink)
    }
    box(a - 6, 72, 12, 17, ink)
    box(a - 4, 73, 8, 15, "#986145")
    box(a - 2, 75, 5, 5, "#ffdb77")
    box(a + 2, 83, 1, 2, "#fff2b0")
    for (let j = 0; j < 8; j++) {
      box(a - 8 - j, 88 + j * 2, 18 + 3 * j, 2, wood)
      box(a - 8 - j, 88 + j * 2, 17 + 3 * j, 1, "#ffc176")
    }
    for (const d of [-1, 1]) {
      box(a + d * 17, 99, 3, 8, ink)
      box(a + d * 17, 99, 3, 2, "#ffc176")
    }
    for (const dx of [-40, -34, -28, 30, 37, 44]) leaves(a + dx, 87, 4 + rnd(5))
    box(a + 23, 86, 2, 10, wood)
    box(a + 20, 84, 8, 5, ink)
    box(a + 20, 83, 7, 4, "#f05949")
    box(a + 26, 81, 1, 5, ink)
    box(a + 27, 81, 3, 2, "#fef7c3")
  }
  for (const side of [0, w]) {
    for (let j = 0; j < 5; j++) {
      const x = side + (side ? -1 : 1) * (j * 11 + rnd(4))
      rock(x, 153 + j * 2, 14 + rnd(9))
      leaves(x - 1, 138 + j * 5, 12 + rnd(6))
      for (let b = 0; b < 4; b++) {
        const px = x + rnd(16) - 8,
          py = 132 + j * 5 + rnd(12)
        box(px, py, 4, 3, b % 2 ? "#ff7969" : "#fff29f")
        box(px + 1, py - 1, 2, 5, b % 2 ? "#ff7969" : "#fff29f")
        box(px + 1, py, 1, 2, "#ffca40")
      }
    }
  }
  if (rain) box(0, 0, w, h, "#30437829")
  if (night) box(0, 0, w, h, "#09205a2a")
}
export const BayScene = memo(function BayScene({
  face,
  picture,
  sea = 0,
  guest,
  guestPicture,
  gear,
  souvenir,
  sky,
  weather,
  still = false,
}: {
  face: number
  picture?: string
  sea?: number
  guest?: number
  guestPicture?: string
  gear?: number
  souvenir?: number
  sky: string
  weather: number
  still?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current!
    const draw = () => paint(el, sky, weather, sea)
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(el)
    return () => observer.disconnect()
  }, [sky, weather, sea])
  return (
    <div aria-hidden="true" className={"bay-paint" + (still ? " still" : "")}>
      <canvas ref={ref} />
      {sea > 0 && (
        <div className="bay-isle">
          <Island id={sea} />
        </div>
      )}
      {Array.from({ length: 16 }, (_, i) => (
        <i
          key={i}
          className="bay-glint"
          style={{
            left: ((i * 37 + 9) % 94) + "%",
            top: 54 + ((i * 13) % 43) + "%",
            animationDelay: -i * 0.31 + "s",
          }}
        />
      ))}
      <div className="bay-swim">
        <img src={whaleSrc(face, picture)} alt="" />
        <i />
        <i />
        <i />
        {!!gear && <span className="bay-held"><BayIcon gear i={gear} /></span>}
        {souvenir !== undefined && <span className="bay-held"><BayIcon i={souvenir + 6} /></span>}
        {gear === 4 && <svg className="bay-listeners" viewBox="0 0 32 18" shapeRendering="crispEdges">
          {[0, 1].map(i => <g key={i} transform={i ? "translate(16 1)" : "translate(1 9)"}>
            <path fill="#194371" d="M0 1h2v1h2V1h2V0h5v1h2v1h1v4h-2v1H6V6H4V5H2v1H0z"/>
            <path fill={i ? "#ff907a" : "#ffe272"} d="M1 2h1v1h3V2h2V1h4v1h1v1h1v2h-2v1H7V5H5V4H2v1H1z"/>
            <path fill="#fffef2" d="M7 1h2v1H7zM9 5h2v1H9z"/>
            <path fill="#173560" d="M10 3h1v1h-1z"/>
          </g>)}
        </svg>}
      </div>
      {guest !== undefined && (
        <div className="bay-swim visiting">
          <img src={whaleSrc(guest, guestPicture)} alt="" />
        </div>
      )}
      {weather === 2 && <div className="bay-rain" />}
    </div>
  )
})
export function skyAt(at: number) {
  const h = bayHour(at)
  return h >= 19 || h < 6 ? "night" : h >= 17 || h === 6 ? "dusk" : "day"
}
