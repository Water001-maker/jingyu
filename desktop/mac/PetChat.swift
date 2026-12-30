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
  var cues: [String] = []
  @Published var looking = false
  var look: () -> Void = {}
  var dismiss: () -> Void = {}
  var resize: (CGFloat) -> Void = { _ in }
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
    cues = []
    looking = false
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
  func request(scene: ScreenTopic?, message: String, cues: [String] = []) -> [String: Any] {
    let history =
      message.isEmpty ? lines.filter { $0.role == "assistant" }.suffix(2) : lines.suffix(6)
    var fields: [String: Any] = [
      "action": "desktopTalk", "revision": revision, "scene": scene?.rawValue ?? "idle",
      "question": message, "history": history.map { ["role": $0.role, "text": $0.text] },
    ]
    if scene != nil && !cues.isEmpty { fields["cues"] = Array(cues.prefix(7)) }
    return fields
  }
}

// A borderless key panel keeps text input and IME support while the fish
// remains a non-activating, draggable desktop companion.
final class BubblePanel: NSPanel {
  override var canBecomeKey: Bool { true }
  override var canBecomeMain: Bool { false }
  override func cancelOperation(_ sender: Any?) { orderOut(nil) }

  static func origin(pet: CGRect, size: CGSize, area: CGRect) -> CGPoint {
    let x = max(area.minX, min(area.maxX - size.width, pet.midX - size.width / 2))
    let above = pet.minY + 109
    if above + size.height <= area.maxY { return CGPoint(x: x, y: above) }
    if pet.minY + 3 - size.height >= area.minY {
      return CGPoint(x: x, y: pet.minY + 3 - size.height)
    }
    let side = pet.midX < area.midX ? pet.midX + 72 : pet.midX - 72 - size.width
    return CGPoint(
      x: max(area.minX, min(side, area.maxX - size.width)),
      y: max(area.minY, area.maxY - size.height))
  }
}

private struct ThreadHeight: PreferenceKey {
  static let defaultValue: CGFloat = 0
  static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) {
    value = max(value, nextValue())
  }
}
struct ChatCard: View {
  @ObservedObject var chat: PetChat
  @ObservedObject var state: Companion
  @FocusState private var focused: Bool
  @Environment(\.accessibilityReduceMotion) private var reduced
  @State private var height: CGFloat = 56
  @State private var overflow = false
  private var transition: AnyTransition {
    reduced ? .opacity : .move(edge: .bottom).combined(with: .opacity)
  }
  private func bubble(_ message: String, mine: Bool = false) -> some View {
    Text(verbatim: message).font(.system(size: 14, weight: .medium)).lineSpacing(2)
      .textSelection(.enabled).fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, 13).padding(.vertical, 8)
      .background(mine ? Color.seafoam : Color.white, in: RoundedRectangle(cornerRadius: 16))
      .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.deepSea.opacity(0.2), lineWidth: 1))
      .shadow(color: Color.black.opacity(0.15), radius: 3, y: 2)
      .frame(maxWidth: 260, alignment: mine ? .trailing : .leading)
      .frame(maxWidth: .infinity, alignment: mine ? .trailing : .leading)
      .transition(transition)
  }
  var body: some View {
    VStack(spacing: 0) {
      ScrollViewReader { reader in
        ScrollView(.vertical, showsIndicators: false) {
          VStack(spacing: 7) {
            if chat.lines.isEmpty && !chat.sending && chat.issue.isEmpty {
              bubble("我在呢，今天想聊点什么？")
            }
            ForEach(chat.lines) { line in bubble(line.text, mine: line.role == "user") }
            if chat.sending { bubble(chat.looking ? "让我看看周围…" : "正在想怎么回你…") }
            if !chat.issue.isEmpty { bubble(chat.issue) }
            Color.clear.frame(height: 1).id("end")
          }
          .padding(.horizontal, 9).padding(.top, 7)
          .background(Color.clear.contentShape(Rectangle()).onTapGesture { chat.dismiss() })
          .background(
            GeometryReader { proxy in
              Color.clear.preference(key: ThreadHeight.self, value: proxy.size.height)
            }
          )
          .animation(reduced ? nil : .easeOut(duration: 0.23), value: chat.lines.last?.id)
        }
        .frame(height: height)
        .mask(
          LinearGradient(
            stops: [
              .init(color: overflow ? .clear : .black, location: 0),
              .init(color: .black, location: 0.055), .init(color: .black, location: 1),
            ], startPoint: .top, endPoint: .bottom)
        )
        .onPreferenceChange(ThreadHeight.self) { h in
          Task { @MainActor in
            guard h > 0 else { return }
            overflow = h > 302
            let next = min(302, ceil(h))
            if height != next {
              height = next
              chat.resize(next + 52)
            }
            reader.scrollTo("end", anchor: .bottom)
          }
        }
        .onChange(of: chat.lines.last?.id) { _ in
          withAnimation(reduced ? nil : .easeOut(duration: 0.22)) {
            reader.scrollTo("end", anchor: .bottom)
          }
        }
        .onAppear { reader.scrollTo("end", anchor: .bottom) }
      }
      HStack(spacing: 6) {
        HStack(spacing: 6) {
          Button(action: chat.look) { Image(systemName: "eye").frame(width: 24, height: 28) }
            .accessibilityLabel("看看桌面").help("看看桌面 · 仅发送场景标签").disabled(chat.sending)
          TextField("跟我说说…", text: $chat.draft).textFieldStyle(.plain).focused($focused)
            .font(.system(size: 14)).onSubmit { chat.submit() }
          Button(action: chat.submit) {
            Image(systemName: "arrow.up.circle.fill").font(.system(size: 25))
          }
          .disabled(
            chat.sending || !chat.hasKey
              || chat.draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
          )
          .accessibilityLabel("发送").help("发送给 " + chat.model + " · 会带上最近 6 条消息并消耗额度")
        }
        .padding(.leading, 9).padding(.trailing, 6).frame(height: 38)
        .background(.white, in: Capsule()).overlay(Capsule().stroke(Color.deepSea.opacity(0.22)))
        Button(action: chat.dismiss) {
          Image(systemName: "xmark").font(.system(size: 11, weight: .bold))
            .frame(width: 26, height: 26).background(.white, in: Circle())
        }
        .keyboardShortcut(.cancelAction).accessibilityLabel("收起对话").help("收起对话 · Esc")
      }
      .shadow(color: .black.opacity(0.19), radius: 4, y: 2)
      .padding(.horizontal, 9).frame(height: 52)
      .contextMenu {
        Button("清空对话", action: chat.reset).disabled(chat.sending)
        Button("收起", action: chat.dismiss)
      }
    }
    .buttonStyle(.plain).foregroundStyle(Color.deepSea)
    .frame(width: 304).frame(maxHeight: .infinity, alignment: .bottom)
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
    chat.look = { [weak self] in self?.lookNow() }
    chat.dismiss = { [weak self] in self?.closeChat() }
    chat.resize = { [weak self] height in self?.anchorChat(height: height) }
    if !chatPanel.isVisible {
      chatPanel.isReleasedWhenClosed = false
      chatPanel.level = .floating
      chatPanel.isOpaque = false
      chatPanel.hasShadow = false
      chatPanel.backgroundColor = .clear
      chatPanel.isMovable = false
      chatPanel.hidesOnDeactivate = false
      chatPanel.collectionBehavior = panel.collectionBehavior
      chatPanel.title = "鲸语 · 悄悄话"
      let view = NSHostingView(rootView: ChatCard(chat: chat, state: state))
      view.sizingOptions = []
      chatPanel.contentView = view
      panel.orderFrontRegardless()
      anchorChat(height: 108)
      if chatPanel.parent == nil { panel.addChildWindow(chatPanel, ordered: .above) }
    }
    #if SMOKE
      chatPanel.orderFrontRegardless()
    #else
      NSApp.activate(ignoringOtherApps: true)
      chatPanel.makeKeyAndOrderFront(nil)
    #endif
  }
  func closeChat() {
    if chat.looking {
      chat.job?.cancel()
      chat.job = nil
      chat.looking = false
      chat.sending = false
    }
    if chatPanel.parent === panel { panel.removeChildWindow(chatPanel) }
    chatPanel.orderOut(nil)
  }
  func anchorChat(height: CGFloat? = nil) {
    guard let screen = panel.screen ?? NSScreen.main else { return }
    let size = CGSize(width: 304, height: height ?? chatPanel.frame.height)
    let origin = BubblePanel.origin(pet: panel.frame, size: size, area: screen.visibleFrame)
    let frame = CGRect(origin: origin, size: size)
    if chatPanel.frame != frame { chatPanel.setFrame(frame, display: true) }
  }
  @objc func petMoved(_ note: Notification) {
    if chatPanel.isVisible { anchorChat() }
  }
  func submitChat() {
    let text = chat.draft.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !text.isEmpty, !chat.sending, let id = state.resident?.id, chat.hasKey else { return }
    guard text.utf16.count <= 500 else {
      chat.issue = "请将这句话缩短到 500 字以内。"
      return
    }
    let scene = chat.automatic && talk.enabled && Date() < chat.sceneUntil ? chat.scene : nil
    let body = chat.request(scene: scene, message: text, cues: chat.cues)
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
