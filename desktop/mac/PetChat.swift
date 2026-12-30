import AppKit
import OSLog
import SwiftUI
import WebKit

struct ChatLine: Identifiable {
  let id = UUID()
  let role, text: String
}

@MainActor
final class PetChat: ObservableObject {
  let log = Logger(subsystem: "fun.deepocean.jingyu.pet", category: "conversation")
  @Published var lines: [ChatLine] = []
  @Published var draft = ""
  @Published var issue = ""
  @Published var model = ""
  @Published var sending = false
  @Published var hasKey = false
  var revision = ""
  var scene: ScreenTopic?
  var sceneUntil = Date.distantPast
  var nextAI = Date.distantPast
  var job: Task<Void, Never>?
  var submit: () -> Void = {}
  var reset: () -> Void = {}
  var automatic: Bool {
    hasKey && !revision.isEmpty
      && UserDefaults.standard.string(forKey: "desktopAIRevision") == revision
  }
  func clear() {
    job?.cancel()
    job = nil
    sending = false
    lines.removeAll()
    draft = ""
    scene = nil
    issue = ""
    nextAI = .distantPast
  }
  func disconnect() {
    clear()
    model = ""
    hasKey = false
    revision = ""
  }
  func append(_ text: String, user: Bool = false) {
    lines.append(ChatLine(role: user ? "user" : "assistant", text: text))
    if lines.count > 24 { lines.removeFirst(lines.count - 24) }
  }
  func request(scene: ScreenTopic?, message: String) -> [String: Any] {
    let history =
      message.isEmpty ? lines.filter { $0.role == "assistant" }.suffix(2) : lines.suffix(6)
    return [
      "action": "desktopTalk", "revision": revision, "scene": scene?.rawValue ?? "idle",
      "question": message, "history": history.map { ["role": $0.role, "text": $0.text] },
    ]
  }
}

struct ChatCard: View {
  @ObservedObject var chat: PetChat
  @ObservedObject var state: Companion
  @FocusState private var focused: Bool
  var body: some View {
    VStack(spacing: 0) {
      HStack(spacing: 10) {
        Image(systemName: "water.waves").font(.title2).frame(width: 38, height: 38)
          .background(Color.seafoam, in: Circle())
        VStack(alignment: .leading, spacing: 3) {
          Text(state.resident?.name ?? state.form.name).font(.headline)
          Text(chat.model.isEmpty ? "等待海湾连接" : chat.model).font(.caption).lineLimit(1).opacity(0.75)
        }
        Spacer()
        Button(action: chat.reset) { Label("清空", systemImage: "trash") }.buttonStyle(.plain)
          .disabled(chat.sending)
      }.padding(16)
      Divider()
      ScrollViewReader { reader in
        ScrollView {
          VStack(spacing: 12) {
            if chat.lines.isEmpty {
              Text("我在呢，今天想聊点什么？").padding(12).background(
                .white, in: RoundedRectangle(cornerRadius: 14)
              )
              .frame(maxWidth: .infinity, alignment: .leading)
            }
            ForEach(chat.lines) { line in
              let mine = line.role == "user"
              Text(verbatim: line.text).textSelection(.enabled).lineSpacing(3)
                .padding(11).background(
                  mine ? Color.seafoam : .white, in: RoundedRectangle(cornerRadius: 14)
                )
                .frame(maxWidth: 290, alignment: mine ? .trailing : .leading)
                .frame(maxWidth: .infinity, alignment: mine ? .trailing : .leading)
            }
            if chat.sending { Text("正在想怎么回你…").font(.caption).opacity(0.7) }
            Color.clear.frame(height: 1).id("end")
          }.padding(14)
        }
        .onChange(of: chat.lines.last?.id) { _ in reader.scrollTo("end", anchor: .bottom) }
        .onAppear { reader.scrollTo("end", anchor: .bottom) }
      }
      if !chat.issue.isEmpty {
        Text(chat.issue).font(.caption).foregroundStyle(.brown).padding(.horizontal, 14)
      }
      HStack(spacing: 8) {
        TextField("跟我说说…", text: $chat.draft).textFieldStyle(.plain).focused($focused)
          .onSubmit { chat.submit() }.padding(11).background(.white, in: Capsule())
        Button(action: chat.submit) {
          Image(systemName: "arrow.up.circle.fill").font(.system(size: 30))
        }
        .buttonStyle(.plain).disabled(
          chat.sending || !chat.hasKey
            || chat.draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        )
        .accessibilityLabel("发送")
      }.padding(.horizontal, 14).padding(.top, 10)
      Text("最近 6 条会随回复发给所配模型 · 消耗鲸语额度").font(.caption2).opacity(0.7).padding(.vertical, 9)
    }.foregroundStyle(Color.deepSea).background(
      LinearGradient(
        colors: [.shellWhite, Color.seafoam.opacity(0.35)], startPoint: .top, endPoint: .bottom)
    )
    .environment(\.colorScheme, .light).onAppear { focused = true }
  }
}

struct ChatResponse: Sendable {
  let error, text, revision, model: String?
  let hasKey: Bool
  init(_ data: [String: Any]) {
    error = data["error"] as? String
    text = data["text"] as? String
    model = data["model"] as? String
    revision = data["revision"] as? String
    hasKey = data["hasKey"] as? Bool == true
  }
}

extension App {
  // Keep authentication inside the existing same-origin WebKit session.
  func chatAPI(_ fields: [String: Any], id: String) async -> ChatResponse {
    var body = fields
    body["whale"] = id
    return await withCheckedContinuation { continuation in
      channel.callAsyncJavaScript(
        """
        const r = await fetch("/api/sea", {method:"POST",redirect:"error",
          headers:{"content-type":"application/json","x-jingyu":"1"},
          body:JSON.stringify(body), signal:AbortSignal.timeout(42000)})
        if(r.status===401) return {error:"请重新登录海湾。"}
        return await r.json()
        """, arguments: ["body": body], in: nil, in: .page
      ) { result in
        if case .success(let value) = result, let data = value as? [String: Any] {
          continuation.resume(returning: ChatResponse(data))
        } else {
          continuation.resume(returning: ChatResponse(["error": "连接超时或网络不可用，请稍后再试。"]))
        }
      }
    }
  }

  func refreshChat() {
    guard let id = state.resident?.id else {
      chat.issue = "请先在海湾登录并选择伙伴。"
      chat.log.notice("No active companion")
      return
    }
    let snapshot = epoch
    Task { @MainActor in
      let data = await chatAPI(["action": "desktopStatus"], id: id)
      guard state.resident?.id == id, epoch == snapshot else { return }
      guard let revision = data.revision, let model = data.model else {
        chat.issue = data.error ?? "无法确认模型配置。"
        chat.hasKey = false
        chat.log.error("Model status unavailable")
        return
      }
      if revision != chat.revision {
        if !chat.revision.isEmpty { resetChat() }
        chat.revision = revision
        UserDefaults.standard.set(revision, forKey: "lastSeenModelRevision")
      }
      chat.model = model
      let wasReady = chat.hasKey
      chat.hasKey = data.hasKey
      if !chat.hasKey { chat.issue = "请在海湾配置这只伙伴的 API Key。" } else if !wasReady { chat.issue = "" }
      if !wasReady {
        chat.log.notice("Model configured: \(self.chat.hasKey), auto: \(self.chat.automatic)")
      }
    }
  }

  func resetChat() {
    talk.cancelJob()
    state.endComment()
    chat.clear()
  }
  @objc func toggleAutomatic() {
    let prefs = UserDefaults.standard
    if chat.automatic {
      prefs.removeObject(forKey: "desktopAIRevision")
      resetChat()
    } else if chat.hasKey {
      let alert = NSAlert()
      alert.messageText = "让伙伴用 \(chat.model) 主动聊天？"
      alert.informativeText =
        "使用这只伙伴的模型和额度，发送名片、鱼设、时段和最近两句伙伴台词。开启看屏幕搭话后还会发送场景类别，如编程。截图、窗口标题、识别原文不上传。没有每日次数上限。"
      alert.addButton(withTitle: "开启 AI 搭话")
      alert.addButton(withTitle: "取消")
      guard alert.runModal() == .alertFirstButtonReturn else { return }
      prefs.set(chat.revision, forKey: "desktopAIRevision")
      chat.nextAI = .distantPast
      talk.conversation.next = Date().addingTimeInterval(4)
    } else {
      openBay()
    }
  }
  @objc func openChat() {
    guard !state.playing else { return }
    stopSwim(restore: true)
    hideDeck()
    talk.cancelJob()
    if state.remark != nil && !state.sample && chat.lines.last?.text != state.line {
      chat.append(state.line)
    }
    state.endComment()
    state.finishInvitation()
    state.expanded = false
    if !chat.hasKey { refreshChat() }
    chat.submit = { [weak self] in self?.submitChat() }
    chat.reset = { [weak self] in self?.resetChat() }
    if !chatPanel.isVisible {
      chatPanel.isReleasedWhenClosed = false
      chatPanel.level = .floating
      chatPanel.hidesOnDeactivate = false
      chatPanel.title = "鲸语 · 悄悄话"
      chatPanel.contentView = NSHostingView(rootView: ChatCard(chat: chat, state: state))
      chatPanel.setContentSize(NSSize(width: 360, height: 424))
      let area = (panel.screen ?? NSScreen.main!).visibleFrame
      let size = chatPanel.frame.size
      chatPanel.setFrameOrigin(
        NSPoint(
          x: max(area.minX, min(area.maxX - size.width, panel.frame.midX - size.width / 2)),
          y: max(area.minY, min(area.maxY - size.height, panel.frame.minY + 110))))
    }
    NSApp.activate(ignoringOtherApps: true)
    chatPanel.makeKeyAndOrderFront(nil)
  }
  func submitChat() {
    let text = chat.draft.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !text.isEmpty, !chat.sending, let id = state.resident?.id, chat.hasKey else { return }
    guard text.utf16.count <= 500 else {
      chat.issue = "请将这句话缩短到 500 字以内。"
      return
    }
    let scene = chat.automatic && talk.enabled && Date() < chat.sceneUntil ? chat.scene : nil
    let body = chat.request(scene: scene, message: text)
    chat.issue = ""
    chat.draft = ""
    chat.sending = true
    chat.append(text, user: true)
    chat.job = Task { @MainActor in
      let data = await chatAPI(body, id: id)
      guard !Task.isCancelled, id == state.resident?.id else { return }
      chat.sending = false
      chat.job = nil
      if let answer = data.text {
        chat.append(answer)
        state.celebrate()
        if !chatPanel.isVisible && canComment { showAnswer(answer) }
      } else {
        if chat.lines.last?.role == "user" { chat.lines.removeLast() }
        if chat.draft.isEmpty { chat.draft = text }
        chat.issue = data.error ?? "没收到回复。"
      }
      talk.conversation.next = Date().addingTimeInterval(180)
    }
  }
  func showAnswer(_ text: String) {
    let needsAccess = talk.enabled && !CGPreflightScreenCaptureAccess() && !talk.offeredSetup
    if needsAccess { talk.offeredSetup = true }
    state.comment(Remark(text, "回复", ""), showScreenOption: needsAccess, ai: true)
  }
}
