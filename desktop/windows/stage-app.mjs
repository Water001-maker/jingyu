import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL(".", import.meta.url))
export const pkg = JSON.parse(readFileSync(join(root,"package.json"), "utf8"))

// Only ship the desktop runtime. Never copy the source tree, cookies or local artwork.
export function stageApp(app, platform) {
  const { version, main, productName, name } = pkg
  mkdirSync(app, { recursive: true })
  for (const f of [
    "index.html",
    "pet.css",
    "main.cjs",
    "mode.cjs",
    "returning.cjs",
    "coast.mjs",
    "preload.cjs",
    "bay.cjs",
    "window-frame.cjs",
    "window-frame.css",
    "vision.cjs",
    "atelier.mjs",
    "atlas-library.mjs",
    "atlas-zhient.mjs",
    "atlas.mjs",
    "generation.cjs",
    "painter.cjs",
    "art/mist.png",
    "art/drum.png",
    "pet.mjs",
    "viewport.mjs",
    "conversation.mjs",
    "stage.mjs",
    "games.mjs",
    "art.mjs",
    "sprites.mjs",
    "kitten.mjs",
    "art/cat-guide.png",
    "art/cat-cow.png",
    "art/cat-rag.png",
    "art/cat-rex.png",
    "pose-mesh.mjs",
    "stride.mjs",
    "gait-fit.mjs",
    "touch.mjs",
    "art/reactions.png",
    "art/explorer.png",
    "art/stargazer.png",
    "profile.cjs",
    "identity.mjs",
    "art/sea-courier.png",
    "behavior.mjs",
    "panels.mjs",
    "school.mjs",
    "together.mjs",
    "school-play.mjs",
    "trio.mjs",
    "platform.cjs",
    "assets/blue.png",
    "assets/art.mjs",
    ...Array.from({length:9}, (_,i) => "assets/buddy" + i + ".svg"),
    ...(platform === "win32" ? ["assets/activity.exe", "assets/scene.exe", "league.cjs", "riotgames-ca.crt"] : []),
  ]) {
    cpSync(join(root, f), join(app, f), { recursive: true })
  }
  cpSync(join(root, "../../app/dispositions.mjs"),join(app,"dispositions.mjs"))
  writeFileSync(join(app, "package.json"), JSON.stringify({ version, main, productName, name }))
}
