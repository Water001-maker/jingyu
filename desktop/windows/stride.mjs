import { fitStride } from "./gait-fit.mjs"

const registrations = new WeakMap()
function color(rgb, light = 1) {
  return "rgb(" + rgb.map((n) => Math.round(n * light)).join(",") + ")"
}
function register(atlas) {
  if (atlas.width !== 1152 || atlas.height !== 1088) return null
  const source = document.createElement("canvas")
  source.width = 1152
  source.height = 272
  const c = source.getContext("2d", { willReadFrequently: true })
  c.drawImage(atlas, 0, 272, 1152, 272, 0, 0, 1152, 272)
  const fit = fitStride(c.getImageData(0, 0, 1152, 272).data)
  if (!fit) return null
  const { body, shoe, colors, cloak } = fit
  // Place painted parts in joint space. Clip in the destination cell so
  // adjacent poses cannot bleed into a long braid or oversized shoe.
  function cut(path, part = body, x = body.centre, y = body.chin, u = 144, v = 126, sy = part.scale) {
    const image = document.createElement("canvas")
    image.width = 288
    image.height = 272
    const ctx = image.getContext("2d")
    ctx.clip(new Path2D(path))
    ctx.translate(u, v)
    ctx.scale(1 / part.scale, 1 / sy)
    ctx.drawImage(source, part.frame * 288, 0, 288, 272, -x, -y, 288, 272)
    return image
  }
  const skirt = (body.hem - body.chin) / body.scale
  const hem = Math.min(201, Math.max(191, 126 + skirt))
  // Carry long hair as a whole across the moving neck joint. Share a
  // collar band with the coat to cover the head pivot at maximum lean.
  const back = body.tail ? "H188 Q182 138 173 143 L162 145" : "L201 133 L201 145 L181 148 L161 145"
  const torso =
    "M120 117 H165 V125 " +
    back +
    " Q161 157 178 163 Q202 " +
    (hem - 10) +
    " 167 " +
    (hem - 5) +
    " Q137 " +
    (hem + 10) +
    " 107 " +
    (hem - 12) +
    " Q108 177 120 165 Q124 158 119 150Z"
  const hair = body.hair
    ? "H288 V176 Q223 192 200 155 L175 138 L162 128"
    : body.braid
      ? "H288 V170 L236 168 L218 138 L172 130"
      : cloak
        ? "H288 V106 L177 107 L171 130 H150"
        : "H288 V125"
  const dist = colors.hand.reduce((sum, v, i) => sum + Math.abs(v - colors.sock[i]), 0)
  return {
    colors,
    shoulderShift: Math.min(5, Math.max(-15, Math.round((body.chin - body.top) / body.scale) - 97)),
    socks: dist > 52,
    trail:
      cloak &&
      cut(
        cloak.narrow
          ? "M161 91 H288 V174 Q201 173 185 151 L164 145Z"
          : "M161 91 H288 V181 Q210 189 174 165 L158 151Z",
        cloak,
        cloak.centre,
        cloak.chin,
      ),
    head: cut("M0 0 " + hair + " L135 126 H0Z"),
    torso: cut(torso, body, body.centre, body.chin, 144, 126, (body.hem - body.chin) / (hem - 126)),
    cape: cut("M120 126 L154 119 L182 128 L179 137 L166 135 Q146 148 127 141Z"),
    boot: cut("M134 213 H157 L164 219 V242 H118 V221 H132Z", shoe, shoe.x, shoe.y, 145, 217),
    fist: cut("M86 130 Q106 124 108 140 L104 151 Q85 154 86 130Z", body, body.fistX, body.fistY, 98, 141),
  }
}

function stroke(c, x, y, u, v, width, color) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(u, v)
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}

const ink = "#19182a"
const tau = 2 * Math.PI
const fullStride = 96
function smooth(x) {
  const u = Math.min(1, Math.max(0, x))
  return u * u * (3 - 2 * u)
}

// Distances are desktop pixels. During stance the ankle must travel exactly
// as far as the companion moves, in the opposite direction.
export function advanceStride(previous, distance, dt) {
  const speed = distance / Math.max(0.001, dt)
  // Speed controls the walk/run blend. A walk has double support, a run has flight.
  const strength = smooth((speed - 78) / 66)
  const gather = smooth(speed / 44)
  const walking = 34 + 20 * smooth(speed / 100)
  const running = 74 + (fullStride - 74) * smooth((speed - 95) / 110)
  const length = walking + (running - walking) * strength
  const phase = ((previous?.phase ?? Math.PI * 0.5) + (tau * distance) / length) % tau
  return { phase, strength, gather, length }
}

// Obstacle speed is in game coordinates, not pixels at the character's feet.
// Filter score changes and preserve the planted step through a jump or a pause.
export function gameStride(previous, worldSpeed, dt, grounded) {
  const target = Math.min(258, 50 + Math.max(0, worldSpeed - 232) * 1.02)
  const pace = target + ((previous?.pace ?? 50) - target) * Math.exp(-dt / 0.23)
  const gait = advanceStride(previous, pace * dt, dt)
  if (!grounded && previous) gait.phase = previous.phase
  return { ...gait, pace }
}

export function footfall(phase, strength = 1, gather = 1, length = fullStride) {
  // Signed fraction of a cycle from mid-stance. The rear foot rolls up,
  // passes below the hip and swings forward before the next contact.
  const t = phase / tau - 0.25
  const p = t - Math.floor(t + 0.5)
  const a = Math.abs(p)
  const stance = 0.265 - 0.105 * strength
  const release = 0.035 + 0.04 * strength
  const u = Math.max(0, a - stance)
  const peak = stance + release
  const reach =
    a <= stance
      ? a
      : a < peak
        ? stance + u - (u * u) / (2 * release)
        : (stance + release / 2) * Math.cos(((a - peak) * Math.PI) / (1 - 2 * peak))
  const offset = Math.sign(p) * 2 * length * reach * gather
  const roll = smooth(u / (0.105 + (p > 0 ? 0.065 : 0.015) * strength))
  const pass = smooth((a - 0.345) / 0.155)
  const toeOff = p > 0
  const angle =
    ((toeOff ? -0.39 - 0.55 * strength : 0.14 + 0.21 * strength) * roll * (1 - pass) - 0.17 * pass) * gather
  const lift =
    ((toeOff ? 10 + 21 * strength : 4 + 10 * strength) * roll * (1 - pass) + (7 + 15 * strength) * pass) *
    gather
  return { offset, lift, angle }
}

export function bodyMotion(phase, strength, gather) {
  // The head rises over a straight supporting leg when walking, but at
  // full extension between contacts when running.
  const rise = (1.9 - 6.6 * strength) * Math.cos(phase * 2 - 0.22) * gather
  const lean = (0.056 - 0.16 * strength + 0.018 * Math.sin(phase * 2 - 0.4)) * gather
  return { rise, lean }
}

export function legPose(phase, behind, gait) {
  const { strength, gather, length } = gait
  const { offset, lift, angle } = footfall(phase, strength, gather, length)
  const { rise } = bodyMotion(phase, strength, gather)
  // Pelvic rotation carries the stepping hip forward under the hem. Keep
  // the foot on its world path as the hips trade places in projection.
  const centre = 144 + 2 * (1 - gather)
  const hipX = centre + 0.095 * offset
  const pelvis = 171.5 + 5 * strength + rise
  const x = centre + offset + (7 + (behind ? 12 : -12)) * (1 - gather)
  const y = 217 - lift
  const dx = x - hipX
  const extension = y - pelvis - Math.sqrt(Math.max(0, 48.5 ** 2 - dx * dx))
  const hipY = pelvis + (extension + Math.hypot(extension, 1.2)) / 2
  const dy = y - hipY
  const span = Math.hypot(dx, dy)
  // Keep the planted boot fixed. A soft approach to full extension avoids
  // the knee snapping straight as the foot rolls from heel to toe.
  const slack = 24.3 ** 2 - (span * span) / 4
  const bend = Math.sqrt((slack + Math.hypot(slack, 22)) / 2) / Math.max(1, span)
  const kneeX = hipX + dx * 0.5 - dy * bend,
    kneeY = hipY + dy * 0.5 + dx * bend
  return { hipX, hipY, kneeX, kneeY, x, y, angle }
}
function leg(c, parts, phase, behind, gait) {
  const { hipX, hipY, kneeX, kneeY, x, y, angle } = legPose(phase, behind, gait)
  const { thigh, sock, trim, pants } = parts.colors
  const skin = color(thigh, behind ? 0.65 : 1)
  stroke(c, hipX, hipY, kneeX, kneeY, 21, ink)
  stroke(c, kneeX, kneeY, x, y, 19, ink)
  stroke(c, hipX, hipY, kneeX, kneeY, 16, skin)
  stroke(c, kneeX, kneeY, x, y, 14, skin)
  stroke(c, kneeX + 2, kneeY + 2, x + 2, y, 6, color(thigh, behind ? 0.48 : 0.78))
  if (parts.socks) {
    c.save()
    c.translate(x, y)
    c.rotate(Math.atan2(y - kneeY, x - kneeX) - Math.PI / 2)
    c.fillStyle = ink
    c.fillRect(-9, -15.5, 18, 17)
    c.fillStyle = color(sock, behind ? 0.7 : 1)
    c.fillRect(-7.5, -14, 15, 15)
    c.fillStyle = color(trim, behind ? 0.62 : 0.86)
    c.fillRect(-7.5, -12, 15, 2.5)
    c.restore()
  }
  const cuffX = hipX + (kneeX - hipX) * 0.56,
    cuffY = hipY + (kneeY - hipY) * 0.56
  stroke(c, hipX, hipY, cuffX, cuffY, 26, ink)
  stroke(c, hipX, hipY, cuffX, cuffY, 21, color(pants, behind ? 0.65 : 1))
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.drawImage(parts.boot, -145, -217)
  c.restore()
}
export function armPose(phase, behind, gait) {
  // Opposite arm and leg lead. The elbow stays relaxed below walking
  // speed and folds forward at a run. Both bones keep their length.
  const { strength, gather } = gait
  const swing = Math.cos(phase - 0.11) * gather
  const shoulder = behind ? 133 : 151
  const upper = 0.08 + 0.18 * strength + (0.57 + 0.43 * strength) * swing
  const elbow =
    0.29 + 1.02 * strength - (0.11 + 0.33 * strength) * swing - 0.49 * strength * Math.max(0, swing) ** 2
  const forearm = upper - elbow
  const x = shoulder + 23 * Math.sin(upper),
    y = 140 + 23 * Math.cos(upper)
  const handX = x + 20 * Math.sin(forearm),
    handY = y + 20 * Math.cos(forearm)
  return { shoulder, x, y, handX, handY, forearm, upper }
}
function arm(c, parts, phase, behind, gait) {
  const { shoulder, x, y, handX, handY, forearm, upper } = armPose(phase, behind, gait)
  stroke(c, x, y, handX, handY, 17, ink)
  stroke(c, x, y, handX, handY, 12, color(parts.colors.hand, behind ? 0.66 : 1))
  // Fit the sleeve from the shoulder down to the cuff. Leave the elbow free.
  c.save()
  c.translate(shoulder, 140)
  c.rotate(-upper)
  const sleeve = color(parts.colors.sleeve, behind ? 0.6 : 0.9)
  c.beginPath()
  c.moveTo(-10, 20)
  c.quadraticCurveTo(-14, -9, 0, -10)
  c.quadraticCurveTo(12, -10, 10, 20)
  c.quadraticCurveTo(0, 24, -10, 20)
  c.closePath()
  c.fillStyle = sleeve
  c.fill()
  c.lineWidth = 2.4
  c.strokeStyle = ink
  c.stroke()
  if (!behind) {
    stroke(c, -4, 1, -5, 13, 7, color(parts.colors.sleeve, 1.13))
    stroke(c, 2, 5, 1, 12, 4, color(parts.colors.sleeve))
  }
  const stripe = color(parts.colors.trim, behind ? 0.6 : 0.84)
  function cuff(y, color, width) {
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    c.moveTo(-9, y)
    c.quadraticCurveTo(0, y + 3, 9, y)
    c.stroke()
  }
  c.lineCap = "butt"
  cuff(16, ink, 9)
  cuff(16, stripe, 6)
  cuff(15, color(parts.colors.trim, behind ? 0.84 : 1.3), 1.5)
  c.restore()
  c.save()
  c.translate(handX, handY)
  c.rotate(-2.26 - forearm)
  c.scale(0.88, 0.88)
  c.drawImage(parts.fist, -98, -141)
  c.restore()
}
export function prepareStride(atlas) {
  if (!registrations.has(atlas)) registrations.set(atlas, register(atlas))
  return registrations.get(atlas)
}
export function drawStride(c, atlas, phase, gait) {
  // A lateral game clears its stride to null on the last step.
  gait ??= { strength: 1, gather: 1, length: fullStride }
  if (!atlas) return false
  const parts = prepareStride(atlas)
  if (!parts) return false
  phase = gait.phase ?? phase
  const { rise, lean } = bodyMotion(phase, gait.strength, gait.gather)
  c.save()
  c.scale(0.5, 0.5)
  // Mirror around the head and coat centre rather than the tile centre.
  c.translate(-150, -144)
  c.lineCap = "round"
  c.imageSmoothingEnabled = true
  c.imageSmoothingQuality = "high"
  leg(c, parts, phase + Math.PI, true, gait)
  leg(c, parts, phase, false, gait)
  const settle = 1 - gait.gather
  c.translate(144 + 2 * settle, 174 + rise)
  c.rotate(lean)
  c.translate(-144, -174)
  c.translate(0, parts.shoulderShift)
  if (parts.trail) c.drawImage(parts.trail, 0, 0)
  arm(c, parts, phase + Math.PI, true, gait)
  c.save()
  c.translate(0, 128)
  c.scale(1, 1 - parts.shoulderShift / 70)
  c.drawImage(parts.torso, 0, -128)
  c.restore()
  arm(c, parts, phase, false, gait)
  c.drawImage(parts.cape, 0, 0)
  c.translate(133, 123)
  c.rotate(-lean * 0.67 + 0.016 * Math.sin(phase * 2 - 0.75) * gait.gather)
  c.drawImage(parts.head, -133 - 6 * settle, -123)
  c.restore()
  return true
}
