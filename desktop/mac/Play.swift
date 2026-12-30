import AppKit
import WebKit

// A separate non-persistent WebKit view with read access only to the bundled
// court. Names and rendered PNGs are passed as values, never executable text.
@MainActor
final class Court: NSObject, WKNavigationDelegate {
  let window = NSWindow(
    contentRect: NSRect(x: 0, y: 0, width: 454, height: 442),
    styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
  let view: WKWebView
  let folder = Bundle.main.resourceURL!.appendingPathComponent("Court")
  var page: URL { folder.appendingPathComponent("court.html") }
  private var player: [String: String] = [:]
  override init() {
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .nonPersistent()
    view = WKWebView(frame: .zero, configuration: config)
    super.init()
    view.navigationDelegate = self
    window.contentView = view
    window.title = "鲸语 · 浪花接力"
    window.isReleasedWhenClosed = false
    window.center()
  }
  func play(_ state: Companion) {
    if !window.isVisible {
      window.title = "鲸语 · 浪花接力"
      let preview = Bundle.main.url(forResource: "blue-spout", withExtension: "png")!
      let image =
        state.resident?.avatar ?? (try? Data(contentsOf: preview).base64EncodedString()) ?? ""
      player = ["name": state.resident?.name ?? "小蓝鲸", "png": image]
      view.loadFileURL(page, allowingReadAccessTo: folder)
    }
    #if !SMOKE
      window.makeKeyAndOrderFront(nil)
      NSApp.activate(ignoringOtherApps: true)
    #endif
  }
  func discard() {
    player.removeAll()
    view.stopLoading()
    view.loadHTMLString("", baseURL: nil)
  }
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    guard webView.url?.absoluteString == page.absoluteString, !player.isEmpty else { return }
    webView.callAsyncJavaScript("window.mountGame(name,png)", arguments: player, in: nil, in: .page)
    { [weak self] result in
      if case .failure = result { self?.window.title = "球场加载失败，请重新打开" }
    }
  }
}

extension App {
  @objc func playBall() {
    state.finishInvitation()
    state.deferPlay(hours: 2)
    state.expanded = false
    stopSwim(restore: true)
    court.play(state)
  }

  // The panel's coordinates are all we need. No window list, accessibility
  // permissions or screen content is read. Return to the chosen spot afterwards.
  func stopSwim(restore: Bool) {
    swim?.cancel()
    swim = nil
    if restore, let origin = restingPoint { panel.setFrameOrigin(origin) }
    restingPoint = nil
    state.peeking = 0
  }

  func goPeek() {
    guard !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion, canWander,
      let screen = panel.screen, swim == nil
    else { return }
    let area = screen.visibleFrame
    let start = panel.frame.origin
    let left = panel.frame.midX < area.midX
    let corner = NSPoint(
      x: left ? area.minX - 82 : area.maxX - panel.frame.width + 82, y: area.minY + 10)
    restingPoint = start
    swim = Task { @MainActor [weak self] in
      guard let self else { return }
      defer { if !Task.isCancelled { self.stopSwim(restore: true) } }
      let travel = max(1.2, min(3.4, hypot(corner.x - start.x, corner.y - start.y) / 340))
      let began = ProcessInfo.processInfo.systemUptime
      while !Task.isCancelled && self.canWander {
        let elapsed = ProcessInfo.processInfo.systemUptime - began
        let returning = elapsed > travel + 2.5
        let t = returning ? 1 - (elapsed - travel - 2.5) / travel : min(elapsed / travel, 1)
        if t <= 0 && returning { break }
        let s = t * t * (3 - 2 * t)
        let bob = sin(elapsed * 5) * 6 * s
        self.state.peeking = (left ? 1 : -1) * s
        self.panel.setFrameOrigin(
          NSPoint(
            x: start.x + (corner.x - start.x) * s, y: start.y + (corner.y - start.y) * s + bob))
        try? await Task.sleep(for: .milliseconds(33))
      }
    }
  }
  var canWander: Bool {
    state.available && panel.isVisible && !window.isVisible && !court.window.isVisible && !menuOpen
      && !NSWorkspace.shared.isVoiceOverEnabled
  }
  func activityTick() {
    guard canWander, swim == nil else { return }
    let now = Date()
    if state.offer(at: now) {
      nextPeek = now.addingTimeInterval(480)
    } else if now >= nextPeek {
      nextPeek = now.addingTimeInterval(Double.random(in: 540...900))
      goPeek()
    }
  }
}
