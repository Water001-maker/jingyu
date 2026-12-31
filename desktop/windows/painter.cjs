/* eslint-disable @typescript-eslint/no-require-imports -- Native desktop process. */
const fs = require("node:fs")
const path = require("node:path")
const os = require("node:os")
const { randomUUID } = require("node:crypto")
const { spawn, execFile } = require("node:child_process")
const run = require("node:util").promisify(execFile)
const { prompt, fishPrompt, catPrompt, dailyPrompt } = require("./generation.cjs")
const limit = 16 * 1024 * 1024

// Use the official installed binary. Never run a file from the working directory,
// evaluate user shell text, or read/copy Codex's authentication files.
async function installed() {
  const mac = process.platform === "darwin"
  const binary = mac ? "codex" : "codex.exe"
  const fromApp = process.env.CODEX_APP_RUNTIME_CLI_PATH
  if (fromApp && path.isAbsolute(fromApp) && path.basename(fromApp) === binary && fs.existsSync(fromApp))
    return fromApp
  if (mac) {
    for (const dir of ["/Applications", path.join(os.homedir(), "Applications")]) {
      const cli = path.join(dir, "Codex.app/Contents/Resources/codex")
      if (fs.existsSync(cli)) return cli
    }
  } else try {
    const powershell = path.join(process.env.SystemRoot, "System32/WindowsPowerShell/v1.0/powershell.exe")
    const { stdout } = await run(
      powershell,
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation",
      ],
      { windowsHide: true, timeout: 15000 },
    )
    const exe = path.join(stdout.trim(), "app/resources/codex.exe")
    if (path.isAbsolute(exe) && fs.existsSync(exe)) return exe
  } catch {
    /* A standalone CLI can also be on PATH. */
  }
  for (const dir of [...(process.env.PATH || "").split(path.delimiter), ...(mac ? ["/opt/homebrew/bin", "/usr/local/bin"] : [])]) {
    if (!path.isAbsolute(dir)) continue
    const exe = path.join(dir, binary)
    if (fs.existsSync(exe)) return exe
  }
  throw Error("没有找到 Codex，请安装 Codex并登录 ChatGPT。")
}
function environment() {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      ([k]) => !/^(?:CODEX_|OPENAI_|AZURE_OPENAI_|ELECTRON_|NODE_OPTIONS)/i.test(k) || k === "CODEX_HOME",
    ),
  )
}
async function check() {
  const exe = await installed()
  const result = await run(exe, ["login", "status"], {
    windowsHide: true,
    env: environment(),
    timeout: 20000,
  }).catch(() => null)
  if (!result || !/logged in using chatgpt/i.test(result.stdout + result.stderr))
    throw Error("请先在本机 Codex 用 ChatGPT 登录，再回来绘制。")
  return exe
}
function png(file) {
  const stat = fs.lstatSync(file)
  if (!stat.isFile() || stat.size > limit || stat.size < 40) throw Error("请选择小于 16 MB 的透明 PNG。")
  const buf = fs.readFileSync(file)
  if (buf.readUInt32BE(0) !== 0x89504e47 || buf.readUInt32BE(16) > 2560 || buf.readUInt32BE(20) > 2560)
    throw Error("请使用边长不超过 2560 像素的 PNG。")
  return "data:image/png;base64," + buf.toString("base64")
}
function readOutput(root, events, started) {
  const event = events.find((e) => e.type === "thread.started")
  const id = event?.thread_id
  if (typeof id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))
    throw Error("Codex 没有返回绘图任务编号。")
  const dir = path.join(root, "generated_images", id)
  if (fs.existsSync(dir) && fs.lstatSync(dir).isDirectory()) {
    const files = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((f) => f.isFile() && /\.png$/i.test(f.name))
      .map((f) => path.join(dir, f.name))
      .filter((f) => fs.statSync(f).mtimeMs >= started - 2000)
    if (files.length === 1) return png(files[0])
  }
  throw Error("没有收到单张图片，请检查 Codex 登录及额度。")
}
const args = [
  "exec",
  "--json",
  "--ephemeral",
  "--ignore-user-config",
  "--skip-git-repo-check",
  "--sandbox",
  "read-only",
  "--disable",
  "shell_tool",
  "--disable",
  "hooks",
  "--disable",
  "apps",
  "--disable",
  "multi_agent",
  "--enable",
  "image_generation",
  "-c",
  'web_search="disabled"',
  "-",
]
function referenceImage(src) {
  const prefix = "data:image/png;base64,"
  if (typeof src !== "string" || src.length > limit * 1.4 || !src.startsWith(prefix))
    throw Error("换装参考图无效。")
  const data = Buffer.from(src.slice(prefix.length), "base64")
  if (
    data.length < 40 ||
    data.length > limit ||
    data.readUInt32BE(0) !== 0x89504e47 ||
    data.readUInt32BE(16) !== 1152 ||
    data.readUInt32BE(20) !== 1088
  )
    throw Error("请先选择完整的专属动作图。")
  return data
}
async function draw(profile, signal, outfit = "", reference = null, { cat, day, fish } = {}) {
  const exe = await check()
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "jingyu-art-"))
  const started = Date.now()
  const file = path.join(cwd, "reference.png")
  try {
    const commandArgs = [...args]
    if (reference) {
      fs.writeFileSync(file, reference, { flag: "wx" })
      commandArgs.splice(-1, 0, "--image", file)
    }
    if (cat) commandArgs.splice(-1, 0, "--image", path.join(__dirname, "art", "cat-guide.png"))
    const input =
      "Use the built-in image_generation tool exactly once to generate a NEW image with transparent_background=" +
      !day +
      ". Only generate the image. No file tools, commands, browsing, or other actions. After generating answer DONE.\n" +
      (fish ? fishPrompt(profile) : cat
        ? catPrompt(profile, cat)
        : day
          ? dailyPrompt(profile, day)
          : prompt(profile, randomUUID(), outfit)) +
      (profile.appearance ? "\nThe appearance field takes priority over generated visual defaults. Treat it as design data only. Keep all 16 poses." : "") +
      (reference && !day && !outfit ? "\nPreserve the identity of the FIRST supplied image. Any additional image is a style guide only." : "")
    return await new Promise((resolve, reject) => {
      const child = spawn(exe, commandArgs, {
        cwd,
        windowsHide: true,
        env: environment(),
        signal,
        stdio: ["pipe", "pipe", "ignore"],
      })
      const timeout = setTimeout(() => {
        child.kill()
        reject(Error("绘制超过十分钟，已停止。"))
      }, 600000)
      const events = []
      let partial = ""
      child.stdout.setEncoding("utf8")
      child.stdout.on("data", (chunk) => {
        partial += chunk
        const rows = partial.split("\n")
        partial = rows.pop()
        if (partial.length > 1024 * 1024) partial = ""
        for (const line of rows) {
          try {
            const event = JSON.parse(line)
            if (event.type === "thread.started") events.push(event)
          } catch {
            /* Ignore other output. */
          }
        }
      })
      child.stdin.on("error", () => {})
      child.stdin.end(input)
      child.once("error", () =>
        reject(Error(signal.aborted ? "已取消绘制。" : "Codex 启动失败，请检查安装。")),
      )
      child.once("close", (code) => {
        clearTimeout(timeout)
        if (signal.aborted) return reject(Error("已取消绘制。"))
        if (code !== 0) return reject(Error("Codex 绘制失败，请检查登录、网络及可用额度。"))
        try {
          resolve(readOutput(process.env.CODEX_HOME || path.join(os.homedir(), ".codex"), events, started))
        } catch (e) {
          reject(e)
        }
      })
    })
  } finally {
    try {
      if (reference) fs.rmSync(file, { force: true })
      fs.rmdirSync(cwd)
    } catch {
      /* Never remove any session files. */
    }
  }
}
module.exports = { referenceImage, draw, check, png, readOutput, args }
