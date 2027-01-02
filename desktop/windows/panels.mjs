import { interests } from "./school-play.mjs"
import { sample, localDay } from "./atelier.mjs"
import { coast } from "./coast.mjs"
import { swims, forms, actsFor, isCat, catActs, nature } from "./behavior.mjs"
import { games } from "./games.mjs"
import { portrait, icon } from "./art.mjs"

const paths = {
  acts: "m13 2-9 12h7l-1 8 10-13h-8z",
  sync: "M3 12a9 9 0 0 1 16-5l2 3M21 5v5h-5M21 13a9 9 0 0 1-16 4l-2-3M3 19v-5h5",
  hide: "m3 3 18 18M9 5c5-2 10 1 13 7l-2 3M5 7l-3 5c3 6 9 9 15 6M9 9a4 4 0 0 0 6 6",
  quit: "M12 3v9M7 6a9 9 0 1 0 10 0",
  monitors: "M3 4h13v10H3zM18 9h3v10H9v-3",
  studio: "M4 4h16v16H4zM4 16l5-5 3 3 3-3 5 5M15 8h.1",
  "school.auto": "M4 8h16v11H4zM12 8V4M10 4h4M9 13h.1M15 13h.1M1 12v3M23 12v3",
  "school.gather": "M8 6h8q4 0 5 10c.5 5-3 5-6 0H9c-3 5-6 5-6 0Q4 6 8 6zM7 11h4M9 9v4M15 11h.1M17 13h.1",
  "school.history": "M3 11a9 9 0 1 1 2 7M3 6v5h5M12 7v5l3 2",
  "school.forum": "M3 4h18v13H10l-5 4v-4H3zM7 9h10M7 13h6",
  vision: "M3 4h18v16H3zM3 17l6-7 4 5 3-3 5 5M16 8h1",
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
        '<canvas data-form="' + k + '"></canvas>' + (k === "sailor" ? "小人" : title),
        "form " + (m.style.form === k ? "active" : ""),
      ),
    )
    .join("") +
  "</div>"
const head = (title, back = "menu") =>
  `<header>${button(back === "gallery.list" || back === "chat" ? back : "back", svg("back"))}<h2>${title}</h2>${close}</header>`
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
    case "menu": {
      const g = s.school
      return '<header>' + (s.trail?.length ? round("back","返回") : "") +
        '<div class="info"><h3>' + name + '</h3><small>' + esc(status) + '</small></div>' +
        round("more","伙伴设置") + close + '</header>' +
        memberForms(s.actor) +
        '<div class="choices">' + button("acts","日常动作") + button("wardrobe","专属衣柜") + button("games","小游戏") + '</div>' +
        entry("school", "同屏伙伴", (g.visibleMembers.length + 1) + " / 3 只") +
        (g.visibleMembers.length&&!g.localVisit ? entry("vision","一起看图",g.photoMode?"自动截图已开":"分享图片 · 截图") : "") +
        (g.members.length ? entry("school.auto", "小队自动闲聊", g.chatStatus) +
          entry("look","聊当前页面",screenMode ? "现在聊" : "开启识别…") : "") +
        (g.visibleMembers.length ? entry("school.gather","一起玩", [g.ui,...g.visibleMembers].some(m=>m!==s.actor && m.style.form===style.form) ? {cat:"靠近舔毛",whale:"贴贴",sailor:"一起转圈"}[style.form] : "叫伙伴过来") : "") +
        (pet && !pet.src ? entry("studio","专属画册","造型 · CG 回顾") : "") +
        entry("bay", pet ? "我的海湾" : "邮箱登录 · 我的海湾") +
        entry("mode", "显示模式", s.mode.label)
    }
    case "vision": {
      const g=s.school,mode=g.photoMode
      const people=[g.ui,...g.visibleMembers].map(m=>esc(m.pet?.name)).join("、")
      const error=s.imageError?'<p class="small warning">'+esc(s.imageError)+'</p>':""
      return head("一起看图")+'<p class="small">'+people+'</p>'+error+
        (s.picture?'<div class="viewfinder"><img draggable="false" alt="分享预览"><div hidden></div></div>'+
          '<p class="small">拖动框选局部，单击恢复整张。确认后图片经鲸语转发给 DeepSeek，每只伙伴独立看图，结合自己的性格、公开交流和海湾经历聊天，计入主伙伴的桌宠额度。</p>'+
          '<div class="choices">'+button("picture.cancel","重选")+button("picture.share","发给她们")+'</div>':
        '<div class="photo-drop"><strong>拖图片到这里，或按 Ctrl + V</strong><small>PNG · JPEG · WebP　最多 8 MB</small></div>'+
        '<div class="choices">'+button("picture.file","选择图片")+button("picture.paste","粘贴图片")+
        (s.canCapture?button("picture.capture","截当前窗口"):"")+'</div>'+
        (s.canCapture?'<hr><strong>自动截图</strong><p class="small">可选整张桌面或一类前台应用。整桌模式包含其他可见窗口，截图前会倒数 5 秒。画面变化时图片经鲸语发给 DeepSeek，使用主伙伴的桌宠额度。'+
          (g.automatic?"":"还需在同屏伙伴中打开小队自动闲聊。")+'</p>'+
          [["desktop","整个桌面"],["browser","浏览器"],["editor","开发工具"],["office","文档与表格"]].map(([k,title])=>entry("picture."+k,title,mode===k?"✓ 已开启 · 点此关":"授权…")).join("")+
          (mode?entry("picture.off","关闭自动截图","立即停止"):""):""))+
          entry("school.history","小队聊天记录","仅本机")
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
      const count = [group.ui,...group.visibleMembers].filter(m=>m.pet.status !== "在家睡觉").length
      return (
        head("同屏伙伴") +
        '<p class="small">点击名字管理造型，最多同时显示 3 只。</p>' +
        (group.linked ? entry("bay","管理桌面与论坛权限","我的鲸群") : "") +
        entry("school.mate.main", esc(group.ui.pet.name), "主伙伴") +
        group.keys.map((key, i) => {
          const m=group.members.find(p=>p.key===key)
          if(!m)return '<small>同步中的伙伴</small>'
          return '<div class="crew-row">'+ entry("school.mate."+i,esc(m.pet.name),m.shown ? m.pet.status : "已隐藏")+
            button("school.visible."+i,m.shown?"隐藏":"显示",m.shown?"":"primary")+(group.linked?"":button("school.remove."+i,"送回"))+"</div>"
        }).join("") +
        (group.keys.length < 2
          ? group.choices.map((choice, i) => entry("school.add." + i, "邀请 " + esc(choice.name))).join("")
          : "") +
        entry("school.forum", "论坛动态", "最近发言") +
        (group.error ? "<small>" + esc(group.error) + "</small>" : "") +
        (group.keys.length
          ? "<hr>" + entry("school.gather", "一起玩", "叫伙伴过来") +
            (quiet || offline || (!group.linked && count < 2)
              ? '<p class="small">' +
                (quiet ? "免打扰中" : offline ? "暂时离线" : "等伙伴醒来再聊天") +
                "</p>"
              : entry("look","聊当前页面",screenMode ? "现在聊" : "开启识别…")) +
            (group.linked
              ? '<p class="small">默认只分享本机识别的标签。全员使用 DeepSeek Flash 时，每只伙伴独立决定是否发言。自动发送图片须在「一起看图」单独授权。</p>'
              : '<p class="small">小队闲聊会用各自模型额度。</p>') +
            (!group.localVisit&&group.visibleMembers.length?entry("vision","一起看图","分享与自动截图"):"") +
            entry("school.auto", "小队自动闲聊", group.chatStatus) +
            (group.visibleMembers.length && !group.localVisit ? entry("school.history", "小队聊天记录", "仅本机") : "") +
            (group.linked ? "" : entry("school.clear", "解散小队"))
          : "")
      )
    }
    case "more":
      return (
        head("伙伴设置") +
        entry("acts", "日常动作", nature[pet?.temperament] || "随性") +
        (pet && !s.school.visibleMembers.length ? '<h3>喜欢聊什么</h3><div class="topics">' + Object.entries(interests).map(([id,label]) =>
          button("school.topic."+id,id==="play"?"聊游戏":label,s.school.topic(s.actor)===id?"active":"")).join("") + "</div>" : "") +
        (pet?.src || s.actor!==s.school.ui ? "" : entry("letter", "归航来信")) +
        entry("talk","主伙伴主动搭话", snoozed ? "安静中" : automatic ? model.model : "本地问候") +
        entry("look","看桌面") +
        entry("pin","固定位置",pin?"已开启":"已关闭") +
        entry("quiet","免打扰",quiet?"已开启":"已关闭") +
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
        head(name+" · 日常动作", "more") + entry("school.play", "玩一会儿", "随机动作") +
        entry("lap", swims(style.form) ? "游一圈" : "跑一圈") +
        Object.entries(actsFor(style.form))
          .map(([k, title], i) => entry(k, ["◌", "★", "☾", "♫", "♡", "◎", "✧", "◡", "✿", "⚡"][i] + "　" + title))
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
    case "wardrobe": {
      const a=s.atelier.state, cat=isCat(style.form), list=cat?a.cats:a.fishes
      const selected=cat?a.catId:a.fishId
      const prefix=cat?"studio.wearCat.":"studio.wearFish."
      return head(name+" · "+forms[style.form]+"衣柜") +
        (a.note?'<p class="small">'+esc(a.note)+'</p>':"") +
        (a.loading?"读取中…":'<div class="look-grid">'+
          (list||[]).map((item,i)=>{
            const on=!style.variants?.[style.form] && selected===item.id
            return button(prefix+esc(item.id),'<img alt="" src="'+esc(item.thumb)+'"><span>'+esc(item.breed || forms[style.form])+" "+(list.length-i)+"</span>"+(on?"<b>✓</b>":""),"look-card"+(on?" wearing":""))
          }).join("") +
          (cat?["当前专属","经典猫 1","经典猫 2","经典猫 3"]:["当前专属","海湾原貌"]).map((title,i)=>{
            if(!i && list?.some(it=>it.id===selected))return ""
            const on=(style.variants?.[style.form]||0)===i
            return button("variant."+i,'<canvas data-form="'+style.form+'" data-variant="'+i+'"></canvas><span>'+title+'</span>'+(on?"<b>✓</b>":""),"look-card"+(on?" wearing":""))
          }).join("")+"</div>")+
        entry("studio","专属画册","导入本地套装")
    }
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
          ? "正在整理衣柜…"
          : a.loading
            ? "正在整理衣柜…"
            : '<div class="look-grid">' +
              (s.actor.card?.human && !a.own ? card("own","专属人形",'<canvas data-form="sailor" data-own="1"></canvas>',a.mode==="own"):"") +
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
                    a.mode === key || (key === "original" && a.mode === "own" && !a.own && !s.actor.card?.human),
                  ),
                )
                .join("") +
              '</div><div class="wardrobe">' +
              button("art.import", "导入 PNG") +
              "<span>点击造型直接穿上</span></div>")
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
          "<p>还没有保存过 CG。已有插画会按日期收在这里。</p>" +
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
    case "looks": {
      const a = s.atelier.state
      const top = head(name + " · 三形态造型", "studio") +
        '<div class="studio-preview"><canvas data-form="whale"></canvas><canvas data-form="cat"></canvas><canvas data-form="sailor"></canvas></div>'
      if (!a.id) return top + entry("bay","请先在海湾选择伙伴")
      const note = a.note ? '<p class="look-note">' + esc(a.note) + "</p>" : ""
      if (a.busy || a.loading) return top + note + ("读取中…")
      return top + note +
        (s.actor===s.school.ui && a.fish && a.cat && a.own ? button("tour", "三态跑一圈 · 小鱼 → 小猫 → 人形", "wide primary") : "") +

        entry("studio.importSet", "导入本地套装", ".jingyu")
    }
    case "studio": {
      const a = s.atelier.state
      const title = head(name + " · 专属画册", "deck")
      if (!pet) return title + entry("bay", "在海湾登录并选择伙伴")

      return (
        title +
        entry("looks", "三形态造型", "预览 · 试跑 · 导入") +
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
        (a.previousCat && !a.cats?.length ? entry("studio.restoreCat", "切换上一个猫造型") : "")
      )
    }
    case "chance": {
      const cat=style.form==="cat",fish=style.form==="whale"
      const title=cat?"无意":fish?"潮汐探宝":"星光来信"
      const box=cat?"纸箱":fish?"贝壳":"信封"
      return head(title) + '<p class="small">' + name + (s.prize ? " 找到了"+esc(s.prize)+"！" : " 会选哪边的"+box+"？")+"</p>"+
        (s.prize ? button("chance","再玩一次","wide primary") :
          '<div class="lucky">'+button("find.0","左边的"+box)+button("find.1","右边的"+box)+"</div>")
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
             entry("acts", "日常动作", "玩一会儿") +
             entry("studio", "专属画册", "切换造型 · CG 回顾") +
             (style.form === "sailor"
               ? '<div class="wardrobe"><span>' +
                 style.design.theme +
                 " · " +
                 nature[style.design.nature] +
                 "</span>" +
                 button("closet", "我的衣柜", "selected") +

                 button("lap", "跑一圈") +
                 "</div>"
               : "")
           : ""
       }
       <div class="row"><button data-id="back">‹ 返回</button><h3>选择游戏</h3><small>07 款 · 无尽挑战</small></div>${grid()}
       <div class="tip">移动到游戏上查看玩法</div>
       ${key==="games"?entry("chance", {cat:"无意 · 翻纸箱",whale:"潮汐探宝 · 开贝壳",sailor:"星光来信 · 拆信封"}[style.form],"专属小惊喜"):""}</div>`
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
    case "history": {
      const group=s.school, lines=group.transcript
      const labels={"cat.ready":"集合","cat.yarn":"玩毛线球","cat.nuzzle":"贴贴舔毛","cat.hiss":"炸毛","cat.split":"跑开",
        "whale.ready":"集合","whale.play":"传珍珠","whale.touch":"贴贴","whale.split":"游开",
        "sailor.ready":"集合","sailor.play":"转圈","sailor.split":"散步",done:"散开后"}
      return '<header>'+button(group.fromChat?"school.backToChat":"back",svg("back"))+'<h2>小队聊天记录</h2>'+close+'</header>'+
        '<small>仅在本机保留这组伙伴最近 60 句</small>'+
        (lines.length ? '<div class="school-log">'+lines.map((row,i)=>{
          const d=new Date(row.at), timed=Number.isFinite(d.getTime())
          const stamp=timed?d.toTimeString().slice(0,8):""
          const day=timed?(d.getMonth()+1)+"月"+d.getDate()+"日 · "+stamp.slice(0,5):"此前的对话"
          const topic=row.origin?.label ? " · "+esc(row.origin.label) : ""
          return ((row.first||!i)?'<div class="break">'+day+topic+'</div>':"")+
            '<article><b>'+esc(row.name)+'</b><small>'+stamp+' '+esc(Object.hasOwn(labels,row.moment)?labels[row.moment]:"")+'</small><div>'+esc(row.text)+'</div></article>'
        }).join("")+'</div>':'<p>这组伙伴还没聊过天。</p>')
    }
    case "chat":
      return `<div class="chat-tabs">${s.school.linked ? '<b class="chat-name">'+esc(s.panelActor.pet.name)+'</b>' : ""}${s.school.visibleMembers.length && !s.school.localVisit ? button("school.history","小队聊天记录") : ""}</div><div class="thread" aria-live="polite"></div><div class="group"><div class="composer group">
      ${s.chatTarget ? "" : round("look", "看看桌面")}<input maxlength="500" aria-label="聊天内容" placeholder="跟我说说…" autocomplete="off" spellcheck="false">
      ${round("send", "发送给当前模型，消耗额度", true)}</div>${close}</div>`
    case "clear":
      return head("聊天设置", "chat") + entry("clearLog", "清空对话") + entry("close", "收起")
    case "bubble": {
      const { title, line, buttons, chat } = s.bubble
      const stateLine = s.bubble.kind === "forms" ?
        (!s.school.selected.pet.src ? "<small>"+esc(offline?"暂时离线":bayStatus(s.school.selected.pet))+"</small>" : "") : ""
      return `<header><h3>${esc(title)}</h3>${close}</header>${chat ? button("chat", esc(line), "line") : line ? "<p>" + esc(line) + "</p>" : ""}${stateLine}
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
    const size = el.parentElement.classList.contains("look-card") ? 76 : el.parentElement.classList.contains("face") ? 44 : 37
    el.width = el.height = size * 2
    el.style.width = el.style.height = size + "px"
    const c = el.getContext("2d")
    c.translate(size, size)
    c.scale(size / 66, size / 66)
    if (el.dataset.originalFish) portrait(c, { ...style, fishAtlas:null, form:"whale" })
    else portrait(c, { ...style, form: el.dataset.form,
      ...(el.dataset.own ? {design:{...style.design,atlas:style.ownHuman}}:{}),
      ...(el.dataset.variant!=null ? {variants:{[el.dataset.form]:Number(el.dataset.variant)}}:{}) })
  }
}
