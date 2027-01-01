import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import electron from "electron"

// Only the selected IDs go into a loopback fixture. The test profile has no credentials.
const names = process.argv.slice(2)
let ids = ["qa-a", "qa-b", "qa-c"]
if (names.length) {
  if (new Set(names).size !== 3 || names.length !== 3) throw Error("请指定三位不同伙伴的完整名字")
  const roster = JSON.parse(readFileSync(join(process.env.LOCALAPPDATA,"JingyuAtlas","roster.json"),"utf8").replace(/^\uFEFF/, ""))
  ids = names.map(name=>{
    const matches = roster.filter(p=>p.name===name)
    if (matches.length!==1) throw Error("本地图鉴未唯一匹配 " + name)
    return matches[0].id
  })
}
const fixture = {PET_CHECK_FORMS:"1", PET_CHECK_MANAGED:"1"}
const env = Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith("PET_")))
function run(settings) {
  const args = [".", "--smoke", "--force-device-scale-factor=1"]
  if(settings.PET_CHECK_FORMS)args.push("--bay-team="+ids.join(","))
  const result = spawnSync(electron, args, {
    windowsHide: true, stdio:"inherit", timeout:60000,
    env: {...env,...settings}
  })
  if (result.error) throw result.error
  if (result.status!==0) process.exitCode=1
}
run(fixture)
run({...fixture,PET_CHECK_AUTO:"1"})
run({PET_CHECK_DRAG:"1"})
for (const edge of ["0","1"]) run({
  ...fixture, PET_QA_EDGE:edge, PET_QA_NAMES:JSON.stringify(names),
  PET_RECORD_PLAY:process.env.PET_RECORD_PLAY || "metrics"
})
