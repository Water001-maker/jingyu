// eslint-disable-next-line @typescript-eslint/no-require-imports -- Sandboxed preloads use Electron's limited require.
const { contextBridge, ipcRenderer } = require("electron")
let receiver
const pending = []
ipcRenderer.on("update", (_event, type, value) => {
  if (receiver) receiver(type, value)
  else pending.push([type, value])
})
contextBridge.exposeInMainWorld("desktop", {
  on: (fn) => {
    receiver = fn
    for (const msg of pending.splice(0)) fn(...msg)
  },
  command: (name, data) => ipcRenderer.send("command", name, data),
  ask: (name, data) => ipcRenderer.invoke("ask", name, data),
})
