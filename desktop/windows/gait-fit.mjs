// Analyse the four side views once per outfit. All landmarks are in the
// 288 x 272 cells used by the wardrobe, independent of the input PNG size.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi))
const mid = (span) => (span.left + span.right) / 2
const width = (span) => span.right - span.left + 1
function measure(data, frame) {
  const pixel = (x, y) => 4 * (y * 1152 + frame * 288 + x)
  const rows = []
  let top = 272,
    bottom = -1
  for (let y = 0; y < 272; y++) {
    const row = []
    let span
    for (let x = 0; x < 288; x++) {
      if (data[pixel(x, y) + 3] < 115) continue
      if (!span || x - span.right > 3) {
        span = { left: x, right: x }
        row.push(span)
      }
      span.right = x
    }
    rows.push(row.filter((s) => width(s) >= 4))
    if (rows[y].length) {
      top = Math.min(y, top)
      bottom = y
    }
  }
  const height = bottom - top + 1
  if (height < 150 || height > 259) return null
  const scale = height / 210
  const line = (d) => rows[bottom - Math.round(d * scale)] || []
  // Take a real painted sample, rejecting transparent edges and outline ink.
  function sample(x, y, radius = 4, quantile = 0.55) {
    const samples = []
    for (let v = Math.round(y) - radius; v <= Math.round(y) + radius; v++)
      for (let u = Math.round(x) - radius; u <= Math.round(x) + radius; u++) {
        if (u < 0 || u >= 288 || v < 0 || v >= 272) continue
        const p = pixel(u, v)
        if (data[p + 3] > 200) samples.push([data[p], data[p + 1], data[p + 2]])
      }
    return samples.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2])[
      Math.floor(samples.length * quantile)
    ]
  }
  return { frame, rows, scale, bottom, top, line, sample }
}

function planted(view) {
  if (!view) return
  const { line, bottom, scale } = view
  // Follow the sole upwards, ignoring the knee or foot crossing behind it.
  const sole = line(5)
    .filter((s) => width(s) > 12 * scale)
    .sort((a, b) => Math.abs(mid(a) - 144) - Math.abs(mid(b) - 144))[0]
  if (!sole || width(sole) > 55 * scale) return
  const x = mid(sole) + 4 * scale
  const ankle = line(18).find((s) => s.left <= x && x <= s.right)
  if (!ankle || width(ankle) > 48 * scale) return
  const heel = clamp(mid(ankle), x - 4 * scale, x + 4 * scale)
  return {
    ...view,
    heel,
    ankleY: bottom + 1 - 23 * scale,
    score: Math.abs(heel - 144) + Math.abs(width(ankle) - 22 * scale) * 0.5,
  }
}

function extended(view) {
  if (!view) return
  const { line, scale, rows, bottom, top } = view
  let split
  // A long stride opens a sustained gap between two legs. A stray pixel
  // or the gap between a ponytail and a shoulder cannot qualify.
  for (let d = 60; d >= 22; d--) {
    const row = line(d)
    for (let j = 1; j < row.length; j++) {
      const a = row[j - 1],
        b = row[j]
      if (width(a) < 12 * scale || width(b) < 10 * scale || b.left - a.right < 6 * scale) continue
      const axis = (a.right + b.left) / 2
      if (Math.abs(axis - 144) > 40 * scale || mid(b) - mid(a) < 41 * scale) continue
      if (
        ![2, 4, 6].every(
          (k) => line(d - k).some((s) => s.right < axis) && line(d - k).some((s) => s.left > axis),
        )
      )
        continue
      split = { d, axis }
      break
    }
    if (split) break
  }
  if (!split) return
  // On a left-facing stride the silhouette steps out from under the chin
  // to the leading fist. Compare adjacent bands to ignore hair highlights.
  let chin,
    hand,
    reach = 0
  for (let y = top + Math.round(68 * scale); y < top + 112 * scale; y++) {
    const edge = rows[y][0]?.left
    const next = rows[y + 1][0]?.left
    if (edge == null || next == null) continue
    const left = rows[y + Math.round(12 * scale)][0]?.left
    const step = Math.min(edge - next, edge - left)
    if (step > reach) {
      reach = step
      chin = y
      hand = left
    }
  }
  if (reach < 5 * scale) return
  const fistX = hand + 10 * scale,
    fistY = chin + 13 * scale
  const centre = clamp(split.axis, fistX + 40 * scale, fistX + 47 * scale)
  if (!rows[chin + Math.round(26 * scale)].some((s) => s.left <= centre && s.right >= centre)) return
  const hem = clamp(bottom - split.d * scale - 2 * scale, chin + 55 * scale, chin + 81 * scale)
  return { ...view, centre, chin, fistX, fistY, hem, split }
}

export function fitStride(data) {
  if (data.length !== 1152 * 272 * 4) return null
  const views = [0, 1, 2, 3].map((i) => measure(data, i))
  const body = extended(views[0]) || extended(views[2])
  const shoe = [planted(views[1]), planted(views[3])].filter(Boolean).sort((a, b) => a.score - b.score)[0]
  if (!body || !shoe) return null
  const { centre, chin, scale, rows, sample, hem, fistX, fistY } = body
  const at = (x, y, q) => sample(centre + x * scale, chin + y * scale, Math.round(6 * scale), q)
  const sleeve = at(25, 16, 0.72) || at(5, 20, 0.7)
  const trim = at(30, 18, 0.36) || at(0, 20, 0.35)
  const pants = at(-11, (hem - chin) / scale - 9, 0.45)
  const hand = sample(fistX, fistY, 5, 0.7)
  const sock = shoe.sample(shoe.heel, shoe.ankleY - 6 * shoe.scale, 4, 0.7)
  const leg = body
    .line(34)
    .filter((s) => mid(s) < centre)
    .at(-1)
  const thigh = leg && sample(mid(leg), body.bottom - Math.round(34 * scale), 5, 0.75)
  if (!sleeve || !trim || !pants || !hand || !sock) return null
  const tail = rows.slice(chin + 4, chin + 35).some((r) => r.at(-1)?.right > centre + 68 * scale)
  // A continuous mass behind the face is usually hair. Keep it in one
  // piece with the head. A gap below it separates a braid from a held prop.
  const crosses = (dy, dx) =>
    rows[chin + Math.round(dy * scale)].some(
      (s) => s.left < centre + dx * scale && s.right > centre + dx * scale,
    )
  const braid = tail && crosses(0, 91) && !crosses(12, 70)
  const hair = tail && !braid && crosses(0, 69) && crosses(7, 64)
  const rear = tail && !hair && !braid && views[3]
  // In a passing pose the hands are tucked in. Restore the cloak behind
  // the moving arm from this pose instead of keeping a second drawn hand.
  let cloak
  if (rear) {
    const neck = rear.top + Math.round(((chin - body.top) * rear.scale) / scale)
    const face = rear.rows[neck - Math.round(12 * rear.scale)]?.[0]
    const lead = rows[chin - Math.round(12 * scale)][0]
    if (face && lead) {
      const cx = face.left + ((centre - lead.left) * rear.scale) / scale
      if (Math.abs(cx - centre) < 22)
        cloak = {
          frame: rear.frame,
          scale: rear.scale,
          centre: cx,
          chin: neck,
          narrow: !rear.rows[neck + Math.round(30 * rear.scale)]?.some((s) => s.right > cx + 75 * rear.scale),
        }
    }
  }
  return {
    cloak,
    body: { frame: body.frame, top: body.top, centre, chin, scale, hem, fistX, fistY, tail, hair, braid },
    shoe: { frame: shoe.frame, x: shoe.heel, y: shoe.ankleY, scale: shoe.scale },
    colors: { sleeve, trim, pants, hand, sock, thigh: thigh && thigh[0] < 180 ? thigh : hand },
  }
}
