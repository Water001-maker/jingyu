import { swims } from "./behavior.mjs"
// Desktop coordinates are independent of the native window. Only a running
// game needs the monitor-wide playfield. Keep the idle HWND small even when
// the whale is moving so that it cannot cover unrelated video surfaces.
export function viewport(area, pet, panel, playing) {
  // A moving shared HWND can be composited one frame before its CSS offset.
  // Lock both coordinate systems for the gesture only. A tap or a solo pet
  // retains the compact surface, as does the group immediately after release.
  const groupDrag = pet.school?.members.length && (pet.drag?.moved || pet.school.drag?.moved)
  if (playing || groupDrag) return { x: 0, y: 0, width: area.width, height: area.height }
  // Keep the native transparent window still throughout a walk. Only the
  // canvas sprite moves. Bound it to the path so video remains unobstructed.
  const trip = pet.trip
  if (!panel && trip && ["roam", "lap", "return", "corner"].includes(trip.kind)) {
    const { start, target } = trip
    const rise = (trip.kind === "roam" || trip.kind === "lap") && !swims(pet.style?.form) ? 0 : 22
    const left = Math.max(0, Math.floor(Math.min(start.x, target.x)) - 106)
    const top = Math.max(0, Math.floor(Math.min(start.y, target.y)) - 98 - rise)
    const right = Math.min(area.width, Math.ceil(Math.max(start.x, target.x)) + 106)
    const bottom = Math.min(area.height, Math.ceil(Math.max(start.y, target.y)) + 98)
    if ((right - left) * (bottom - top) < area.width * area.height * 0.29)
      return { x: left, y: top, width: right - left, height: bottom - top }
  }
  function axis(center, half, start, length, limit) {
    let low = Math.round(center) - half
    let high = low + half * 2
    if (panel) {
      low = Math.min(low, start - 12)
      high = Math.max(high, start + length + 12)
    }
    const size = Math.min(limit, high - low)
    return [Math.max(0, Math.min(low, limit - size)), size]
  }
  const [x, width] = axis(pet.x, 106, panel?.x, panel?.width, area.width)
  const [y, height] = axis(pet.y, 98, panel?.y, panel?.height, area.height)
  return { x, y, width, height }
}
