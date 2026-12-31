import { readFile, writeFile, mkdir, rename } from "node:fs/promises"
import { join } from "node:path"
import { createHash } from "node:crypto"
import sharp from "sharp"
import { character } from "./generation.cjs"
import { draw } from "./painter.cjs"
import { regions } from "./atlas.mjs"

export async function checkAtlas(buffer) {
  const image = sharp(buffer, { limitInputPixels: 2560 * 2560 })
  const meta = await image.metadata()
  if (meta.format !== "png" || !meta.hasAlpha) throw Error("需要透明 PNG")
  const { data, info } = await image.ensureAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true })
  const { frames } = regions(data, info.width, info.height)
  const poses = new Set()
  for (const f of frames) {
    const hash = createHash("sha256")
    for (let y = f.b; y < f.b + f.height; y++) {
      const offset = (y * info.width + f.a) * 4
      hash.update(data.subarray(offset, offset + f.width * 4))
    }
    poses.add(hash.digest("hex"))
  }
  if (poses.size < 13) throw Error("图集中重复动作过多")
  return frames
}

// Retain the validated result across receipt retries or a worker restart.
export async function paintSheet(dir, forms, kind, signal, painter = draw, reference = null) {
  if (!["cat", "human", "fish"].includes(kind)) throw Error("未知图集")
  const design = {cat:forms.cat, human:forms.human, catPose:forms.catPose, humanPose:forms.humanPose,gender:forms.gender}
  const id = createHash("sha256").update(JSON.stringify([kind,design,reference && createHash("sha256").update(reference).digest("hex")])).digest("hex")
  await mkdir(dir, { recursive:true })
  const path = join(dir, id + ".png")
  const cached = await readFile(path).catch(e=>{ if(e.code!=="ENOENT") throw e })
  if (cached) {
    await checkAtlas(cached)
    return cached
  }
  const profile = character({ forms:design }, "", "")
  const cat = kind === "cat" ? {breed:design.cat.split("，")[0],marking:design.cat} : null
  const src = await painter(profile, signal, "", reference, {cat,fish:kind==="fish"})
  const png = Buffer.from(src.split(",")[1], "base64")
  await writeFile(path + ".part", png)
  await checkAtlas(png)
  await rename(path + ".part",path)
  return png
}
