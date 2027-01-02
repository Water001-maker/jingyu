import { localLook } from "../app/PortraitStudio"
import { desktopSnapshot } from "./companion"
import { createRoot } from "react-dom/client"
import { LogOut } from "lucide-react"
// Keep exactly the same stylesheet order as the main app.
import "../app/layout"
import Community from "../app/Community"

const path = location.pathname.replace(/\/$/, "")
function readThreadId(path) {
  const raw = /^\/post\/([^/]+)$/.exec(path)?.[1] ?? ""
  // Let Community show its missing-post page for a malformed copied URL.
  try { return decodeURIComponent(raw) } catch { return raw }
}
const threadId = readThreadId(path)
const newsId = /^\/news\/([^/]+)$/.exec(path)?.[1]

const icpNumber = document.querySelector('meta[name="icp-number"]')?.content
const guest = document.querySelector('meta[name="deepocean-visitor"]')?.content === "guest"
const logout = !guest && <form action="/auth/logout" method="post">
  <button type="submit"><LogOut size={14} aria-hidden="true" />退出登录</button>
</form>
const filing = icpNumber && <span><a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">{icpNumber}</a></span>
if (!path && location.search === "?companion=1") {
  window.jingyuCompanion = desktopSnapshot
  window.jingyuLook = localLook
  document.getElementById("app").textContent = "鲸语桌宠 · 请从桌宠应用打开"
} else createRoot(document.getElementById("app")).render(
  <Community siteName={document.title} threadId={threadId} newsId={newsId} ranking={path === "/hot"} logout={logout} filing={filing} />
)
