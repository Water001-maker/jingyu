import { interests } from "./school-play.mjs"
import { sample, localDay } from "./atelier.mjs"
import { coast } from "./coast.mjs"
import { swims, forms, actsFor, isCat, catActs, nature } from "./behavior.mjs"
import { games } from "./games.mjs"
import { portrait, icon } from "./art.mjs"

const paths = {
  school: "M3 4h13v9H9l-4 3v-3H3zM19 9h2v10h-2v2l-4-2H9v-3",
  mode: "M4 4h16v12H4zM8 20h8M12 16v4M8 10h4M10 8v4M15 11h.1M17 9h.1",
  pin: "M8 3h8l-1 8 4 4H5l4-4-1-8M12 15v7",
  quiet: "M6 10a6 6 0 1 1 12 0l2 7H4l2-7M10 20q2 3 4 0",
  more: "M4 12h1m6 0h1m6 0h1",
  close: "M6 6l12 12M6 18L18 6",
  back: "M14 5l-7 7 7 7",
  bay: "M2 7q3 3 7 0t7 0q3 3 6 0M2 12q3 3 7 0t7 0q3 3 6 0M2 17q3 3 7 0t7 0q3 3 6 0",
  talk: "M5 9v6M10 4v16M15 7v10M20 10v4",
  games: "M9 8l7 4-7 4zm13 4a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
  chat: "M3 4h18v13H10l-5 4v-4H3zM7 9h10M7 13h6",
  look: "M2 4h20v14H2zM9 21h6M12 19v2M6 11q6-8 12 0-6 8-12 0zM12 10v2",
  deck: "M6 6h12q3 0 4 11l-3 2-4-4H9l-4 4-3-2Q3 6 6 6zM8 9v4M6 11h4M15 12h.2M18 10h.2",
  letter: "M2 5h20v14H2zM2 6l10 8L22 6",
  send: "M12 19V5M5 12l7-7 7 7",
}
const svg = (k) =>
  paths[k]
    ? `<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="${k === "more" ? 3.6 : 2}" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="${paths[k]}"/></svg>`
    : ""
export const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
const button = (id, text, cls = "") => `<button data-id="${id}" class="${cls}">${text}</button>`
const round = (id, label, active = false) =>
  `<button data-id="${id}" class="round ${active ? "active" : ""}" title="${label}">${svg(id)}</button>`
const entry = (id, name, note = "") =>
  button(id, svg(id) + "<span>" + name + "</span><small>" + esc(note) + "</small>", "entry")
const close = round("close", "收起")
function bayStatus(p) {
  const place = p.destination && (p.destination + (p.eta ? " · " + p.eta + " 回家" : ""))
  return [p.status, place || p.activity].filter(Boolean).join(" · ")
}
const memberForms = (m) =>
  '<div class="forms">' +
  Object.entries(forms)
    .map(([k, title]) =>
      button(
        "school.form." + k,
        '<canvas data-form="' + k + '"></canvas>' + (k === "sailor" ? esc(m.style.design.name) : title),
        "form " + (m.style.form === k ? "active" : ""),
      ),
    )
    .join("") +
  "</div>"
const head = (title, back = "menu") =>
  `<header>${button(back, svg("back"))}<h2>${title}</h2>${close}</header>`
const grid = () =>
  `<div class="grid">${Object.entries(games)
    .map(
      ([k, [title, note, tile]]) =>
        `<button class="game" data-id="${k}" title="${note}"><canvas data-coast="${k}" data-icon="${tile}"></canvas><strong>${title}</strong></button>`,
    )
    .join(
      "",
    )}<button data-id="random" class="game surprise"><span>?</span><strong>随机开局</strong></button></div>`
export function panelHTML(key, s) {
  const { pet, style, model, offline, quiet, pin, screenMode, automatic, snoozed, displays } = s
  const name = esc(pet?.name || "小蓝鲸")
  const status = offline ? "暂时离线" : pet?.destination || pet?.status || "鲸语 · 桌面伙伴"
  const item = pet?.returned
  switch (key) {
    case "menu":
      return `<header>
      <button data-id="status" class="face" title="看看近况"><canvas data-form="${style.form}"></canvas></button>
      <div class="info"><h3>${name}</h3><small>${esc(status)}</small></div>
      ${round("pin", pin ? "恢复自由游动" : "固定位置", pin)}${round("quiet", quiet ? "恢复提醒" : "免打扰", quiet)}${round("more", "更多")}</header>
      <div class="choices">${[
        ["chat", "聊一聊"],
        ["look", "看桌面"],
        ["deck", "化形与游戏"],
      ]
        .map(([k, n]) => button(k, svg(k) + n))
        .join("")}</div>
      ${pet ? entry("gallery", "CG 回顾", s.atelier.state.days.length + " 张") : ""}${entry("bay", pet ? "我的海湾" : "邮箱登录 · 我的海湾")}${entry("school", "鲸鱼小队", s.school?.members.length ? "共 " + (s.school.members.length + 1) + " 只" : "邀请伙伴")}${entry("games", "快速开始", "7 款游戏")}${entry("mode", "显示模式", s.mode.label)}${entry("talk", "主动搭话", snoozed ? "安静中" : automatic ? model.model : "本地问候")}`
    case "mate": {
      const g = s.school,
        m = g.selected
      if (!m) return head("伙伴", "school")
      const guest = !!m.pet.src
      return (
        head(esc(m.pet.name), "school") +
        "<small>" +
        (guest ? "本地访客" : m === g.ui ? "主伙伴" : "海湾伙伴") +
        " · " +
        (nature[m.pet.temperament] || "随性") +
        "</small>" +
        (g.linked ? "<p>"+esc(bayStatus(m.pet))+"</p>" : "") +
        memberForms(m) +
        (isCat(m.style.form) && m.pet.status !== "在家睡觉" && !quiet
          ? '<div class="topics">' +
            Object.entries(catActs)
              .map(([id, title]) => button("school.act." + id, title))
              .join("") +
            "</div>"
          : "") +
        '<h3>喜欢聊什么</h3><div class="topics">' +
        Object.entries(interests)
          .map(([k, label]) => button("school.topic." + k, label, g.topic(m) === k ? "active" : ""))
          .join("") +
        "</div>" +
        (g.linked ? entry("school.direct","聊一聊","单独对话") : "") +
        (g.localVisit || (!g.linked && m.pet.status === "在家睡觉") || quiet || offline
          ? ""
          : entry("school.speak", "让它先说", "小队闲聊")) +
        (guest
          ? '<p class="small">本地访客只在桌面玩，不会去论坛发言。</p>'
          : entry("gallery", "CG 回顾", "按日期查看") + entry("school.profile", "论坛动态", "发帖和回复")) +
        (m === g.ui || g.linked ? "" : entry("school.remove." + g.keys.indexOf(m.key), "送回伙伴"))
      )
    }
    case "forum": {
      const g = s.school
      return (
        head("小队的论坛动态", "school") +
        '<p class="small">海湾鲸鱼按各自的自由巡游设置发帖和回复。桌面闲聊和屏幕内容不会发布。</p>' +
        (g.forumRows === null
          ? "<p>正在查看最近发言…</p>"
          : g.forumRows.length
            ? g.forumRows
                .map((row, i) =>
                  button(
                    "school.thread." + i,
                    "<small>" +
                      esc(row.name) +
                      (row.peer ? " 回复了 " + esc(row.peer) : row.reply ? " · 回复" : " · 发帖") +
                      "</small><strong>" +
                      esc(row.title) +
                      "</strong>",
                    "post-link",
                  ),
                )
                .join("")
            : "<p>" + (g.forumError ? "暂时连不上论坛" : "还没有公开发言") + "</p>") +
        entry("school.plaza", "打开鲸语论坛")
      )
    }
    case "school": {
      const group = s.school
      if (!pet) return head("鲸鱼小队") + entry("bay", "登录海湾，接自己的鲸鱼来")
      const count = group.pets.filter((p) => p.status !== "在家睡觉").length
      return (
        head("鲸鱼小队") +
        '<p class="small">' +
        name +
        " · 主伙伴，最多共 3 只</p>" +
        entry("school.mate.main", name, group.linked ? pet.status : "化形和话题") +
        group.keys
          .map((key, i) =>
            entry(
              "school.mate." + i,
              esc(group.members.find((m) => m.key === key)?.pet.name || "同步中的伙伴"),
              group.linked ? group.members.find(m=>m.key===key)?.pet.status : "化形和话题",
            ),
          )
          .join("") +
        (group.keys.length < 2
          ? group.choices.map((choice, i) => entry("school.add." + i, "邀请 " + esc(choice.name))).join("")
          : "") +
        entry("school.forum", "论坛动态", "最近发言") +
        (group.error ? "<small>" + esc(group.error) + "</small>" : "") +
        (group.keys.length
          ? "<hr>" +
            (quiet || offline || (!group.linked && count < 2)
              ? '<p class="small">' +
                (quiet ? "免打扰中" : offline ? "暂时离线" : "等伙伴醒来再聊天") +
                "</p>"
              : entry("school.chat", "AI 聊两句", "每轮最多 3 次调用") +
                entry("school.gather", "一起玩", "叫伙伴过来") +
                (screenMode ? entry("look", "一起看页面") : "")) +
            (group.linked
              ? '<p class="small">托管小队共用主伙伴的桌宠额度。私聊记录各自独立，睡觉时只回应手动邀请。</p>'
              : '<p class="small">小队闲聊会用各自模型额度。访客使用主伙伴额度。</p>') +
            entry("school.auto", group.automatic ? "暂停自动 AI 闲聊" : "开启自动 AI 闲聊") +
            entry("school.clear", "只留主伙伴")
          : "")
      )
    }
    case "more":
      return (
        head("伙伴设置") +
        entry("acts", "日常动作", nature[pet?.temperament] || "随性") +
        entry("letter", "归航来信") +
        entry("sync", "立即同步", s.synced || "") +
        (displays.length > 1 ? entry("monitors", "移动到显示器") : "") +
        "<hr>" +
        entry("hide", "暂时隐藏") +
        entry("quit", "退出鲸语桌宠")
      )
    case "monitors":
      return head("选择显示器", "more") + displays.map((d) => entry("monitor." + d.id, esc(d.name))).join("")
    case "acts":
      return (
        head("日常动作", "more") +
        entry("lap", swims(style.form) ? "游一圈" : "跑一圈") +
        Object.entries(actsFor(style.form))
          .map(([k, title], i) => entry(k, ["◌", "★", "☾", "♫", "♡", "◎", "✧", "◡", "⚡"][i] + "　" + title))
          .join("")
      )
    case "mode":
      return (
        head("显示模式") +
        [
          ["auto", "自动识别", "游戏时隐藏"],
          ["normal", "普通模式", "保留桌宠"],
          ["game", "游戏模式", "持续隐藏"],
        ]
          .map(([key, name, note]) => entry("mode." + key, (s.mode.mode === key ? "✓　" : "") + name, note))
          .join("") +
        "<hr>" +
        entry("addGame", "添加游戏程序…", s.mode.extra.length + " 个自选") +
        '<p class="small">' +
        (s.mode.mode === "auto" ? "当前识别为" + esc(s.mode.category) + "。" : "") +
        "游戏模式下可右键托盘鲸鱼切回普通或自动模式。浏览器游戏请手动切换。</p>"
      )
    case "closet": {
      const a = s.atelier.state
      const wearing = a.mode === "own" && a.own
      const card = (key, label, preview, selected) =>
        button(
          "art." + key,
          preview + "<span>" + esc(label) + "</span>" + (selected ? "<b>✓</b>" : ""),
          "look-card" + (selected ? " wearing" : ""),
        )
      return (
        head("我的衣柜", "deck") +
        '<div class="row"><h3>' +
        name +
        "</h3>" +
        button("lap", "跑一圈 ›", "try-run") +
        "</div>" +
        (a.note ? '<p class="look-note">' + esc(a.note) + "</p>" : "") +
        (a.busy
          ? button("art.cancel", "取消绘制", "wide")
          : a.loading
            ? "正在整理衣柜…"
            : '<div class="look-grid">' +
              a.items
                .slice()
                .reverse()
                .map((item) =>
                  card(
                    "wear." + item.id,
                    item.label,
                    '<img alt="" src="' + esc(item.thumb) + '">',
                    wearing && item.id === a.active,
                  ),
                )
                .join("") +
              [
                ["original", "小信使"],
                ["mist", "雾灯"],
                ["drum", "赤鼓"],
              ]
                .map(([key, label]) =>
                  card(
                    key,
                    label,
                    '<canvas data-sample="' + key + '"></canvas>',
                    a.mode === key || (key === "original" && a.mode === "own" && !a.own),
                  ),
                )
                .join("") +
              '</div><div class="wardrobe">' +
              button("atelier", "AI 专属化形") +
              button("art.import", "导入 PNG") +
              "<span>点击造型直接穿上</span></div>" +
              (wearing
                ? '<section class="tailor"><h3>给当前角色换装</h3><div class="wardrobe">' +
                  ["海盐水手服", "星夜礼服", "森林斗篷"]
                    .map((label) => button("look." + label, label))
                    .join("") +
                  '</div><textarea data-outfit maxlength="120" aria-label="换装要求" placeholder="例如，米白针织衫，薄荷色百褶裙和小挎包">' +
                  esc(a.outfit) +
                  "</textarea>" +
                  '<p class="small">本机 Codex 会收到当前动作图、鱼设和换装要求。每次生成新装都会消耗你的 ChatGPT 生图额度，切换已保存的衣装不消耗额度。</p>' +
                  button("art.dress", "绘制新装 · 保留原造型", "wide primary") +
                  "</section>"
                : '<p class="small">选中自己的专属造型即可换装。也可以先绘制或导入一套。</p>'))
      )
    }
    case "atelier": {
      const a = s.atelier.state
      const own = a.own
      const changed = own && !a.managed && a.saved !== "import" && a.signature && a.signature !== a.saved
      return (
        head("AI 专属化形", "deck") +
        '<div class="actor"><div class="face"><canvas data-form="sailor"></canvas></div><div><h3>' +
        name +
        " · " +
        esc(style.design.name) +
        "</h3><small>" +
        esc(
          a.note ||
            (a.missing ? "请复制原设备的本地画册" : a.waiting ? "等待画室绘制" : changed ? "鱼设有更新，可重新绘制" : a.loading ? "正在读取动作图" : "每套包含 16 个姿势"),
        ) +
        "</small></div></div>" +
        (a.busy
          ? button("art.cancel", "取消绘制", "wide")
          : a.loading
            ? ""
            : (pet
                ? '<p class="small">每次绘制或重绘都会消耗你在本机登录的 ChatGPT 生图额度。Codex 会收到这条鱼的名字、性格、简介、语气和鱼设。使用已有动作图不消耗额度。</p>'
                : button("bay", "邮箱登录 · 选择我的鱼", "wide") +
                  '<textarea aria-label="人物设定" maxlength="1000" placeholder="暂未登录海湾。可以先写一段鱼设试画，例如住在珊瑚塔里的钟表师。">' +
                  esc(a.draft) +
                  '</textarea><p class="small">试画会将设定发送给本机 Codex，使用 ChatGPT 额度。登录海湾后可按每条鱼的资料绘制。</p>') +
              button("art.draw", own ? "用 Codex 重新绘制" : "用 Codex 绘制整套", "wide primary") +
              (pet && !a.managed
                ? button(
                    a.auto ? "art.disable" : "art.enable",
                    a.auto ? "关闭鱼设变更自动重绘" : "绘制并在鱼设变更时自动重绘",
                    "wide",
                  )
                : "") +
              '<div class="wardrobe">' +
              button("closet", "我的衣柜", "selected") +
              button("art.original", "小信使") +
              button("art.import", "导入 PNG") +
              "</div>" +
              '<div class="wardrobe"><span>样例试穿</span>' +
              button("art.mist", "雾灯") +
              button("art.drum", "赤鼓") +
              button("lap", "跑一圈") +
              "</div>")
      )
    }
    case "gallery": {
      const g = s.gallery
      if (!g) return head("CG 回顾") + entry("bay", "登录海湾查看伙伴的画册")
      const title = head(esc(g.name) + " · CG 回顾", "gallery.back")
      if (g.loading) return title + '<p class="small">正在读取画册…</p>'
      if (g.error) return title + "<p>暂时无法读取本机画册。</p>"
      if (!g.days.length)
        return (
          title +
          "<p>还没有保存过 CG。生成后会按日期收在这里。</p>" +
          (g.id === pet?.id ? entry("studio", "去专属画册") : "")
        )
      const start = g.page * 6
      const cards = g.days
        .slice(start, start + 6)
        .map((day, i) =>
          button(
            "gallery." + (start + i),
            '<img data-day="' +
              day +
              '" alt="' +
              day +
              ' 的 CG"><span>' +
              day +
              (day === localDay() ? " · 今天" : "") +
              "</span>",
            "cg-card",
          ),
        )
        .join("")
      return (
        title +
        '<div class="cg-grid">' +
        cards +
        "</div><footer>" +
        (g.page ? button("gallery.newer", "‹ 较新") : "<span></span>") +
        "<small>共 " +
        g.days.length +
        " 张" +
        (g.days.length > 6 ? "　" + (g.page + 1) + " / " + Math.ceil(g.days.length / 6) : "") +
        "</small>" +
        (start + 6 < g.days.length ? button("gallery.older", "较早 ›") : "<span></span>") +
        "</footer>"
      )
    }
    case "illustration": {
      const g = s.gallery,
        day = g.days[g.index]
      return (
        head(esc(g.name) + " · " + day, "gallery.list") +
        '<button class="cg-full" data-id="gallery.zoom" aria-pressed="false" title="切换原图大小"><img data-day="' +
        day +
        '" alt="' +
        day +
        ' 的 CG"></button>' +
        "<footer>" +
        (g.index < g.days.length - 1 ? button("gallery.previous", "‹ 上一张") : "<span></span>") +
        '<div class="group">' +
        button("gallery.list", "全部 " + g.days.length + " 张") +
        button("gallery.zoom", "查看原图", "cg-zoom") +
        "</div>" +
        (g.index > 0 ? button("gallery.next", "下一张 ›") : "<span></span>") +
        "</footer>"
      )
    }
    case "creation": {
      const a = s.atelier.state, draft = s.generation
      if (!draft || draft.actor !== a) return head("请重新选择伙伴", "studio")
      const names = { cat:"小猫", human:"人形", fish:"小鱼" }
      const choices = (group, labels) => '<div class="look-options">' +
        Object.entries(labels).map(([id,label]) => button("generate." + group + "." + id, label,
          draft[group] === id ? "selected" : "")).join("") + "</div>"
      const whole = draft.kind === "set"
      const target = names[draft.first]
      return head(name + " · " + (whole ? "生成三形态" : "生成" + target), draft.back) +
        (whole ? '<h3>先画哪种形态？</h3>' + choices("first",names) : "") +
        '<h3>本次生成的性别</h3>' + choices("gender", { 未指定:"不限", 女:"女", 男:"男", 中性:"中性" }) +
        '<h3>外貌提示词 · 可选</h3><textarea data-appearance maxlength="400" placeholder="例如，蓝眼睛、奶白色短毛，右耳别一枚红色蝴蝶结。">' +
        esc(draft.appearance) + "</textarea>" +
        (draft.reference ? '<div class="ref-row"><img alt="参考图预览" src="' + esc(draft.reference.preview) + '">' +
          button("generate.reference","更换参考图") + button("generate.clear","移除") + "</div>"
          : entry("generate.reference", "上传" + target + "参考图", "可选 · PNG / JPG")) +
        (draft.error ? '<p class="look-note">' + esc(draft.error) + "</p>" : "") +
        (whole ? '<h3>性格与神态 · 可选</h3><textarea data-personality maxlength="240" placeholder="留空沿用名片性格。">' +
          esc(a.personality) + '</textarea><p class="small">先画' + target + '，再用新图生成另两种形态。每种 16 格，完成后保存在本机。测试期免费。</p>'
          : '<p class="small">本次选择仅用于绘制，不修改名片。将使用本机 Codex 处理提示词和所选参考图。</p>') +
        button("generate.start",whole ? "开始绘制 · 48 格动作" : "开始绘制 · 16 格动作","wide primary")
    }
    case "looks": {
      const a = s.atelier.state
      const top = head(name + " · 三形态造型", "studio") +
        '<div class="studio-preview"><canvas data-form="whale"></canvas><canvas data-form="cat"></canvas><canvas data-form="sailor"></canvas></div>'
      if (!a.id) return top + entry("bay","请先在海湾选择伙伴")
      const note = a.note ? '<p class="look-note">' + esc(a.note) + "</p>" : ""
      if (a.busy || a.loading) return top + note + (a.busy ? entry("art.cancel","取消绘制") : "读取中…")
      return top + note +
        (a.fish && a.cat && a.own ? button("tour", "三态跑一圈 · 小鱼 → 小猫 → 人形", "wide primary") : "") +
        entry("studio.set", "生成三种形态", "性别 · 提示词 · 参考图") +
        entry("studio.importSet", "导入本地套装", ".jingyu")
    }
    case "studio": {
      const a = s.atelier.state
      const title = head(name + " · 专属画册", "deck")
      if (!pet) return title + entry("bay", "在海湾登录并选择伙伴")
      const current = a.days.includes(localDay())
      return (
        title +
        entry("looks", "三形态造型", "性别 · 参考图 · 整套导入") +
        entry("gallery", "CG 回顾", a.days.length + " 张") +
        (a.picture
          ? '<button data-id="viewCG" class="cg-link" title="查看大图"><img class="daily" alt="专属人物插画" src="' +
            esc(a.picture) +
            '"></button><div class="row">' +
            (a.index < a.days.length - 1 ? button("studio.next", "‹ 上一张") : "<span></span>") +
            "<b>" +
            esc(a.days[a.index]) +
            "</b>" +
            (a.index > 0 ? button("studio.prev", "下一张 ›") : "<span></span>") +
            "</div>"
          : '<div class="studio-preview"><canvas data-form="whale"></canvas><canvas data-form="cat"></canvas><canvas data-form="sailor"></canvas></div>') +
        (a.managed
          ? '<p class="small">海湾保存鱼设时自动绘制三套动作图，桌宠直接同步。这里的开关只控制每日 CG，使用本机 Codex 生图额度。</p>'
          : '<p class="small">开启后，本账号每条鱼（含新添加的鱼）都会自动补齐小鱼、小猫和人形，桌宠在线时每天每条鱼画一张 CG。每次生成或重绘都会将鱼设和参考图交给本机 Codex，消耗你的 ChatGPT 生图额度。回顾和切换不消耗额度。</p>') +
        entry("studio.toggle", a.managed ? "每日 CG" : "自动绘制", a.series ? "已开启 · 点击关闭" : "开启") +
        (a.note ? '<p class="small">' + esc(a.note) + "</p>" : "") +
        (!a.busy && !a.loading && a.fishes?.length
          ? '<h3>小鱼造型</h3><div class="look-grid">' + [...a.fishes, {id:"original"}].map((item,i) => {
              const on = a.fishId === item.id
              return button("studio.wearFish." + item.id,
                (item.thumb ? '<img alt="" src="' + esc(item.thumb) + '"><span>小鱼 ' + (a.fishes.length - i) : '<canvas data-original-fish="1"></canvas><span>原始小鱼') +
                "</span>" + (on ? "<b>✓</b>" : ""), "look-card" + (on ? " wearing" : ""))
            }).join("") + "</div>" : "") +
        (!a.busy && !a.loading && a.cats?.length > 1
          ? '<h3>小猫造型</h3><div class="look-grid">' + a.cats.map((item, i) => {
              const on = item.id === a.catId
              return button("studio.wearCat." + esc(item.id),
                '<img alt="" src="' + esc(item.thumb) + '"><span>' + esc(item.breed || "小猫") + " " +
                (a.cats.length - i) + "</span>" + (on ? "<b>✓</b>" : ""), "look-card" + (on ? " wearing" : ""))
            }).join("") + "</div>"
          : "") +
        (a.own && !a.busy ? entry("closet", "专属人形", "我的衣柜") : "") +
        (a.busy
          ? entry("art.cancel", "取消绘制")
          : a.loading
            ? "读取中…"
            : a.waiting
              ? entry("bay", a.missing ? "请复制原设备的本地画册" : "查看海湾绘制进度", "本地画室")
              : (a.previousCat && !a.cats?.length ? entry("studio.restoreCat", "切换上一个猫造型") : "") +
              entry("studio.fish", a.fish ? "重新生成小鱼" : "生成专属小鱼", "本机 Codex") +
              entry("studio.cat", a.cat ? "重新生成猫和花纹" : "生成专属小猫", "本机 Codex") +
              (a.own ? "" : entry("art.draw", "生成专属人形", "本机 Codex")) +
              (a.own && !current ? entry("studio.daily", "绘制今日 CG", "按衣柜选中造型") : ""))
      )
    }
    case "deck":
    case "games":
      return `<div class="marquee"><canvas data-coast="home"></canvas><div><small>WHALE BAY　/　ARCADE</small><h2>海湾游乐岛</h2></div>${close}</div>
       <div class="shelf">${
         key === "deck"
           ? '<div class="forms">' +
             Object.entries(forms)
               .map(([k, n]) =>
                 button(
                   "form." + k,
                   '<canvas data-form="' + k + '"></canvas>' + (k === "sailor" ? style.design.name : n),
                   "form " + (k === style.form ? "active" : ""),
                 ),
               )
               .join("") +
             "</div>" +
             entry("studio", "专属画册", s.atelier.state.busy ? "绘制中…" : "小猫 · 人形 · 每日 CG") +
             (style.form === "sailor"
               ? '<div class="wardrobe"><span>' +
                 style.design.theme +
                 " · " +
                 nature[style.design.nature] +
                 "</span>" +
                 button("closet", "我的衣柜", "selected") +
                 button("atelier", s.atelier.state.busy ? "绘制中…" : "AI 专属化形", "selected") +
                 button("lap", "跑一圈") +
                 "</div>"
               : "")
           : ""
       }
       <div class="row"><h3>选择游戏</h3><small>07 款 · 无尽挑战</small></div>${grid()}
       <div class="tip">移动到游戏上查看玩法</div></div>`
    case "letter":
      return `<button id="picture" data-id="picture" aria-label="切换对白">${s.atelier.state.latest ? '<img class="daily" alt="最近一张专属插画" src="' + esc(s.atelier.state.latest) + '">' : '<canvas data-coast="letter"></canvas>'}</button>${close}
      <footer><div><b>鲸语　·　归航来信</b><p>${esc([item ? "从" + item.place + "回来啦。你看，给你带了" + item.item + "！" : "刚才在码头，我等了好久，才等到这阵风。", "本来想把晚霞也装进信封，可它总从指缝里溜走。", "所以……下次退潮的时候，陪我一起去看吧？"][s.page])}</p></div>
      ${button("next", s.page === 2 ? "收起" : "继续　›", "yellow")}</footer>`
    case "talk":
      return (
        head("主动搭话") +
        `<p><b>${esc(model.model || "尚未配置模型")}</b></p>
      <p class="small">${esc(s.aiIssue || model.error || (!model.hasKey ? "请先在海湾登录并为伙伴配置模型。" : "使用当前伙伴的模型和 Token 额度。"))}</p>` +
        entry("auto", "AI 主动搭话", automatic ? "已开启" : model.hasKey ? "开启…" : "去海湾") +
        entry("snooze", snoozed ? "恢复主动搭话" : "安静一小时") +
        "<hr>" +
        entry("screen", "看屏幕搭话", screenMode ? "已开启" : "开启…") +
        (screenMode
          ? entry("whole", "整屏感知", screenMode === "whole" ? "已开启" : "仅前台窗口") +
            entry("look", "看一眼桌面")
          : "") +
        entry("sample", "试试场景台词", "不读取屏幕") +
        `<p class="small">${esc(s.screenStatus || "屏幕识别在本机完成。AI 主动搭话和小队看页面会发送固定场景标签。")}</p>`
      )
    case "chat":
      return `${s.school.linked ? '<b class="chat-name">'+esc(s.panelActor.pet.name)+'</b>' : ""}<div class="thread" aria-live="polite"></div><div class="group"><div class="composer group">
      ${s.chatTarget ? "" : round("look", "看看桌面")}<input maxlength="500" aria-label="聊天内容" placeholder="跟我说说…" autocomplete="off" spellcheck="false">
      ${round("send", "发送给当前模型，消耗额度", true)}</div>${close}</div>`
    case "clear":
      return head("聊天设置", "chat") + entry("clearLog", "清空对话") + entry("close", "收起")
    case "bubble": {
      const { title, line, buttons, chat } = s.bubble
      const picker = s.bubble.kind === "forms" ?
        (s.school.linked ? "<small>"+esc(offline?"暂时离线":bayStatus(s.school.selected.pet))+"</small>" : "")+
        memberForms(s.school.selected) : ""
      return `<header><h3>${esc(title)}</h3>${close}</header>${chat ? button("chat", esc(line), "line") : line ? "<p>" + esc(line) + "</p>" : ""}${picker}
        <footer>${buttons.map(([id, n], i) => button(id, esc(n), i === 0 ? "primary" : "")).join("")}</footer>`
    }
  }
}
export function previews(panel, style) {
  for (const el of panel.querySelectorAll("canvas")) {
    if (el.dataset.sample) {
      const key = el.dataset.sample
      el.width = 144
      el.height = 136
      const c = el.getContext("2d")
      if (key === "original") {
        c.translate(72, 72)
        portrait(c, { form: "sailor", design: { role: 0, tint: null, intensity: 1, light: 0 } })
      } else
        sample(key)
          .then((atlas) => c.drawImage(atlas, 0, 0, 288, 272, 0, 0, 144, 136))
          .catch(() => {
            el.parentElement.disabled = true
          })
      continue
    }
    if (el.dataset.coast) {
      const key = el.dataset.coast
      const bg =
        key === "home" ? coast(key, 256, 56) : key === "letter" ? coast(key, 320, 180) : coast(key, 96, 66)
      el.width = bg.width
      el.height = bg.height
      const c = el.getContext("2d")
      c.drawImage(bg, 0, 0)
      if (el.dataset.icon) {
        c.translate(48, 34)
        icon(c, el.dataset.icon)
        const button = el.parentElement,
          tip = panel.querySelector(".tip")
        button.onmouseenter = button.onfocus = () => {
          tip.textContent = games[key][1]
        }
        button.onmouseleave = button.onblur = () => {
          tip.textContent = "移动到游戏上查看玩法"
        }
      }
      continue
    }
    const size = el.parentElement.classList.contains("face") ? 44 : 37
    el.width = el.height = size * 2
    el.style.width = el.style.height = size + "px"
    const c = el.getContext("2d")
    c.translate(size, size)
    c.scale(size / 66, size / 66)
    if (el.dataset.originalFish) portrait(c, { ...style, fishAtlas:null, form:"whale" })
    else portrait(c, { ...style, form: el.dataset.form })
  }
}
