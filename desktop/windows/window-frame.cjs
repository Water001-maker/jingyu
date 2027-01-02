/* eslint-disable @typescript-eslint/no-require-imports -- Electron main process. */
const { BrowserWindow } = require("electron")
const { readFileSync } = require("node:fs")
const { join } = require("node:path")

const day = { color: "#ffffff", symbolColor: "#39465b" }
const night = { color: "#171e2a", symbolColor: "#eef3fc" }
const frameCSS = readFileSync(join(__dirname, "window-frame.css"), "utf8")

// Keep native hit testing, system menus and Snap Layouts. The remote site
// never needs a preload, an IPC channel or access to the BrowserWindow.
function createBayWindow(visible, options) {
  if (!visible || process.platform !== "win32") return new BrowserWindow(options)
  const win = new BrowserWindow({
    ...options,
    titleBarStyle: "hidden",
    titleBarOverlay: { ...day, height: 50 },
    backgroundColor: day.color,
    icon: join(__dirname, "assets/blue.png"),
  })
  const page = win.webContents
  page.on("dom-ready", () => {
    // Also reserve the caption area for older site builds and sign-in pages.
    page.insertCSS(frameCSS).catch(error => {
      if (!page.isDestroyed()) console.warn("Window frame stylesheet", error.message)
    })
  })
  page.on("did-change-theme-color", (_event, color) => {
    if (win.isDestroyed()) return
    const palette = color?.toLowerCase() === night.color ? night : day
    win.setTitleBarOverlay(palette)
    win.setBackgroundColor(palette.color)
  })
  return win
}

module.exports = { createBayWindow }
