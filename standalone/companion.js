import { whaleSrc } from "../app/whale-sprite"

// The Mac app uses a separate, same-origin WebKit view with the same session
// as its sign-in window. Render the avatar here so the native panel needs no
// credentials, remote image loader, SVG parser or copy of the forum feed.
export async function desktopSnapshot(id, viewed, managed = false) {
  const whale = id || localStorage.getItem("bay-whale") || undefined
  const request = async selected => {
    const res = await fetch("/api/sea", {
      method: "POST",
      headers: { "content-type": "application/json", "x-jingyu": "1" },
      body: JSON.stringify({ action: managed ? "desktopResident" : "companion", whale: selected, viewed }),
      signal: AbortSignal.timeout(12000),
    })
    if (res.status === 401 || res.status === 403) return { pet: null }
    if (!res.ok) throw Error("无法同步海湾")
    return res.json()
  }
  let { pet } = await request(whale)
  // A previous account's selection is not a valid default after signing in.
  if (!managed && !pet && whale && !id && viewed === undefined) ({ pet } = await request(undefined))
  if (!pet) return "{}"
  const { face, picture, ...facts } = pet
  const image = new Image()
  image.src = whaleSrc(face, picture, true)
  await image.decode()
  const canvas = document.createElement("canvas")
  const scale = 256 / Math.max(image.naturalWidth, image.naturalHeight)
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = canvas.getContext("2d")
  context.imageSmoothingEnabled = false
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return JSON.stringify({ pet: { ...facts, face, avatar: canvas.toDataURL().split(",")[1] } })
}
