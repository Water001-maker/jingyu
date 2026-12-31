import AppKit
import SwiftUI
import WebKit

final class PetPanel: NSPanel {
  override var canBecomeKey: Bool { false }
  override var canBecomeMain: Bool { false }
  override func sendEvent(_ event: NSEvent) {
    if event.type == .rightMouseDown {
      showMenu?()
      return
    }
    super.sendEvent(event)
  }
  var showMenu: (() -> Void)?
}

@MainActor
final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, NSWindowDelegate,
  NSMenuDelegate
{
  #if SMOKE
    let site = URL(string: "http://127.0.0.1:5199")!
  #else
    let site = URL(string: "https://101.37.15.189")!
  #endif
  let state = Companion()
  let school = School()
  let talk = ScreenTalk()
  let chat = PetChat()
  let chatPanel = BubblePanel(
    contentRect: NSRect(x: 0, y: 0, width: 304, height: 108), styleMask: [.borderless],
    backing: .buffered, defer: false)
  let stage = ArcadeView(frame: NSRect(x: 0, y: 0, width: 800, height: 480))
  var displayedStatus = ""
  private var displayLayout: [CGRect] = []
  @objc func updateDisplays() {
    // macOS may post screen-parameter notifications for color/refresh changes too.
    let layout = NSScreen.screens.map { $0.visibleFrame }
    guard displayLayout != layout else { return }
    displayLayout = layout
    quickMenu.orderOut(nil)
    hideDeck()
    stopSwim(restore: true)
    endBall()
    arrangeSchool()
  }
  let arcadeBar = PetPanel(
    contentRect: NSRect(x: 0, y: 0, width: 524, height: 44),
    styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  let arcadeButton = PetPanel(
    contentRect: NSRect(x: 0, y: 0, width: 112, height: 42),
    styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  let deck = PetPanel(
    contentRect: NSRect(x: 0, y: 0, width: 378, height: 490),
    styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  let arena = PetPanel(
    contentRect: NSRect(x: 0, y: 0, width: 800, height: 480),
    styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  var arrival: GameArrival?
  var fetch: Fetch?
  var clock: Timer?
  var lastFrame: TimeInterval = 0
  var startPoint: CGPoint?
  var returnTask: Task<Void, Never>?
  var replayTimeout: Task<Void, Never>?
  let ballView = BallView(frame: NSRect(x: 0, y: 0, width: 68, height: 68))
  let scorePanel = PetPanel(
    contentRect: NSRect(x: 0, y: 0, width: 326, height: 54),
    styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  let ballPanel = PetPanel(
    contentRect: NSRect(x: 0, y: 0, width: 68, height: 68),
    styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  var pointerPeek = PointerPeek()
  var swim: Task<Void, Never>?
  var restingPoint: NSPoint?
  var anchored = UserDefaults.standard.bool(forKey: "fixedPetLocation")
  var nextRoam = Date().addingTimeInterval(9)
  var nextPeek = Date().addingTimeInterval(110)
  let quickMenu = PetMenuPanel(
    contentRect: CGRect(origin: .zero, size: PetMenuPanel.size),
    styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  let letter = PetMenuPanel(
    contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered,
    defer: false)
  private var trackingMenu = false
  var menuOpen: Bool {
    get { trackingMenu || quickMenu.isVisible || letter.isVisible }
    set { trackingMenu = newValue }
  }
  var outsideMonitor: Any?
  var localMonitor: Any?
  var bayParked = false
  let panel = PetPanel(
    contentRect: NSRect(x: 0, y: 0, width: 236, height: 230),
    styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  let window = NSWindow(
    contentRect: NSRect(x: 0, y: 0, width: 1060, height: 730),
    styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
  let tray = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
  let options = NSMenu()
  let channel = WKWebView()
  let web = WKWebView()
  var dragOrigin: (NSPoint, NSPoint)?
  var ready = false
  var epoch = 0
  var signingOut = false
  var syncing = false
  var pendingSync = false
  var bayURL: URL { URL(string: "/?bay=1", relativeTo: site)!.absoluteURL }

  func applicationDidFinishLaunching(_ note: Notification) {
    NotificationCenter.default.addObserver(
      self, selector: #selector(petMoved), name: NSWindow.didMoveNotification, object: panel)
    panel.isOpaque = false
    panel.backgroundColor = .clear
    panel.hasShadow = false
    panel.level = .floating
    panel.hidesOnDeactivate = false
    panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
    panel.isReleasedWhenClosed = false
    panel.contentView = NSHostingView(rootView: FloatingWhale(state: state))
    state.onOpen = { [weak self] in self?.openBay() }
    state.onLetter = { [weak self] in self?.showLetter() }
    state.onAck = { [weak self] r in self?.sync(r) }
    state.menu = { [weak self] in self?.showOptions() }
    state.move = { [weak self] moving in self?.drag(moving) }
    panel.showMenu = state.menu
    state.play = { [weak self] in self?.playBall() }
    state.retreat = { [weak self] in self?.goPeek() }
    state.closeGame = { [weak self] in self?.closeBall() }
    state.resetGame = { [weak self] in self?.endBall() }
    state.pauseGame = { [weak self] in self?.pauseBall() }
    state.chooseGame = { [weak self] in self?.chooseGame() }
    state.chatVisible = { [weak self] in self?.chatPanel.isVisible == true }
    state.chat = { [weak self] in self?.openChat() }
    state.askScreen = { [weak self] in self?.askTalk() }
    state.later = { [weak self] in self?.snoozeTalk() }
    prepareDeck()
    arena.contentView = stage
    arena.ignoresMouseEvents = true
    for control in [arcadeBar, arcadeButton] {
      let view = ArcadeControl(frame: CGRect(origin: .zero, size: control.frame.size))
      view.stage = stage
      view.isBar = control === arcadeBar
      control.contentView = view
    }
    for overlay in [ballPanel, scorePanel, arena, arcadeBar, arcadeButton] {
      overlay.isOpaque = false
      overlay.backgroundColor = .clear
      overlay.hasShadow = false
      overlay.level = .floating
      overlay.collectionBehavior = panel.collectionBehavior
      overlay.hidesOnDeactivate = false
      overlay.isReleasedWhenClosed = false
    }
    scorePanel.contentView = NSHostingView(rootView: ScoreBar(state: state))
    scorePanel.showMenu = state.menu
    ballPanel.ignoresMouseEvents = true
    ballPanel.contentView = ballView
    ballView.setAccessibilityElement(true)
    ballView.setAccessibilityLabel("沙滩球，移动鼠标到球下方")
    updateDisplays()
    NotificationCenter.default.addObserver(
      self, selector: #selector(updateDisplays),
      name: NSApplication.didChangeScreenParametersNotification,
      object: nil)
    NSWorkspace.shared.notificationCenter.addObserver(
      self, selector: #selector(endBall), name: NSWorkspace.willSleepNotification, object: nil)
    Timer.scheduledTimer(withTimeInterval: 4, repeats: true) { [weak self] _ in
      Task { @MainActor in self?.activityTick() }
    }
    let screen = NSScreen.main!.visibleFrame
    panel.setFrameOrigin(NSPoint(x: screen.maxX - 260, y: screen.minY + 28))
    panel.setFrameAutosaveName("JingyuPet")
    position(panel.frame.origin, screen: panel.screen ?? NSScreen.main!)
    window.title = "鲸语 · 我的海湾"
    window.isReleasedWhenClosed = false
    window.minSize = NSSize(width: 420, height: 550)
    window.contentView = web
    window.delegate = self
    window.center()
    window.setFrameAutosaveName("JingyuBay")
    for view in [channel, web] { view.navigationDelegate = self }
    let menu = NSMenu()
    let edit = menu.addItem(withTitle: "编辑", action: nil, keyEquivalent: "")
    let actions = NSMenu(title: "编辑")
    for (title, selector, key) in [
      ("撤销", "undo:", "z"), ("剪切", "cut:", "x"), ("复制", "copy:", "c"), ("粘贴", "paste:", "v"),
      ("全选", "selectAll:", "a"),
    ] {
      actions.addItem(withTitle: title, action: NSSelectorFromString(selector), keyEquivalent: key)
    }
    edit.submenu = actions
    NSApp.mainMenu = menu
    tray.button?.image = NSImage(systemSymbolName: "water.waves", accessibilityDescription: "鲸语桌宠")
    tray.button?.toolTip = "鲸语桌宠"
    tray.menu = options
    options.delegate = self
    #if SMOKE
      smoke()
    #else
      watchOutsideClicks()
      panel.orderFrontRegardless()
      // The initial guest prompt should not permanently pin the default fish.
      Task { [weak self] in
        try? await Task.sleep(for: .seconds(10))
        guard let self else { return }
        while self.state.connecting || self.menuOpen || self.state.moving {
          try? await Task.sleep(for: .seconds(1))
        }
        guard self.state.resident == nil, self.state.line.isEmpty,
          !NSWorkspace.shared.isVoiceOverEnabled
        else { return }
        self.state.expanded = false
      }
    #endif
    connect()
    #if !SMOKE
      // The smoke fixture advances through its scripted responses via explicit syncs.
      Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in
        Task { @MainActor in self?.sync() }
      }
    #endif
    // Only the visible whale and bubble intercept clicks on the desktop.
    Timer.scheduledTimer(withTimeInterval: 0.08, repeats: true) { [weak self] _ in
      Task { @MainActor in
        guard let self, self.panel.isVisible, !self.state.moving else { return }
        guard !self.state.playing else { return }
        let point = self.panel.mouseLocationOutsideOfEventStream
        self.watchPointer(point)
        let inside =
          NSRect(x: 47, y: 6, width: 142, height: 106).contains(point)
          || (self.state.expanded && NSRect(x: 7, y: 106, width: 222, height: 124).contains(point))
        if self.panel.ignoresMouseEvents == inside { self.panel.ignoresMouseEvents = !inside }
      }
    }
    NSWorkspace.shared.notificationCenter.addObserver(
      self, selector: #selector(refresh), name: NSWorkspace.didWakeNotification, object: nil)
  }

  func position(_ point: NSPoint, screen: NSScreen) {
    let frame = screen.visibleFrame
    panel.setFrameOrigin(
      NSPoint(
        x: max(frame.minX, min(point.x, frame.maxX - panel.frame.width)),
        y: max(frame.minY, min(point.y, frame.maxY - panel.frame.height))))
  }
  func drag(_ moving: Bool) {
    if !moving {
      dragOrigin = nil
      nextRoam = Date().addingTimeInterval(35)
      nextPeek = max(nextPeek, nextRoam)
      return
    }
    let mouse = NSEvent.mouseLocation
    if dragOrigin == nil {
      state.motor.watch(.init())
      hideDeck()
      if returnTask != nil {
        returnTask?.cancel()
        returnTask = nil
        startPoint = nil
      }
      stopSwim(restore: false)
      dragOrigin = (mouse, panel.frame.origin)
    }
    guard let (start, p) = dragOrigin,
      let screen = NSScreen.screens.first(where: { $0.frame.contains(mouse) })
    else { return }
    let before = panel.frame.origin
    position(NSPoint(x: p.x + mouse.x - start.x, y: p.y + mouse.y - start.y), screen: screen)
    state.motor.track(from: before, to: panel.frame.origin)
  }
  func menuWillOpen(_ menu: NSMenu) {
    quickMenu.orderOut(nil)
    letter.orderOut(nil)
    menuOpen = true
  }
  func menuDidClose(_ menu: NSMenu) { menuOpen = false }
  func menuNeedsUpdate(_ menu: NSMenu) {
    menu.removeAllItems()
    if !panel.isVisible {
      addCommand(menu, "显示伙伴", "eye", #selector(toggle))
      menu.addItem(.separator())
    }
    if state.playing {
      addCommand(menu, state.arcade ? "结束游戏" : "收起沙滩球", "stop.circle", #selector(closeBall))
    } else {
      addPastimeMenu(menu)
      let group = NSMenu()
      populateSchool(group)
      menu.addItem(withTitle: "鲸鱼小队", action: nil, keyEquivalent: "").submenu = group
      addCommand(menu, "归航来信", "envelope.open", #selector(showLetter))
      addCommand(menu, "和我聊聊…", "bubble.left", #selector(openChat))
      if talk.enabled && panel.isVisible {
        addCommand(menu, "看一眼桌面", "desktopcomputer", #selector(lookNow))
      }
      addCommand(menu, "化形与游戏…", "gamecontroller", #selector(showDeck))
    }
    addGames(to: menu)
    menu.addItem(.separator())
    addCommand(menu, "我的海湾", "water.waves", #selector(openBay))
    addCommand(menu, "看看近况", "info.circle", #selector(checkIn))
    addTalkMenu(menu)
    addCommand(menu, "立即同步", "arrow.triangle.2.circlepath", #selector(refresh))
    menu.addItem(.separator())
    if !state.playing {
      addCommand(
        menu, anchored ? "恢复自由游动" : "固定在这里", anchored ? "pin.slash" : "pin",
        #selector(toggleRoaming))
    }
    addCommand(
      menu, state.quiet ? "恢复提醒" : "免打扰", state.quiet ? "bell" : "bell.slash", #selector(mute))
    if panel.isVisible { addCommand(menu, "暂时隐藏", "eye.slash", #selector(toggle)) }
    addCommand(menu, "退出鲸语桌宠", "power", #selector(quit))
  }
  @objc func quit() {
    endBall()
    stopSwim(restore: true)
    NSApp.terminate(nil)
  }
  @objc func toggle() {
    hideDeck()
    endBall()
    if panel.isVisible {
      state.clip = nil
      state.motor.watch(.init())
      state.endComment()
      state.finishInvitation()
      stopSwim(restore: true)
      self.closeChat()
      panel.orderOut(nil)
      schoolTick()
    } else {
      panel.orderFrontRegardless()
      sync()
    }
  }
  @objc func checkIn() {
    closeChat()
    hideDeck()
    endBall()
    stopSwim(restore: true)
    state.endComment()
    state.finishInvitation()
    panel.orderFrontRegardless()
    state.line = ""
    state.expanded = true
    sync()
  }
  @objc func refresh() { sync() }
  @objc func mute() {
    endBall()
    state.quiet.toggle()
    schoolTick()
  }
  @objc func openBay() {
    closeChat()
    hideDeck()
    endBall()
    if signingOut || web.url == nil || (!bayParked && (web.url != bayURL || !window.isVisible)) {
      web.load(URLRequest(url: bayURL))
    }
    bayParked = false
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
  }
  func windowWillClose(_ note: Notification) {
    bayParked = false
    sync()
  }

  func connect() {
    guard !channel.isLoading else { return }
    ready = false
    channel.load(URLRequest(url: URL(string: "/?companion=1", relativeTo: site)!.absoluteURL))
  }
  func sync(_ acknowledging: Resident? = nil) {
    guard !signingOut, ready else {
      state.saving = false
      if !signingOut { connect() }
      return
    }
    if syncing && acknowledging == nil {
      pendingSync = true
      return
    }
    epoch += 1
    let token = epoch
    syncing = true
    var args: [String: Any] = ["id": "", "seen": NSNull()]
    if let resident = acknowledging, let returned = resident.returned {
      args = ["id": resident.id, "seen": NSNumber(value: returned.at)]
    }
    channel.callAsyncJavaScript(
      """
      // WebKit may finish navigation before deferred modules execute.
      for (let i = 0; i < 50 && typeof window.jingyuCompanion !== "function"; i++)
        await new Promise(resolve => setTimeout(resolve, 100))
      return await window.jingyuCompanion(id, seen ?? undefined)
      """, arguments: args, in: nil,
      in: .page
    ) { [weak self] result in
      guard let self, token == self.epoch else { return }
      self.syncing = false
      self.state.saving = false
      if case .success(let json as String) = result,
        let response = try? JSONDecoder().decode(Snapshot.self, from: Data(json.utf8))
      {
        if self.state.resident?.id != response.pet?.id {
          self.quickMenu.orderOut(nil)
          self.letter.orderOut(nil)
          self.forgetDesktop()
          self.closeChat()
          self.chat.disconnect()
          self.talk.conversation = Conversation()
          self.talk.last = nil
          self.talk.next = self.talk.conversation.next
        }
        self.state.receive(response.pet)
        self.syncSchool()
        self.refreshChat()
        if acknowledging != nil && response.pet?.returned == nil { self.state.expanded = false }
      } else {
        #if SMOKE
          if case .failure(let error) = result { print("Sync error during offline test", error) }
        #endif
        self.state.connecting = false
        self.state.offline = true
        self.ready = false
      }
      if self.pendingSync {
        self.pendingSync = false
        self.sync()
      }
    }
  }

  func webView(
    _ view: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void
  ) {
    guard let url = action.request.url, url.scheme == site.scheme, url.host == site.host,
      url.port == site.port,
      action.targetFrame?.isMainFrame == true
    else {
      decisionHandler(.cancel)
      return
    }
    if view === web && url.path == "/auth/logout" {
      signingOut = true
      epoch += 1
      syncing = false
      state.saving = false
      closeChat()
      letter.orderOut(nil)
      forgetDesktop()
      chat.disconnect()
      state.clear()
      syncSchool()
    }
    decisionHandler(.allow)
  }
  func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
    if view === channel { ready = true } else { signingOut = false }
    sync()
  }
  func webView(
    _ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
    withError error: Error
  ) {
    #if SMOKE
      print("WK", error)
    #endif
    if (error as NSError).code == NSURLErrorCancelled { return }
    failed(view)
  }
  func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    failed(view)
  }
  func webViewWebContentProcessDidTerminate(_ view: WKWebView) { failed(view) }
  func failed(_ view: WKWebView) {
    if view === channel {
      ready = false
      epoch += 1
      syncing = false
      state.saving = false
      state.connecting = false
      state.offline = true
    } else {
      state.expanded = true
      state.line = "暂时连不上，稍后再打开海湾。"
      window.orderOut(nil)
    }
  }
}

let application = NSApplication.shared
let delegate = App()
#if SMOKE
  if CommandLine.arguments.contains("--test-deck") {
    delegate.testDeck()
    exit(0)
  }
#endif
application.delegate = delegate
application.setActivationPolicy(.accessory)
application.run()
