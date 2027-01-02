import { join } from "node:path"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import "./assets.mjs"

const win = process.env.SystemRoot
const fx = join(win, "Microsoft.NET", "Framework64", "v4.0.30319")
execFileSync(
  join(fx, "csc.exe"),
  ["/nologo", "/codepage:65001", "/target:exe", "/platform:x64", "/out:assets/activity.exe", "activity.cs"],
  { cwd: fileURLToPath(new URL(".", import.meta.url)), stdio: "inherit" },
)
const libs = ["System.Runtime", "System.Runtime.WindowsRuntime", "System.Drawing", "System.Windows.Forms"]
const metadata = ["Foundation", "Media", "Graphics", "Globalization", "Storage"]
execFileSync(
  join(fx, "csc.exe"),
  [
    "/nologo",
    "/codepage:65001",
    "/target:exe",
    "/platform:x64",
    "/out:assets/scene.exe",
    "/reference:" + join(fx, "System.Web.Extensions.dll"),
    "/resource:../../app/window-topics.json,topics",
    "/resource:../../app/window-evidence.json,evidence",
    ...libs.map((s) => "/reference:" + join(fx, s + ".dll")),
    ...metadata.map((s) => "/reference:" + join(win, "System32", "WinMetadata", "Windows." + s + ".winmd")),
    "scene.cs",
  ],
  { cwd: fileURLToPath(new URL(".", import.meta.url)), stdio: "inherit" },
)
