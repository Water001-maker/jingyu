const path = require("node:path")
const os = require("node:os")
const mac = process.platform === "darwin"
const data = mac ? path.join(os.homedir(), "Library/Application Support") : process.env.LOCALAPPDATA
const atlasRoot = data && path.join(data, "JingyuAtlas")
function nativeTool(name) {
  return mac
    ? path.join(process.resourcesPath, "../Helpers", "JingyuNative")
    : path.join(__dirname, "assets", name + ".exe")
}
module.exports = { mac, atlasRoot, nativeTool }
