// Keep the shared download page, but build the current Mac sources, not the original release tag.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { accessSync, constants, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"

const repo = "Water001-maker/jingyu"
const tag = "desktop-preview-1"
const version = "0.12.0"
const inputs = ["desktop/mac", "desktop/school.json", "public/blue-spout.png", "public/buddy5.svg", "public/buddy6.svg"]
const root = fileURLToPath(new URL("../../", import.meta.url))
const out = join(root, "outputs", tag)
const zip = join(out, "Jingyu-macOS-arm64-" + version + ".zip")
const dmg = join(out, "Jingyu-macOS-universal-" + version + ".dmg")
const files = [zip, dmg].flatMap(file => [file, file + ".sha256"])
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

function build(temp, revision) {
  const archive = join(temp, "source.tar")
  run("git", ["archive", "--format=tar", "-o", archive, revision, ...inputs])
  run("tar", ["-xf", archive, "-C", temp])
  // Keep npm and the build outputs isolated from the developer's working tree.
  writeFileSync(join(temp, "package.json"), '{"private":true}')
  run("npm", ["install", "--include=optional", "--no-audit", "--no-fund", "sharp@0.35.4"], { cwd: temp })
  const identity = process.env.JINGYU_SIGN_IDENTITY ||
    read("git", "config", "--local", "--default", "-", "--get", "jingyu.macSigningIdentity") || "-"
  const options = { cwd: temp, env: { ...process.env, JINGYU_SIGN_IDENTITY: identity, JINGYU_ARCHIVE_REVISION: revision } }
  run("bash", ["desktop/mac/build.sh", "--dmg"], options)
  run("bash", ["desktop/mac/build.sh"], options)
  mkdirSync(out, { recursive: true })
  copyFileSync(join(temp, "outputs", "鲸语桌宠-macOS-arm64.zip"), zip)
  copyFileSync(join(temp, "outputs", "鲸语桌宠-" + version + "-macOS-universal.dmg"), dmg)
}

function verify(file, temp, revision) {
  const dest = join(temp, "unpacked")
  run("ditto", ["-x", "-k", file, dest])
  const app = join(dest, "鲸语桌宠.app")
  const plist = join(app, "Contents/Info.plist")
  const exe = join(app, "Contents/MacOS/Jingyu")
  run("plutil", ["-lint", plist])
  for (const [key, value] of Object.entries({
    CFBundleIdentifier: "fun.deepocean.jingyu.pet", CFBundleShortVersionString: version, CFBundleVersion: "21", JingyuRevision: revision,
  })) {
    check(read("plutil", "-extract", key, "raw", "-o", "-", plist) === value, "应用标识或版本不符，停止上传。")
  }
  accessSync(exe, constants.X_OK)
  run("xcrun", ["lipo", exe, "-verify_arch", "arm64"])
  run("codesign", ["--verify", "--deep", "--strict", app])
  for (const name of ["Whale.icns", "Courier.png", "Letter.png", "blue-spout.png", "school.json", "buddy5.png", "buddy6.png"])
    check(readFileSync(join(app, "Contents/Resources", name)).length, "缺少资源 " + name)
}

function publish(revision) {
  let r = release()
  for (const file of files) {
    if (!asset(r, file)) {
      run("gh", ["release", "upload", ...releaseArgs, file])
      r = release()
    }
    check(matches(r, file), "远端文件与本地不符，未覆盖 " + basename(file))
  }
  check(files.every(file => matches(r, file)), "请核对 GitHub 附件，校验未通过。")
  // Do not switch links until both formats and their checksums have been verified.
  if (r.body.includes("Jingyu-macOS-universal-0.11.0.dmg")) {
    const source = "[" + revision.slice(0, 7) + "](https://github.com/" + repo + "/commit/" + revision + ")"
    const body = r.body.replaceAll("0.11.0", version)
      .replace("### Mac 第一次打开", "### Mac 第一次打开\n\n本版支持鲸鱼小队，恢复海湾原头像，旧小人自动切换为小信使。Mac 构建源码 " + source + "。")
    run("gh", ["release", "edit", ...releaseArgs, "--notes-file", "-", "--title", r.name.replace("0.11.0", version)],
      { input: body, stdio: ["pipe", "inherit", "inherit"] })
  }
  const result = release()
  check(files.every(file => matches(result, file)), "请核对 GitHub 附件，校验未通过。")
  if (!result.body.includes(basename(dmg))) console.warn("发布说明已变化，请手动补充 Mac 下载说明。")
  console.log("Mac 附件已核对", result.html_url)
}

function main() {
  const [mode = "--build", ...extra] = process.argv.slice(2)
  check(!extra.length && ["--check", "--build", "--upload"].includes(mode),
    "用法  node desktop/mac/release.mjs [--check | --build | --upload]")
  const revision = read("git", "rev-parse", "--verify", "HEAD")
  check(!read("git", "status", "--porcelain", "--", ...inputs), "Mac 源码尚有未提交的修改，请先提交。")
  console.log("Mac", version, "构建提交", revision)
  let resume = false
  if (mode !== "--build") {
    check(api("").permissions?.push, "当前 gh 账号没有仓库写权限。")
    check(api("/commits/main").sha === revision, "当前提交与 GitHub main 不一致，请先同步。")
    const r = release()
    console.log(r.html_url, r.assets.map(a => a.name))
    if (mode === "--check") return
    if (files.some(file => asset(r, file))) {
      check(files.every(file => matches(r, file) || !asset(r, file)), "同名附件校验失败，未覆盖任何文件。")
      check(readFileSync(join(out, "mac-source.txt"), "utf8") === revision, "本地包来自其他提交，请检查发布记录。")
      resume = true
    }
  }
  check(process.platform === "darwin", "请在安装了 Xcode 的 Mac 上打包。")
  run("xcrun", ["swiftc", "--version"])
  const temp = mkdtempSync(join(tmpdir(), "jingyu-mac-"))
  try {
    if (!resume) build(temp, revision)
    verify(zip, temp, revision)
    run("bash", ["desktop/mac/installer/verify.sh", dmg, version, revision])
    for (const file of [zip, dmg])
      writeFileSync(file + ".sha256", digest(file) + "  " + basename(file) + "\n")
    if (!resume) writeFileSync(join(out, "mac-source.txt"), revision)
    console.log("本地包验证通过", zip)
    if (mode === "--upload") publish(revision)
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
