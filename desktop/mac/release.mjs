import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { join } from "node:path"
import { mkdtempSync, rmSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { createHash } from "node:crypto"
import { pkg } from "../windows/stage-app.mjs"

const root = fileURLToPath(new URL("../../", import.meta.url))
const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: "inherit" })
const read = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim()
const tag = "desktop-v" + pkg.version
const repo = "Water001-maker/jingyu"
// The existing read-only Actions workflow collects this fixed staging directory.
const out = join(root, "outputs", process.env.GITHUB_ACTIONS ? "desktop-preview-1" : tag)
const files = ["arm64-" + pkg.version + ".zip", "universal-" + pkg.version + ".dmg"]
  .map(name => join(out, "Jingyu-macOS-" + name))
const revision = read("rev-parse", "HEAD")
if (process.platform !== "darwin") throw Error("请在 Mac 上运行打包脚本")
if (read("status", "--porcelain", "--", "desktop/mac", "desktop/windows", "app/dispositions.mjs", "public"))
  throw Error("请先提交桌宠源文件，再从对应提交打包")
if (!["--build", "--publish"].includes(process.argv[2])) throw Error("使用 --build 或 --publish")
const temp = mkdtempSync(join(tmpdir(), "jingyu-mac-"))
try {
  run("git", ["archive", "--format=tar", "-o", join(temp,"source.tar"), revision,
    "desktop/mac", "desktop/windows", "app/dispositions.mjs", "public/blue-spout.png",
    ...Array.from({length:9}, (_, i) => "public/buddy" + i + ".svg")])
  run("tar", ["-xf", "source.tar"], temp)
  run("npm", ["ci", "--include=optional", "--no-audit", "--no-fund"], join(temp,"desktop/mac/runtime"))
  mkdirSync(out, {recursive:true})
  run(process.execPath, ["desktop/mac/runtime/package.mjs", revision, join(root, "outputs/deck-macos.png"), ...files], temp)
  for (const file of files) {
    const hash = createHash("sha256").update(readFileSync(file)).digest("hex")
    writeFileSync(file + ".sha256", hash + "  " + file.split("/").pop() + "\n")
    console.log(hash, file)
  }
  if (process.argv[2] === "--publish") {
    if (read("rev-parse", tag + "^{commit}") !== revision) throw Error("发布标签与本地提交不同")
    run("gh", ["release", "upload", tag, "--repo", repo, ...files.flatMap(f => [f, f+".sha256"])])
  }
} finally {
  rmSync(temp, { recursive:true, force:true })
}
