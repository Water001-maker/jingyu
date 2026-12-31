// Build the Mac companion for the existing Windows preview, from the same Git tree.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { accessSync, constants, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"

const repo = "Water001-maker/jingyu"
const tag = "desktop-preview-1"
const revision = "95af92a6a37f8a0cadde332f3dd033c4fd36e53f"
const root = fileURLToPath(new URL("../../", import.meta.url))
const out = join(root, "outputs", tag)
const zip = join(out, "Jingyu-macOS-arm64-0.11.0.zip")
const sum = zip + ".sha256"
const digest = file => createHash("sha256").update(readFileSync(file)).digest("hex")
const run = (cmd, args, options = {}) =>
  execFileSync(cmd, args, { cwd: root, encoding: "utf8", stdio: "inherit", ...options })
const read = (cmd, ...args) => run(cmd, args, { stdio: ["ignore", "pipe", "inherit"] }).trim()
const api = path => JSON.parse(read("gh", "api", "--hostname", "github.com", "repos/" + repo + path))
const releaseArgs = [tag, "--repo", "github.com/" + repo]
const asset = (r, file) => r.assets.find(a => a.name === basename(file))
function check(ok, message) {
  if (!ok) throw Error(message)
}
function release() {
  const r = api("/releases/tags/" + tag)
  check(r.tag_name === tag && !r.draft && !r.immutable && r.prerelease, "预览发布状态已变化，请检查 GitHub。")
  check(asset(r, "Jingyu-Windows-x64-0.16.0.zip")?.state === "uploaded", "没有找到 Windows 预览包。")
  return r
}
function matches(r, file) {
  const a = asset(r, file)
  return a?.state === "uploaded" && a.digest === "sha256:" + digest(file)
}

function build(temp) {
  const archive = join(temp, "source.tar")
  run("git", ["archive", "--format=tar", "-o", archive, revision, "desktop/mac", "public/blue-spout.png"])
  run("tar", ["-xf", archive, "-C", temp])
  // Keep npm and the build outputs isolated from the developer's working tree.
  writeFileSync(join(temp, "package.json"), '{"private":true}')
  run("npm", ["install", "--include=optional", "--no-audit", "--no-fund", "sharp@0.35.4"], { cwd: temp })
  const identity = process.env.JINGYU_SIGN_IDENTITY ||
    read("git", "config", "--local", "--default", "-", "--get", "jingyu.macSigningIdentity") || "-"
  run("bash", ["desktop/mac/build.sh"], {
    cwd: temp, env: { ...process.env, JINGYU_SIGN_IDENTITY: identity },
  })
  return join(temp, "outputs", "鲸语桌宠-macOS-arm64.zip")
}

function verify(file, temp) {
  const dest = join(temp, "unpacked")
  run("ditto", ["-x", "-k", file, dest])
  const app = join(dest, "鲸语桌宠.app")
  const plist = join(app, "Contents/Info.plist")
  const exe = join(app, "Contents/MacOS/Jingyu")
  run("plutil", ["-lint", plist])
  for (const [key, value] of Object.entries({
    CFBundleIdentifier: "fun.deepocean.jingyu.pet", CFBundleShortVersionString: "0.11.0", CFBundleVersion: "19",
  })) {
    check(read("plutil", "-extract", key, "raw", "-o", "-", plist) === value, "应用标识或版本不符，停止上传。")
  }
  accessSync(exe, constants.X_OK)
  run("xcrun", ["lipo", exe, "-verify_arch", "arm64"])
  run("codesign", ["--verify", "--deep", "--strict", app])
  for (const name of ["Whale.icns", "Courier.png", "Letter.png", "blue-spout.png"])
    check(readFileSync(join(app, "Contents/Resources", name)).length, "缺少资源 " + name)
}

function publish() {
  let r = release()
  for (const file of [zip, sum]) {
    if (!asset(r, file)) {
      run("gh", ["release", "upload", ...releaseArgs, file])
      r = release()
    }
    check(matches(r, file), "远端文件与本地不符，已停止且未覆盖 " + basename(file))
  }
  // Only change the placeholders in the first preview. Keep other release notes intact.
  const pending = "- Mac 0.11.0 的源码和说明已同步，应用包待补。本次附件仅有 Windows 应用、离线说明和校验文件。"
  const ready = "- Mac 0.11.0 适用于 Apple 芯片和 macOS 13 或更高版本。下载 " + basename(zip) +
    "，解压后将「鲸语桌宠.app」移到「应用程序」。预览包未做 Apple 公证。下载同名 .sha256 后可在下载目录运行 " +
    "`shasum -a 256 -c " + basename(sum) + "`。"
  const title = "鲸语桌宠 · Windows 0.16.0 / Mac 0.11.0 预览版"
  if (r.body.includes(pending)) {
    const body = r.body.replace(pending, ready).replace("## 鲸语桌宠 · Windows 0.16.0", "## " + title)
    const args = ["release", "edit", ...releaseArgs, "--notes-file", "-"]
    if (r.name === "鲸语桌宠 · Windows 0.16.0 预览版") args.push("--title", title)
    run("gh", args, { input: body, stdio: ["pipe", "inherit", "inherit"] })
  }
  const result = release()
  check(matches(result, zip) && matches(result, sum), "请核对 GitHub 附件，校验未通过。")
  if (!result.body.includes(basename(zip))) console.warn("发布说明已变化，请手动补充 Mac 下载说明。")
  console.log("Mac 附件已核对", result.html_url)
}

function main() {
  const [mode = "--build", ...extra] = process.argv.slice(2)
  check(!extra.length && ["--check", "--build", "--upload"].includes(mode),
    "用法  node desktop/mac/release.mjs [--check | --build | --upload]")
  check(read("git", "tag", "--list", tag) === tag &&
    read("git", "rev-parse", "--verify", "refs/tags/" + tag + "^{commit}") === revision,
    "本地发布标签不符，请检查 git fetch origin --tags 的结果。")
  let resume = false
  if (mode !== "--build") {
    check(api("").permissions?.push, "当前 gh 账号没有仓库写权限。")
    check(api("/commits/" + tag).sha === revision, "远端发布标签与预期不符。")
    const r = release()
    console.log(r.html_url, r.assets.map(a => a.name))
    if (mode === "--check") return
    if (asset(r, zip) || asset(r, sum)) {
      check(matches(r, zip), "已有 Mac 附件，无法用本地包核对。未覆盖任何文件。")
      resume = true
    }
  }
  check(process.platform === "darwin", "请在安装了 Xcode 的 Mac 上打包。")
  run("xcrun", ["swiftc", "--version"])
  const temp = mkdtempSync(join(tmpdir(), "jingyu-mac-"))
  try {
    const file = resume ? zip : build(temp)
    verify(file, temp)
    mkdirSync(out, { recursive: true })
    if (!resume) copyFileSync(file, zip)
    writeFileSync(sum, digest(zip) + "  " + basename(zip) + "\n")
    console.log("本地包验证通过", zip)
    if (mode === "--upload") publish()
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

try {
  main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
