export const roles = ["小信使", "观星师", "探险家"]
export const themes = ["紫藤", "海蓝", "薄荷", "樱粉", "蜜糖", "珊瑚", "月白"]
const angles = [262, 215, 171, 328, 32, 358, 225]
export const gestures = ["hum", "nap", "star", "hello", "bubbles"]
const rhythm = {
  calm: [78, 1.38, 1, 0],
  curious: [124, 0.94, 2, 1],
  lively: [165, 0.72, 3, 2],
  balanced: [108, 1, 4, 0],
}
function seedOf(text) {
  let n = 17
  for (const ch of text) n = (Math.imul(n, 31) + ch.codePointAt(0)) >>> 0
  return n
}
function index(n, length) {
  return Number.isInteger(n) && n >= 0 && n < length
}
export function identity(pet, choice = 0) {
  if (!Number.isSafeInteger(choice) || choice < -1 || choice > 100001) choice = 0
  const nature =
    ["calm", "curious", "lively"][pet?.design?.mood] ||
    (Object.hasOwn(rhythm, pet?.temperament) ? pet.temperament : "balanced")
  const [speed, pace, favorite, defaultRole] = rhythm[nature]
  const hints =
    pet?.design ||
    (pet?.id === "guest5" ? { role: 2, hue: 3 } : pet?.id === "guest6" ? { role: 1, hue: 4 } : {})
  const personal = index(hints.interest, gestures.length) ? hints.interest : favorite
  const seed = seedOf(
    [pet?.id || "guest", pet?.name || "", nature, hints.role, hints.hue, personal].join("/"),
  )
  const original = choice === -1 || (!pet && !choice)
  const role = original
    ? 0
    : choice
      ? (seed + choice) % 3
      : index(hints.role, 3)
        ? hints.role
        : nature === "balanced" || seed % 5 < 2
          ? Math.floor(seed / 5) % 3
          : defaultRole
  const explicit = index(hints.hue, angles.length)
  const color = original ? 0 : explicit ? hints.hue : (Math.floor(seed / 37) + choice * 3) % angles.length
  const tint = original ? null : (angles[color] + (seed % 15) - 7 + ((choice * 7) % 25)) % 360
  const intensity = original ? 1 : color === 6 ? 0.26 : 0.81 + (((seed >>> 4) + choice * 3) % 8) * 0.056
  return {
    role,
    name: roles[role],
    theme: original ? "原版" : themes[color],
    tint,
    intensity,
    light: color === 6 ? 0.42 : 0,
    favorite: gestures[personal],
    speed: speed + (seed % 17) - 8,
    pace,
    nature,
    seed,
    choice,
  }
}
export function chooseIdle(person, pet, pool, last) {
  const favorite = gestures.includes(pet?.humanMove) ? pet.humanMove : person.favorite
  if (favorite !== last && Math.random() < 0.46) return favorite
  const options = pool(pet, last)
  return options[Math.floor(Math.random() * options.length)]
}

// Keep explicitly selected outfits. Only choose an unused base when defaults coincide.
export function distinctDesign(base, others) {
  if (base.atlas || base.choice === -1) return base
  const used = new Set(others.filter((d) => d && !d.atlas).map((d) => d.role))
  if (!used.has(base.role)) return base
  const role = roles.findIndex((_, i) => !used.has(i))
  return role < 0 ? base : { ...base, role, name: roles[role] }
}
