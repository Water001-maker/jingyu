import AppKit
import CoreML
import OSLog
// macOS 15 SDK lacks concurrency annotations for SCShareableContent.
@preconcurrency import ScreenCaptureKit
import Vision

// The capture worker returns only a topic. No recognized string reaches a bubble,
// a log, a network request or a persisted preference.
enum ScreenTopic: String, CaseIterable, Sendable {
  case debug, code, design, sheet, reading, video, writing, route, music, task, food, game, desktop,
    companion, nature, animal
  static func privateText(_ text: String) -> Bool {
    let low = text.lowercased().filter { !$0.isWhitespace }
    return [
      "密码", "登录", "登入", "验证码", "密钥", "口令", "支付", "付款", "转账", "银行卡", "账单", "身份证", "病历", "诊断", "处方",
      "无痕", "隐私浏览", "私密浏览", "私聊", "收件箱", "会议中", "共享屏幕", "password", "passcode", "sign in", "login",
      "verificationcode", "one-timecode", "privatekey", "api_key", "apikey", "secret", "bearer",
      "banking", "checkout", "payment", "incognito", "privatebrowsing", "inprivate", "inbox",
      "screen sharing",
    ].contains { low.contains($0.replacingOccurrences(of: " ", with: "")) }
  }
  static func allowed(_ identifier: String) -> Bool {
    let id = identifier.lowercased()
    return !id.isEmpty
      && ![
        "jingyu", "password", "keychain", "wallet", "authenticator", "securityagent", "loginwindow",
        "bank", "bitwarden", "keepass", "dashlane", "mail", "wechat", "weixin", "qq", "whatsapp",
        "telegram", "messages", "ichat", "slack", "zoom", "facetime", "teams", "dingtalk", "lark",
        "discord", "signal", "anydesk", "remote", "systempreferences", "systemsettings",
      ].contains { id.contains($0) }
  }
  static func classify(_ text: String) -> Self? {
    guard !privateText(text) else { return nil }
    let s = text.lowercased()
    let matches: [(Self, [String])] = [
      (
        .debug,
        [
          "traceback", "syntaxerror", "typeerror", "exception:", "build failed", "test failed",
          "编译失败", "构建失败", "报错信息",
        ]
      ),
      (
        .code,
        [
          "func ", "import ", "let ", "const ", "function ", "return ", "class ", "=>", "代码审查",
          "提交更改",
        ]
      ),
      (
        .design,
        [
          "auto layout", "layers", "opacity", "typography", "blend mode", "画板", "图层", "不透明度", "填充",
          "描边", "蒙版",
        ]
      ),
      (
        .sheet,
        ["sum(", "vlookup(", "worksheet", "pivot table", "条件格式", "数据透视", "工作表", "单元格", "合并居中"]
      ),
      (.food, ["食谱", "菜谱", "食材", "烤箱", "美食", "食用油", "recipes", "ingredients"]),
      (.game, ["游戏关卡", "开始游戏", "继续游戏", "游戏设置", "game over", "level up"]),
      (.route, ["directions", "transit", "路线", "出发地", "目的地", "驾车", "步行", "换乘"]),
      (.music, ["播放列表", "正在播放", "歌词", "专辑", "playlist", "lyrics", "now playing"]),
      (.video, ["subtitles", "播放速度", "倍速", "弹幕", "清晰度", "播放进度", "字幕"]),
      (.task, ["to do", "in progress", "backlog", "待办", "进行中", "已完成", "截止日期"]),
      (.writing, ["word count", "paragraph", "正文", "段落", "字数", "首行缩进", "插入目录", "修订"]),
      (
        .reading,
        ["chapter ", "abstract", "references", "阅读时长", "上一章", "下一章", "摘要", "参考文献", "阅读进度"]
      ),
    ]
    for (topic, words) in matches {
      let count = words.filter { s.contains($0) }.count
      if count >= (topic == .code ? 2 : 1) { return topic }
    }
    return nil
  }
  #if !DESKTOP_HELPER
  var remark: Remark { Remark(lines.randomElement()!, "接话", reply) }
  var lines: [String] {
    switch self {
    case .desktop: ["今天的桌面上，你最想让我留意哪里？"]
    case .companion: ["旁边好像也有个小家伙！"]
    case .nature: ["这片风景里，也有能让我游泳的地方吗？"]
    case .animal: ["画面里好像有只小动物，我也想凑近看看。"]
    case .food: ["有好吃的吗？给我留一小口吧！", "你喜欢甜口还是咸口？"]
    case .game: ["这关我来当啦啦队！", "要试试新的玩法吗？"]
    case .debug: ["这个报错看着有点凶。要不要跟我讲讲？", "红字冒头啦。我们先找第一条线索？"]
    case .code: ["又写了好多行呀。今天在造什么？", "我能当你的橡皮鸭吗？讲给我听听。"]
    case .design: ["在调颜色吗？我投薄荷绿一票！", "这么多图层，能给我留一层吗？"]
    case .sheet: ["格子排得好整齐，我都想跳房子了。", "数到哪一格啦？我帮你看着行。"]
    case .reading: ["读到哪一章了？给我讲一点点吧。", "这页看起来很有意思，要歇一歇吗？"]
    case .video: ["看到精彩的地方了吗？我也来挤挤。", "我坐在角落陪你看，保证不剧透。"]
    case .writing: ["要不要把刚写的那段念给我听？", "字又多了一行。我偷偷鼓了下掌。"]
    case .route: ["在看路线吗？这趟也带上我吧！", "下一站去哪儿？我来当领航员。"]
    case .music: ["这首适合小碎步吗？我准备好啦。", "看见歌单啦，下一首也一起听？"]
    case .task: ["划掉一项待办的时候，叫我来庆祝！", "这么多小任务，先挑最顺手的？"]
    }
  }
  var reply: String {
    switch self {
    case .desktop, .companion, .nature, .animal: "我凑过来陪你看。"
    case .food: "我只要尝一点点，真的！"
    case .game: "好，我蹲在旁边给你加油。"
    case .debug: "从刚刚改过的地方开始找吧，我在旁边陪你。"
    case .code: "嗯嗯，先讲第一步。我会认真点头的。"
    case .design: "那我负责在旁边当一颗小色块。"
    case .sheet: "左一格，右一格。好，我没跟丢！"
    case .reading: "好呀，把这里当作今天的小书签。"
    case .video: "给你让点位置，我乖乖坐好。"
    case .writing: "我先不插话。等你写完再给你鼓掌。"
    case .route: "小包收好啦，随时可以出发。"
    case .music: "一、二、三，跟着节拍动一动！"
    case .task: "完成一件也值得庆祝，送你一颗星！"
    }
  }
  #endif
  enum RecognitionError: Error { case unavailable }

  // The screen grab can be backed by a wide-gamut IOSurface. Give Vision
  // an opaque, ordinary sRGB bitmap for a CPU retry, without writing a file.
  static func bitmap(_ image: CGImage) throws -> CGImage {
    guard let space = CGColorSpace(name: CGColorSpace.sRGB),
      let context = CGContext(
        data: nil, width: image.width, height: image.height, bitsPerComponent: 8,
        bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else { throw RecognitionError.unavailable }
    let rect = CGRect(x: 0, y: 0, width: image.width, height: image.height)
    context.setFillColor(CGColor(gray: 1, alpha: 1))
    context.fill(rect)
    context.draw(image, in: rect)
    guard let copy = context.makeImage() else { throw RecognitionError.unavailable }
    return copy
  }
  static func readText(_ image: CGImage, cpu: Bool, fast: Bool = false) throws -> String {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = fast ? .fast : .accurate
    request.usesLanguageCorrection = false
    request.recognitionLanguages = fast ? ["en-US"] : ["zh-Hans", "en-US"]
    if cpu {
      if #available(macOS 14, *) {
        for (stage, devices) in try request.supportedComputeStageDevices {
          for device in devices {
            if case .cpu = device {
              request.setComputeDevice(device, for: stage)
              break
            }
          }
        }
      } else {
        request.usesCPUOnly = true
      }
    }
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    return request.results?.compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
      ?? ""
  }
  static func recognize(_ image: CGImage, cpuOnly: Bool = false) throws -> Self? {
    try autoreleasepool {
      let log = Logger(subsystem: "fun.deepocean.jingyu.pet", category: "conversation")
      let first = cpuOnly ? nil : try? readText(image, cpu: false)
      if let first, privateText(first) { return nil }
      if let first, let match = classify(first) { return match }
      if first?.isEmpty != false {
        log.notice("Retrying local recognition on CPU")
        do {
          let retry = try readText(bitmap(image), cpu: true)
          if privateText(retry) { return nil }
          if let match = classify(retry) { return match }
        } catch {
          // Accurate OCR may fail to initialize on both the default device
          // and the CPU. Only use a recognized, filtered topic on this path.
          log.notice("Using fast local recognition")
          guard let fallback = try? readText(image, cpu: true, fast: true),
            !fallback.isEmpty
          else { throw RecognitionError.unavailable }
          return classify(fallback)
        }
      }
      let visual = VNClassifyImageRequest()
      try? VNImageRequestHandler(cgImage: image, options: [:]).perform([visual])
      let foods: Set<String> = [
        "food", "dessert", "pizza", "cake", "sandwich", "sushi", "noodle", "bread",
      ]
      if visual.results?.contains(where: {
        $0.confidence >= 0.75 && foods.contains($0.identifier.lowercased())
      }) == true {
        return .food
      }
      return nil
    }
  }
}

@MainActor
final class ScreenTalk {
  #if !DESKTOP_HELPER
  private(set) var enabled = UserDefaults.standard.bool(forKey: "screenTalk")
  var conversation = Conversation()
  var whole = UserDefaults.standard.bool(forKey: "wholeDesktop")
  var lastScene: DesktopScene?
  var glance: CGPoint?
  var glanceUntil = Date.distantPast
  var offeredSetup = false
  var permission: Bool?
  var next = Date().addingTimeInterval(11)
  var snoozedUntil = UserDefaults.standard.object(forKey: "talkSnooze") as? Date ?? .distantPast
  var last: ScreenTopic?
  var repeatAfter = Date.distantPast
  var job: Task<Void, Never>?
  var screenStatus = "等待识别"
  func cancelJob() {
    job?.cancel()
    job = nil
  }
  func setEnabled(_ flag: Bool) {
    permission = nil
    screenStatus = "等待识别"
    job?.cancel()
    job = nil
    enabled = flag
    UserDefaults.standard.set(flag, forKey: "screenTalk")
    last = nil
    next = Date().addingTimeInterval(6)
  }
  func resume() {
    snoozedUntil = .distantPast
    UserDefaults.standard.removeObject(forKey: "talkSnooze")
  }
  func snooze() {
    job?.cancel()
    job = nil
    snoozedUntil = Date().addingTimeInterval(3600)
    UserDefaults.standard.set(snoozedUntil, forKey: "talkSnooze")
  }
  #endif
  // Use the front app's top normal window. Do not fall back to another
  // window behind an ineligible dialog or to a whole-display capture.
  static func frontID(_ pid: pid_t) -> CGWindowID? {
    let list =
      CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
      as? [[String: Any]]
    let first = list?.first {
      $0[kCGWindowOwnerPID as String] as? pid_t == pid && $0[kCGWindowLayer as String] as? Int == 0
    }
    return first?[kCGWindowNumber as String] as? CGWindowID
  }
  @available(macOS 14.0, *)
  static func inspect(_ pid: pid_t, permitted: () -> Bool) async throws -> (
    CGWindowID, ScreenTopic
  )? {
    guard permitted(), let id = frontID(pid) else { return nil }
    let scene = try await SCShareableContent.excludingDesktopWindows(
      true, onScreenWindowsOnly: true)
    guard
      let win = scene.windows.first(where: {
        $0.windowID == id && $0.owningApplication?.processID == pid
      }),
      win.frame.width >= 450, win.frame.height >= 300,
      !ScreenTopic.privateText(win.title ?? ""), !Task.isCancelled, permitted(),
      NSWorkspace.shared.frontmostApplication?.processIdentifier == pid, frontID(pid) == id
    else { return nil }
    let config = SCStreamConfiguration()
    let scale = min(1.5, 1600 / win.frame.width, 1200 / win.frame.height)
    config.width = Int(win.frame.width * scale)
    config.height = Int(win.frame.height * scale)
    config.showsCursor = false
    config.ignoreShadowsSingleWindow = true
    let image = try await SCScreenshotManager.captureImage(
      contentFilter: SCContentFilter(desktopIndependentWindow: win), configuration: config)
    guard !Task.isCancelled, permitted() else { return nil }
    let topic = try await Task.detached(priority: .utility) { try ScreenTopic.recognize(image) }
      .value
    return topic.map { (id, $0) }
  }
}

#if !DESKTOP_HELPER
extension App {
  func addTalkMenu(_ menu: NSMenu) {
    let paused = talk.snoozedUntil > Date() || state.quiet
    let root = menu.addItem(
      withTitle: paused ? "主动搭话 · 已暂停" : "主动搭话", action: nil, keyEquivalent: "")
    root.image = NSImage(systemSymbolName: "text.bubble", accessibilityDescription: nil)
    let list = NSMenu()
    root.submenu = list
    populateTalk(list)
  }
  func populateTalk(_ list: NSMenu) {
    func item(_ name: String, _ selector: Selector?) {
      let option = list.addItem(withTitle: name, action: selector, keyEquivalent: "")
      option.target = self
    }
    item(chat.hasKey ? "模型 · " + chat.model : "模型 · 未连接", nil)
    if !chat.issue.isEmpty { item(chat.issue, nil) }
    item(
      chat.automatic ? "关闭 AI 主动搭话" : chat.hasKey ? "开启 AI 主动搭话…" : "去海湾配置模型…",
      #selector(toggleAutomatic))
    item(talk.snoozedUntil > Date() ? "恢复搭话" : "安静一小时", #selector(snoozeTalk))
    list.addItem(.separator())
    guard #available(macOS 14, *) else {
      item("看屏幕搭话需要 macOS 14 或更高版本", nil)
      return
    }
    if talk.enabled {
      item(talk.whole ? "感知整个桌面 ✓ · 切回前台窗口" : "开启整屏感知…", #selector(toggleWhole))
    }
    item("本机识别 · AI 只接收场景标签", nil)
    item(talk.enabled ? "关闭看屏幕搭话" : "开启看屏幕搭话…", #selector(toggleTalk))
    if talk.enabled && !CGPreflightScreenCaptureAccess() {
      item("录屏未获授权 · 打开系统设置…", #selector(repairCapture))
    } else if talk.enabled {
      item("录屏已授权 · " + talk.screenStatus, nil)
    }
    item("示例对话（不看屏幕）", #selector(sampleTalk))
  }
  @objc func repairCapture() {
    let alert = NSAlert()
    alert.messageText = "当前版本没有录屏权限"
    alert.informativeText = "如果系统开关已经打开，请移除旧的鲸语桌宠，重新添加访达里选中的当前版本，开启后退出并重新打开桌宠。未授权也可以用 AI 日常聊天。"
    alert.addButton(withTitle: "打开设置并定位应用")
    alert.addButton(withTitle: "稍后")
    guard alert.runModal() == .alertFirstButtonReturn else { return }
    NSWorkspace.shared.activateFileViewerSelecting([Bundle.main.bundleURL])
    NSWorkspace.shared.open(
      URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture")!)
  }
  @objc func toggleTalk() {
    if talk.enabled {
      forgetDesktop()
      talk.setEnabled(false)
      state.endComment()
    } else {
      askTalk()
    }
  }
  @objc func askTalk() {
    if talk.enabled && !CGPreflightScreenCaptureAccess() {
      repairCapture()
      return
    }
    state.endComment()
    let oldMenu = menuOpen
    menuOpen = true
    defer { menuOpen = oldMenu }
    let alert = NSAlert()
    alert.messageText = "让桌宠偶尔看看当前窗口？"
    alert.informativeText =
      "需要 macOS 的屏幕录制权限。桌宠会间隔识别" + (talk.whole ? "伙伴所在的整个屏幕" : "前台应用的单个窗口")
      + "。截图和识别原文不保存、不上传。启用 AI 主动搭话后只分享场景标签。会尝试避开敏感内容，但无法保证全部识别。随时可以从菜单关闭。"
    alert.addButton(withTitle: "允许并开启")
    alert.addButton(withTitle: "取消")
    guard alert.runModal() == .alertFirstButtonReturn else { return }
    // Remember explicit consent across the restart requested by macOS.
    talk.setEnabled(true)
    if !CGPreflightScreenCaptureAccess() && !CGRequestScreenCaptureAccess() {
      let info = NSAlert()
      info.messageText = "正在等待屏幕录制权限"
      info.informativeText = "在「系统设置 → 隐私与安全性 → 屏幕与系统录音」允许鲸语桌宠。按系统提示重新打开应用即可自动识别。未授权时仍会日常搭话。"
      info.runModal()
    }
  }
  @objc func sampleTalk() {
    guard !state.playing else { return }
    hideDeck()
    stopSwim(restore: true)
    panel.orderFrontRegardless()
    state.finishInvitation()
    state.comment(ScreenTopic.design.remark, sample: true)
  }
  @objc func snoozeTalk() {
    if talk.snoozedUntil > Date() { talk.resume() } else { talk.snooze() }
    state.endComment()
  }
  var canComment: Bool {
    !chatPanel.isVisible && !chat.sending && !state.quiet && !state.playing && !state.moving
      && !state.expanded && !state.connecting
      && state.resident?.asleep != true && !state.saving && !state.invitation
      && !deck.isVisible && !window.isVisible && panel.isVisible && swim == nil && returnTask == nil
      && !menuOpen && !NSWorkspace.shared.isVoiceOverEnabled && talk.snoozedUntil <= Date()
  }
  private func say(_ line: Remark, now: Date) {
    chat.scene = nil
    talk.conversation.didSpeak(line, now: now)
    talk.next = now.addingTimeInterval(60)
    var offer = false
    if #available(macOS 14, *), !talk.offeredSetup,
      UserDefaults.standard.object(forKey: "screenTalk") == nil
        || (talk.enabled && !CGPreflightScreenCaptureAccess())
    {
      offer = true
      talk.offeredSetup = true
    }
    state.comment(line, showScreenOption: offer)
    state.celebrate()
  }

  func considerTalking(now: Date) {
    guard talk.job == nil, canComment else { return }
    if talk.enabled {
      let granted = CGPreflightScreenCaptureAccess()
      if talk.permission != granted {
        talk.permission = granted
        talk.offeredSetup = false
        if granted { talk.next = now } else { forgetDesktop() }
        chat.log.notice("Screen permission granted: \(granted)")
      }
    }
    let idle = min(
      CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: .mouseMoved),
      CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: .leftMouseDown),
      CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: .keyDown))
    talk.conversation.observeIdle(idle, now: now)
    if let event = talk.conversation.event(at: now) {
      say(event, now: now)
      return
    }
    guard idle < 120 || !talk.conversation.greeted else { return }
    #if !SMOKE
      if #available(macOS 14, *), idle < 120, talk.enabled, now >= talk.next,
        talk.permission == true,
        let app = NSWorkspace.shared.frontmostApplication,
        talk.whole ? desktopPermitted : ScreenTopic.allowed(app.bundleIdentifier ?? "")
      {
        if talk.whole {
          talk.next = now.addingTimeInterval(50)
          talk.job = Task { @MainActor in
            var scene: DesktopScene?
            do { scene = try await observeDesktop(manual: false) } catch {
              if !Task.isCancelled { talk.screenStatus = "截图失败，请检查授权" }
            }
            guard !Task.isCancelled else { return }
            talk.job = nil
            guard canComment, desktopPermitted else { return }
            if scene?.topic == .desktop && Date() < talk.conversation.next { return }
            var topic = scene?.topic
            if let observed = scene, observed.topic == .companion, talk.last == .companion,
              Date() < talk.repeatAfter
            {
              topic = observed.cues.compactMap(ScreenTopic.init(rawValue:)).first
              if topic != nil { scene?.cues.insert("companion", at: 0) }
            }
            startConversation(screen: topic, now: Date(), observation: scene)
          }
          return
        }
        let pid = app.processIdentifier
        talk.next = now.addingTimeInterval(60)
        talk.job = Task { [weak self] in

          let result: (CGWindowID, ScreenTopic)?
          do {
            result = try await ScreenTalk.inspect(
              pid,
              permitted: {
                self?.canComment == true && self?.talk.enabled == true
              })
            guard !Task.isCancelled else { return }
            self?.talk.screenStatus = result == nil ? "未匹配或已跳过" : "已识别场景"
            self?.chat.log.notice("Local inspection finished, matched: \(result != nil)")
          } catch is ScreenTopic.RecognitionError {
            guard !Task.isCancelled else { return }
            self?.talk.screenStatus = "本机识别失败，将自动重试"
            self?.chat.log.error("Local OCR failed")
            result = nil
          } catch {
            guard !Task.isCancelled else { return }
            self?.talk.screenStatus = "截图失败，请检查授权"
            self?.chat.log.error("Window capture failed")
            result = nil
          }
          guard !Task.isCancelled, let self else { return }
          self.talk.job = nil
          guard self.canComment, self.talk.enabled else { return }
          var topic: ScreenTopic?
          if let (id, match) = result,
            NSWorkspace.shared.frontmostApplication?.processIdentifier == pid,
            ScreenTalk.frontID(pid) == id
          {
            topic = match
          }
          if topic != nil { self.chat.log.notice("Local scene classified") }
          self.startConversation(screen: topic, now: Date())
          return
        }
        return
      }
    #endif
    startConversation(screen: nil, now: now)
  }

  func startConversation(screen: ScreenTopic?, now: Date, observation: DesktopScene? = nil) {
    let topic = screen.flatMap { $0 != talk.last || now >= talk.repeatAfter ? $0 : nil }
    guard topic != nil || now >= talk.conversation.next else { return }
    let fallback =
      (topic == observation?.topic ? observation?.remark : nil) ?? topic?.remark
      ?? talk.conversation.everyday(
        at: now, form: state.form, destination: state.resident?.destination)
    func local() {
      if let topic { rememberTopic(topic, now: now) }
      say(fallback, now: now)
    }
    guard chat.automatic, now >= chat.nextAI, !state.offline, let id = state.resident?.id else {
      local()
      return
    }
    let front = NSWorkspace.shared.frontmostApplication?.processIdentifier
    let frontWindow = topic == nil || observation != nil ? nil : front.flatMap(ScreenTalk.frontID)
    let fields = chat.request(scene: topic, message: "", cues: observation?.cues ?? [])
    chat.nextAI = now.addingTimeInterval(90)
    talk.job = Task { @MainActor in
      let result = await chatAPI(fields, id: id)
      guard !Task.isCancelled else { return }
      talk.job = nil
      guard chat.automatic, state.resident?.id == id else { return }
      let received = Date()
      let answer = result.text
      if answer == nil {
        chat.issue = result.error ?? "AI 暂时没有回复。"
        chat.log.error("Automatic chat failed: \(self.chat.issue, privacy:.public)")
        chat.nextAI = received.addingTimeInterval(600)
      } else {
        chat.issue = ""
        chat.log.notice("Automatic chat succeeded")
      }
      guard canComment else { return }
      if let topic {
        if observation != nil {
          guard desktopPermitted else { return }
        } else {
          guard talk.enabled, CGPreflightScreenCaptureAccess(),
            let front, front == NSWorkspace.shared.frontmostApplication?.processIdentifier,
            let frontWindow, frontWindow == ScreenTalk.frontID(front)
          else { return }
        }
        rememberTopic(topic, now: received)
      }
      guard let answer else {
        say(fallback, now: received)
        return
      }
      chat.cues = topic == nil ? [] : (observation?.cues ?? [])
      chat.scene = topic
      chat.sceneUntil = received.addingTimeInterval(300)
      chat.append(answer)
      talk.conversation.didSpeak(Remark(answer, "回复", ""), now: received)
      talk.next = received.addingTimeInterval(90)
      showAnswer(answer)
      chat.log.notice("Automatic AI bubble presented, contextual: \(topic != nil)")
      state.celebrate()
    }
  }

  private func rememberTopic(_ topic: ScreenTopic, now: Date) {
    talk.last = topic
    talk.repeatAfter = now.addingTimeInterval(600)
  }
}

#endif
