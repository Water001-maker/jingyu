import { remark, request, observation } from "./behavior.mjs"
import { random } from "./games.mjs"

export class Conversation {
  constructor(ui, member = null) {
    this.ui = ui
    this.member = member
    this.token = 0
    this.screenStatus = ""
    this.reset()
  }
  reset() {
    this.token++
    this.log = []
    this.draft = ""
    this.sending = false
    this.issue = ""
    this.aiIssue = ""
    this.model = {}
    this.scene = null
    this.observed = null
    this.cooldown = 0
    this.next = Date.now() + 11500
    this.nextLook = Date.now() + 60000
    this.lastLine = ""
    this.greeted = false
    this.pending = null
    this.away = false
    this.spoke = 0
  }
  configure(model) {
    if (this.model.revision && model.revision && this.model.revision !== model.revision) this.reset()
    this.model = model
  }
  get automatic() {
    return !!(this.model.hasKey && this.model.revision && localStorage.auto === this.model.revision)
  }
  get snoozed() {
    return Number(localStorage.until) > Date.now()
  }
  append(text, role = "assistant") {
    this.log.push({ role, text })
    this.log = this.log.slice(-24)
  }
  render() {
    if (this.ui.currentChat && this.ui.currentChat !== this) return
    const { panel } = this.ui
    const thread = panel.querySelector(".thread")
    if (!thread) return
    const message = (line, cls = "") => {
      const row = document.createElement("div")
      row.className = "msg " + cls
      row.textContent = line
      thread.append(row)
    }
    thread.replaceChildren()
    if (!this.log.length) message("我在呢，今天想聊点什么？")
    for (const l of this.log) message(l.text, l.role === "user" ? "mine" : "")
    if (this.sending) message("正在想怎么回你…")
    const issue =
      this.issue || this.model.error || (!this.model.hasKey ? "请先在海湾登录并为伙伴配置模型。" : "")
    if (issue) message(issue, "error")
    panel.querySelector("input").value = this.draft
    panel.querySelector("[data-id=send]").disabled = this.sending || !this.model.hasKey
    thread.scrollTop = thread.scrollHeight
  }
  async send() {
    const q = this.draft.trim()
    if (!q || q.length > 500 || this.sending || !this.model.hasKey || !this.ui.pet) return
    const token = ++this.token
    const scene = this.automatic && this.ui.screenMode && this.scene?.until > Date.now() ? this.scene : null
    const body = request(this.ui.pet.id, this.model.revision, this.log, q, scene)
    if(this.member){
      body.actor=this.member.pet.id
      body.actorRevision=this.member.pet.revision
    }
    this.draft = ""
    this.issue = ""
    this.sending = true
    this.append(q, "user")
    this.render()
    const data = await window.desktop.ask("talk", body)
    if (token !== this.token) return
    this.sending = false
    if (data.text) this.append(data.text)
    else {
      this.log.pop()
      if (!this.draft) this.draft = q
      this.issue = data.error || "没收到回复。"
    }
    this.next = Date.now() + 180000
    this.render()
  }
  interrupt() {
    if (!this.sending) this.token++
    this.busy = false
  }
  afterGame(result) {
    const due = Math.max(Date.now() + 6000, this.spoke + 45000)
    this.pending = { due, expires: due + 60000, line: [result, "击掌", "啪！下次也一起玩吧。"] }
  }
  tick(now, idle, allowed) {
    if (idle >= 180) this.away = true
    else if (idle < 20 && this.away) {
      this.away = false
      if (this.greeted && now - this.spoke >= 180000)
        this.pending = {
          due: now,
          expires: now + 45000,
          line: ["你回来啦！我刚才给你留了个位置。", "挤一挤", "靠过来一点，这里刚好坐得下我们两个。"],
        }
    }
    if (!allowed || this.snoozed || this.busy || this.sending) return
    if (this.pending && this.pending.due <= now && this.pending.expires > now)
      return this.say(this.pending.line, false)
    if (idle >= 120 && this.greeted) return
    if (this.ui.screenMode && now >= this.nextLook && idle < 120) this.look(false)
    else if (now >= this.next) this.start(null, false)
  }
  async look(manual) {
    const ui = this.ui
    if (!ui.screenMode || this.busy || this.sending) return
    this.nextLook = Date.now() + random(60000, 90000)
    const token = ++this.token
    this.busy = true
    const value = await window.desktop.ask("inspect", { x: ui.x, y: ui.y })
    if (token !== this.token) return
    this.busy = false
    if (!ui.screenMode) return
    const tags=value.split(" ")
    const local=tags.find(tag=>tag.startsWith("local-"))?.slice(6)
    const found = observation(tags.filter(tag=>!tag.startsWith("local-")).join(" "), this.observed)
    this.screenStatus = found
      ? "已识别场景"
      : {
          skip: "已跳过可能含敏感信息的画面",
          capture: "截图失败，请检查系统权限",
          ocr: "本机识别失败，请检查 Windows 语言包",
        }[value] || "没有匹配到场景"
    if (!found) {
      if (manual) ui.notice(this.screenStatus)
      return
    }
    if (
      !manual &&
      (!ui.canSpeak() ||
        (this.lastTopic === (local || found.scene) && this.repeat > Date.now()) ||
        (found.scene === "desktop" && this.next > Date.now()))
    )
      return
    this.observed = found
    this.lastTopic = local || found.scene
    this.repeat = Date.now() + 600000
    if (found.scene === "companion") ui.peek(found.cues)
    if (ui.school?.react(local || found.scene, manual)) {
      this.next = Date.now() + 120000
      this.nextLook = Date.now() + 90000
      return
    }
    await this.start(found, manual)
  }
  async start(found, manual) {
    const ui = this.ui
    const line = found
      ? [found.line, "接话", "好呀，我陪你一起看。"]
      : remark(!this.greeted, ui.style.form, ui.pet, this.lastLine)
    this.scene = null
    if (this.automatic && ui.pet && Date.now() >= this.cooldown && !ui.offline) {
      const token = ++this.token
      this.busy = true
      const data = await window.desktop.ask(
        "talk",
        request(ui.pet.id, this.model.revision, this.log, "", found),
      )
      if (token !== this.token) return
      this.busy = false
      if (!manual && !ui.canSpeak()) return
      if (data.text) {
        this.aiIssue = ""
        if (found) this.scene = { ...found, until: Date.now() + 300000 }
        this.append(data.text)
        return this.say([data.text, "回复"], true)
      }
      this.aiIssue = (data.error || "模型暂时不可用") + "，自动搭话暂停 10 分钟。"
      this.cooldown = Date.now() + 600000
    }
    this.say(line, false)
  }
  say([line, answer, reply], ai) {
    this.greeted = true
    this.lastLine = line
    this.pending = null
    this.spoke = Date.now()
    this.next = this.spoke + random(180000, 300000)
    this.nextLook = this.spoke + random(60000, 90000)
    this.ui.bubble(
      {
        title: (this.ui.pet?.name || "小蓝鲸") + (ai ? " · AI 悄悄话" : " · 悄悄话"),
        line,
        reply,
        chat: true,
        kind: "remark",
        buttons: [
          [ai ? "chat" : "respond", answer],
          ["snooze", "安静一小时"],
        ],
      },
      32000,
    )
  }
}
