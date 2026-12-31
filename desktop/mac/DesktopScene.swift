import AppKit
// macOS 15 SDK lacks concurrency annotations for SCShareableContent.
@preconcurrency import ScreenCaptureKit
import Vision

// Quantized hints are the only desktop data the chat protocol can carry.
// All coordinates below use the window server's top-left origin.
struct DesktopScene: Sendable {
  var topic: ScreenTopic
  var cues: [String] = []
  var friend: CGPoint?
  var sampled = Date()

  mutating func locate(relativeTo pet: CGPoint, previous: DesktopScene?) {
    guard let friend else { return }
    let dx = friend.x - pet.x
    let dy = friend.y - pet.y
    cues.append(abs(dx) >= abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "above" : "below"))
    if hypot(dx, dy) < 230 { cues.append("near") }
    if let previous, let old = previous.friend, sampled.timeIntervalSince(previous.sampled) < 300,
      hypot(friend.x - old.x, friend.y - old.y) > 66
    {
      cues.append("moved")
    }
  }
  var summary: String {
    let labels = [
      "pink": "粉色", "blue": "蓝色", "gold": "暖黄色", "purple": "紫色", "green": "绿色",
      "left": "左边", "right": "右边", "above": "上方", "below": "下方", "near": "附近", "moved": "换了位置",
      "bright": "明亮", "dark": "暗色", "colorful": "多彩", "split": "并排窗口",
    ]
    return ([topic.label] + cues.compactMap { labels[$0] ?? ScreenTopic(rawValue: $0)?.label })
      .joined(separator: " · ")
  }
  #if !DESKTOP_HELPER
  var remark: Remark {
    if topic == .companion {
      let color =
        ["pink": "粉色", "blue": "蓝色", "gold": "金色", "purple": "紫色", "green": "绿色"][cues.first ?? ""]
        ?? ""
      let side =
        ["left": "左边", "right": "右边", "above": "上面", "below": "下面"].first { cues.contains($0.key) }?
        .value ?? "旁边"
      return Remark("\(side)好像有个\(color)小伙伴！去打声招呼？", "好呀", "嗨！一起在桌面上逛逛吗？")
    }
    return topic.remark
  }
  #endif
}

extension ScreenTopic {
  var label: String {
    switch self {
    case .debug: "排查报错"
    case .code: "编程"
    case .design: "设计"
    case .sheet: "表格"
    case .reading: "阅读"
    case .video: "视频"
    case .writing: "写作"
    case .route: "路线"
    case .music: "音乐"
    case .task: "待办"
    case .food: "美食"
    case .game: "游戏"
    case .desktop: "桌面"
    case .companion: "疑似小伙伴"
    case .nature: "风景"
    case .animal: "动物"
    }
  }
}

// Work on a bounded, transient RGBA buffer. Only inspect pixels from the
// floating layer for a sprite, so an avatar in a document isn't a second pet.
struct ScenePixels {
  let width: Int, height: Int
  var bytes: [UInt8]
  init?(_ image: CGImage, covering masks: [CGRect] = []) {
    let w = image.width
    let h = image.height
    guard w > 0, h > 0, w <= 4096, h <= 4096 else { return nil }
    var rgba = [UInt8](repeating: 0, count: w * h * 4)
    let ok = rgba.withUnsafeMutableBytes { raw -> Bool in
      guard let cs = CGColorSpace(name: CGColorSpace.sRGB),
        let c = CGContext(
          data: raw.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 4 * w,
          space: cs,
          bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            | CGBitmapInfo.byteOrder32Big.rawValue)
      else { return false }
      c.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
      for rect in masks {
        c.clear(
          CGRect(x: rect.minX, y: CGFloat(h) - rect.maxY, width: rect.width, height: rect.height)
            .integral)
      }
      return true
    }
    guard ok else { return nil }
    bytes = rgba
    width = w
    height = h
  }
  func image() -> CGImage? {
    guard let provider = CGDataProvider(data: Data(bytes) as CFData) else { return nil }
    return CGImage(
      width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: width * 4,
      space: CGColorSpaceCreateDeviceRGB(),
      bitmapInfo: CGBitmapInfo(
        rawValue: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue
      ),
      provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
  }
  var palette: String? {
    var light = 0
    var dark = 0
    var vivid = 0
    var total = 0
    for i in stride(from: 0, to: bytes.count, by: 4 * 37) where bytes[i + 3] > 200 {
      let r = Int(bytes[i])
      let g = Int(bytes[i + 1])
      let b = Int(bytes[i + 2])
      let value = (r * 3 + g * 6 + b) / 10
      if value > 182 { light += 1 }
      if value < 85 { dark += 1 }
      if max(r, g, b) - min(r, g, b) > 80 { vivid += 1 }
      total += 1
    }
    guard total > 200 else { return nil }
    if vivid * 3 > total { return "colorful" }
    if light * 2 > total { return "bright" }
    if dark * 2 > total { return "dark" }
    return nil
  }

  // Connected tiles on transparent overlays. Reject rectangular panels,
  // tiny status icons, UI text and monocolor decorations.
  func sprite(visible: ScenePixels? = nil) -> (point: CGPoint, color: String?)? {
    let step = 4
    let cols = (width + 3) / 4
    let rows = (height + 3) / 4
    var grid = [UInt8](repeating: 0, count: cols * rows)
    for y in stride(from: 0, to: height, by: 2) {
      for x in stride(from: 0, to: width, by: 2) where bytes[(y * width + x) * 4 + 3] > 170 {
        grid[(y / step) * cols + x / step] = 1
      }
    }
    var best: (CGPoint, String?)?
    var bestScore = 0
    for start in grid.indices where grid[start] == 1 {
      var stack = [start]
      var x0 = cols
      var x1 = 0
      var y0 = rows
      var y1 = 0
      var n = 0
      grid[start] = 0
      while let p = stack.popLast() {
        let x = p % cols
        let y = p / cols
        x0 = min(x0, x)
        x1 = max(x1, x)
        y0 = min(y0, y)
        y1 = max(y1, y)
        n += 1
        for row in max(0, y - 1)...min(rows - 1, y + 1) {
          for col in max(0, x - 1)...min(cols - 1, x + 1) {
            let j = row * cols + col
            if grid[j] == 1 {
              grid[j] = 0
              stack.append(j)
            }
          }
        }
      }
      let w = x1 - x0 + 1
      let h = y1 - y0 + 1
      guard w >= 8, h >= 9, w <= 110, h <= 110, w * 3 >= h, h * 3 >= w, n > 64,
        n * 100 < w * h * 96, n * 4 > w * h
      else { continue }
      var colors = [Int](repeating: 0, count: 5)
      var count = 0
      var ink = 0
      var pale = 0
      var seen = 0
      for y in y0 * step..<min(height, (y1 + 1) * step) {
        for x in x0 * step..<min(width, (x1 + 1) * step) {
          let i = (y * width + x) * 4
          guard bytes[i + 3] > 195 else { continue }
          let r = Int(bytes[i])
          let g = Int(bytes[i + 1])
          let b = Int(bytes[i + 2])
          count += 1
          if let visible, visible.width == width, visible.height == height,
            abs(r - Int(visible.bytes[i])) + abs(g - Int(visible.bytes[i + 1]))
              + abs(b - Int(visible.bytes[i + 2])) < 90
          {
            seen += 1
          }
          if max(r, g, b) < 142 { ink += 1 }
          if min(r, g, b) > 168 { pale += 1 }
          guard max(r, g, b) - min(r, g, b) > 32 else { continue }
          if r > 158 && r > g + 32 && b > g + 8 && b >= r - 95 && r >= b - 14 {
            colors[0] += 1
          } else if b > r + 28 && r > g + 12 {
            colors[1] += 1
          } else if b > r + 22 && b > g {
            colors[2] += 1
          } else if g > r + 20 && g >= b {
            colors[3] += 1
          } else if r > b + 46 && g > b + 18 {
            colors[4] += 1
          }
        }
      }
      guard count > 480, ink * 60 > count, pale * 80 > count, colors.reduce(0, +) * 8 > count,
        visible == nil || seen * 3 >= count
      else { continue }
      let index = colors.indices.max(by: { colors[$0] < colors[$1] })!
      let color =
        colors[index] * 14 > count ? ["pink", "purple", "blue", "green", "gold"][index] : nil
      let score = count + (color == nil ? 0 : 1500)
      if score > bestScore {
        bestScore = score
        best = (CGPoint(x: (x0 + x1 + 1) * 2, y: (y0 + y1 + 1) * 2), color)
      }
    }
    return best
  }
}

@available(macOS 14.0, *)
enum DesktopVision {
  static func inspectImage(_ image: CGImage, masks: [CGRect], divided: Bool, quick: Bool = false)
    -> DesktopScene?
  {
    guard let pixels = ScenePixels(image, covering: masks), let safe = pixels.image() else {
      return nil
    }
    var activities = [ScreenTopic]()
    func add(_ topic: ScreenTopic?) {
      if let topic, !activities.contains(topic) { activities.append(topic) }
    }
    // Avoid running OCR on covered windows. Scan the composited page and
    // combine evidence from different rows rather than stopping at one word.
    let accurate = quick ? nil : try? ScreenTopic.readText(safe, cpu: false)
    let text = accurate ?? (try? ScreenTopic.readText(safe, cpu: true, fast: true))
    guard let text, !ScreenTopic.privateText(text) else { return nil }
    add(ScreenTopic.classify(text))
    for line in text.split(separator: "\n").prefix(200) where activities.count < 3 {
      add(ScreenTopic.classify(String(line)))
    }
    if activities.isEmpty && !quick {
      let vision = VNClassifyImageRequest()
      try? VNImageRequestHandler(cgImage: safe, options: [:]).perform([vision])
      for item in (vision.results ?? []).prefix(6) where item.confidence > 0.75 {
        switch item.identifier.lowercased() {
        case "cat", "dog", "bird", "fish", "animal", "pet": add(.animal)
        case "mountain", "beach", "forest", "sunset", "landscape", "ocean", "lake", "waterfall":
          add(.nature)
        case "food", "dessert", "pizza", "cake", "sandwich", "sushi", "bread", "noodle": add(.food)
        default: break
        }
      }
    }
    var scene = DesktopScene(
      topic: activities.first ?? .desktop, cues: activities.dropFirst().map(\.rawValue))
    if divided { scene.cues.append("split") }
    if let color = pixels.palette { scene.cues.append(color) }
    return scene
  }

  static func findFriend(
    _ overlay: CGImage, on visible: CGImage, screen: CGRect, pet: CGPoint, previous: DesktopScene?
  ) -> DesktopScene? {
    guard let layer = ScenePixels(overlay), let page = ScenePixels(visible),
      let found = layer.sprite(visible: page)
    else { return nil }
    let point = CGPoint(
      x: screen.minX + found.point.x * screen.width / CGFloat(layer.width),
      y: screen.minY + found.point.y * screen.height / CGFloat(layer.height))
    var scene = DesktopScene(topic: .companion, cues: found.color.map { [$0] } ?? [], friend: point)
    scene.locate(relativeTo: pet, previous: previous)
    return scene
  }

  @MainActor static func capture(
    displayID: CGDirectDisplayID, pet: CGPoint, previous: DesktopScene?,
    allowed: () -> Bool
  ) async throws -> DesktopScene? {
    guard allowed() else { return nil }
    let content = try await SCShareableContent.excludingDesktopWindows(
      false, onScreenWindowsOnly: true)
    guard allowed(), let display = content.displays.first(where: { $0.displayID == displayID })
    else { return nil }
    let rect = display.frame
    let scale = min(1, 1920 / rect.width, 1200 / rect.height)
    let width = Int(rect.width * scale)
    let height = Int(rect.height * scale)
    let windows = content.windows.filter { $0.isOnScreen && $0.frame.intersects(rect) }
    let own = ProcessInfo.processInfo.processIdentifier
    var blocked = [SCWindow]()
    var overlays = [SCWindow]()
    var masks = [CGRect]()
    var panes = [CGRect]()
    for window in windows {
      let app = window.owningApplication
      let id = app?.bundleIdentifier ?? ""
      let f = window.frame.intersection(rect)
      if app?.processID == own || !ScreenTopic.allowed(id)
        || ScreenTopic.privateText(window.title ?? "")
        || id.hasPrefix("com.apple.notificationcenter") || id == "com.apple.controlcenter"
        || window.windowLayer >= Int(CGWindowLevelForKey(.mainMenuWindow))
      {
        blocked.append(window)
        // Mask the footprint too so excluding a sensitive panel doesn't
        // reveal an occluded document behind it.
        if window.windowLayer >= 0 && app?.processID != own {
          masks.append(
            CGRect(
              x: (f.minX - rect.minX) * scale, y: (f.minY - rect.minY) * scale,
              width: f.width * scale, height: f.height * scale
            ).insetBy(dx: -3, dy: -3))
        }
      } else if window.windowLayer > 0 && f.width >= 32 && f.height >= 32
        && !id.hasPrefix("com.apple.")
      {
        overlays.append(window)
      } else if window.windowLayer == 0 && f.width > rect.width * 0.22
        && f.height > rect.height * 0.35
      {
        panes.append(f)
      }
    }
    let divided = panes.contains { a in
      panes.contains { b in
        a.intersection(b).isNull && abs(a.midX - b.midX) > rect.width * 0.32 && a.minY < b.maxY
          && b.minY < a.maxY
      }
    }
    func frame(_ filter: SCContentFilter) async throws -> CGImage {
      let config = SCStreamConfiguration()
      config.width = width
      config.height = height
      config.showsCursor = false
      config.backgroundColor = CGColor.clear
      config.shouldBeOpaque = false
      config.ignoreShadowsDisplay = true
      return try await SCScreenshotManager.captureImage(
        contentFilter: filter, configuration: config)
    }
    let page = try await frame(SCContentFilter(display: display, excludingWindows: blocked))
    guard allowed() else { return nil }
    // A separate transparent pass distinguishes floating pets from pictures
    // in the page. Compare with the visible frame before accepting a region.
    if !overlays.isEmpty,
      let layer = try? await frame(SCContentFilter(display: display, including: overlays)),
      allowed()
    {
      let friend = await Task.detached(priority: .utility) {
        findFriend(layer, on: page, screen: rect, pet: pet, previous: previous)
      }.value
      if var friend, allowed() {
        // Keep observing the page even if the same pet is always present.
        // An isolated sprite can still be recognized if the page is redacted.
        let background = await Task.detached(priority: .utility) { [masks] in
          inspectImage(page, masks: masks, divided: divided, quick: previous?.friend == nil)
        }.value
        if let background {
          if background.topic != .desktop { friend.cues.append(background.topic.rawValue) }
          friend.cues += background.cues
        }
        return friend
      }
    }
    guard allowed() else { return nil }
    return await Task.detached(priority: .utility) { [masks] in
      inspectImage(page, masks: masks, divided: divided)
    }.value
  }
}

#if !DESKTOP_HELPER
extension App {
  var desktopPermitted: Bool {
    guard talk.enabled, talk.whole, panel.isVisible, !state.playing, !window.isVisible,
      !deck.isVisible, CGPreflightScreenCaptureAccess(),
      let front = NSWorkspace.shared.frontmostApplication
    else { return false }
    if front.processIdentifier == ProcessInfo.processInfo.processIdentifier { return true }
    return ScreenTopic.allowed(front.bundleIdentifier ?? "")
  }

  @available(macOS 14.0, *)
  func observeDesktop(manual: Bool) async throws -> DesktopScene? {
    guard let screen = panel.screen,
      let number = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber,
      let main = NSScreen.screens.first
    else { return nil }
    let pet = CGPoint(x: panel.frame.midX, y: main.frame.maxY - panel.frame.minY - 62)
    let observation = try await DesktopVision.capture(
      displayID: number.uint32Value, pet: pet, previous: talk.lastScene,
      allowed: { !Task.isCancelled && self.desktopPermitted && (manual || self.canComment) })
    guard !Task.isCancelled, desktopPermitted, panel.screen == screen else { return nil }
    talk.lastScene = observation
    talk.screenStatus = observation?.summary ?? "未匹配或已跳过"
    if let observation {
      chat.log.notice(
        "Desktop inspection finished, companion: \(observation.friend != nil), pink: \(observation.cues.contains("pink"))"
      )
      if let target = observation.friend {
        talk.glance = CGPoint(x: target.x - pet.x, y: pet.y - target.y)
        talk.glanceUntil = Date().addingTimeInterval(3)
      }
    }
    return observation
  }

  @objc func toggleWhole() {
    if !talk.whole {
      let alert = NSAlert()
      alert.messageText = "让伙伴看看所在屏幕的整个桌面？"
      alert.informativeText =
        "间隔识别可见窗口、画面和悬浮小伙伴。会尝试排除敏感区域，无法保证完全过滤。截图和原文仅在本机处理，AI 只接收活动、色彩和相对方位等标签。"
      alert.addButton(withTitle: "开启整屏感知")
      alert.addButton(withTitle: "取消")
      guard alert.runModal() == .alertFirstButtonReturn else { return }
    }
    forgetDesktop()
    talk.whole.toggle()
    UserDefaults.standard.set(talk.whole, forKey: "wholeDesktop")
    talk.last = nil
    talk.next = Date()
  }
  func forgetDesktop() {
    talk.cancelJob()
    if chat.looking {
      chat.job?.cancel()
      chat.job = nil
      chat.looking = false
      chat.sending = false
    }
    talk.glance = nil
    talk.lastScene = nil
    chat.scene = nil
    chat.cues = []
    talk.screenStatus = "等待识别"
  }

  @objc func lookNow() {
    guard !chat.sending, !state.playing else { return }
    guard #available(macOS 14, *) else {
      chat.issue = "需要 macOS 14 或更高版本。"
      return
    }
    if !talk.enabled {
      askTalk()
      return
    }
    if !CGPreflightScreenCaptureAccess() {
      repairCapture()
      return
    }
    if !talk.whole {
      toggleWhole()
      if !talk.whole { return }
    }
    guard desktopPermitted else {
      chat.issue = "当前窗口暂停识别，请切换到其他页面。"
      return
    }
    if !chatPanel.isVisible { openChat() }
    stopSwim(restore: true)
    chat.issue = ""
    chat.sending = true
    chat.looking = true
    chat.scene = nil
    chat.cues = []
    chat.job = Task { @MainActor in
      defer {
        if !Task.isCancelled {
          chat.sending = false
          chat.looking = false
          chat.job = nil
        }
      }
      do {
        guard let scene = try await observeDesktop(manual: true) else {
          if !Task.isCancelled { chat.issue = "没有可用的场景，可能已跳过敏感区域。" }
          return
        }
        guard !Task.isCancelled, desktopPermitted else { return }
        chat.scene = scene.topic
        chat.cues = scene.cues
        chat.sceneUntil = Date().addingTimeInterval(300)
        var text = scene.remark.text
        if chat.automatic, let id = state.resident?.id {
          let response = await chatAPI(
            chat.request(scene: scene.topic, message: "", cues: scene.cues), id: id)
          guard !Task.isCancelled, desktopPermitted, chat.automatic, state.resident?.id == id else {
            return
          }
          if let answer = response.text {
            text = answer
          } else {
            chat.issue = response.error ?? "模型暂时不可用"
          }
        }
        chat.append(text)
        state.celebrate()
        talk.conversation.didSpeak(Remark(text, "回复", ""), now: Date())
        talk.next = Date().addingTimeInterval(90)

      } catch {
        if !Task.isCancelled { chat.issue = "没能看清桌面，请检查录屏权限后重试。" }
      }
    }
  }
}

#endif
