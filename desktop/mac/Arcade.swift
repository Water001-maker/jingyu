import AppKit

// The original pet panel floats above this small stage. It keeps the selected
// avatar, swim motor and home position throughout all three games.
@MainActor
final class ArcadeView: NSView {
  var kind: ArcadeKind = .sling
  var sling = PearlShot()
  var baseball = TideBall()
  var dive = CoralSwim()
  var paused = false
  var reduced = false
  var changed: () -> Void = {}
  var close: () -> Void = {}
  var choose: () -> Void = {}
  override func draw(_ dirtyRect: NSRect) { render() }
  var factor: CGFloat { bounds.width / 800 }
  var finished: Bool {
    switch kind {
    case .sling: sling.finished
    case .baseball: baseball.finished
    case .dive: dive.finished
    }
  }
  var running: Bool {
    guard !paused, !finished else { return false }
    switch kind {
    case .sling:
      return sling.flying || !sling.splashes.isEmpty
        || sling.towers.contains { $0.star && $0.fall > 0 }
    case .baseball: return baseball.phase != .ready
    case .dive: return dive.started
    }
  }
  var pet: CGPoint {
    switch kind {
    case .sling:
      return CGPoint(x: 80, y: sling.pull == nil ? 128 : 184)
    case .baseball:
      let kick = baseball.swung && !reduced ? sin(min(1, baseball.time * 3.8) * .pi) : 0
      return CGPoint(x: 87 + kick * 18, y: 139 + kick * 22)
    case .dive: return CGPoint(x: 130, y: dive.y)
    }
  }
  func reset(_ mode: ArcadeKind, retry: Bool = false, next: Bool = false) {
    kind = mode
    paused = false
    switch mode {
    case .sling:
      sling = PearlShot(
        level: next ? sling.level + 1 : retry ? sling.level : 1, layout: retry ? sling.layout : nil)
    case .baseball: baseball = TideBall()
    case .dive: dive = CoralSwim()
    }
    changed()
  }
  func advance(_ elapsed: CGFloat, mouseY: CGFloat) {
    guard running else { return }
    var left = elapsed * (reduced ? 0.8 : 1)
    while left > 0 {
      let dt = min(left, 1 / 120)
      switch kind {
      case .sling: sling.step(dt)
      case .baseball: baseball.step(dt)
      case .dive: dive.step(dt, target: mouseY)
      }
      left -= dt
    }
    changed()
  }
  var action: String? {
    if paused { return "继续" }
    if finished { return kind == .sling ? (sling.won ? "下一关" : "重试本关") : "再来一局" }
    switch kind {
    case .sling: return sling.flying || sling.shots == 0 ? nil : ""
    case .baseball: return baseball.phase == .ready ? "发球" : "挥棒！"
    case .dive: return dive.started ? nil : "开始潜游"
    }
  }
  var status: String {
    if paused { return "已暂停" }
    switch kind {
    case .sling:
      if finished { return sling.won ? "海星都自由啦！" : "珍珠用完啦" }
      return "第 \(sling.level) 关    海星 \(sling.saved)/\(sling.towers.count)    珍珠 \(sling.shots)"
    case .baseball:
      return "\(baseball.pitches)/8 球    击中 \(baseball.hits)    全垒打 \(baseball.homers)"
    case .dive:
      return "珍珠 \(dive.count)/10    "
        + (dive.won
          ? "满载而归" : dive.lives == 0 ? "休息一下" : String(repeating: "♥ ", count: dive.lives))
    }
  }
  func control(_ x: CGFloat) {
    if x < 125 {
      choose()
      return
    }
    if x >= 484 {
      close()
      return
    }
    if x >= 428 && !finished {
      paused.toggle()
    } else if (368..<428).contains(x) {
      reset(kind, retry: true)
      return
    } else if (305..<368).contains(x) && kind == .sling {
      sling = PearlShot(level: sling.level)
      paused = false
    }
    changed()
  }
  func act() {
    if paused {
      paused = false
    } else if finished {
      reset(kind, retry: kind == .sling && !sling.won, next: kind == .sling && sling.won)
      return
    } else {
      switch kind {
      case .sling: sling.begin(PearlShot.start)
      case .baseball: baseball.tap()
      case .dive: dive.started = true
      }
    }
    changed()
  }
}

// Only these two small windows take clicks. The entire visual layer, including
// the gaps between obstacles, stays click-through without a global event hook.
@MainActor final class ArcadeControl: NSView {
  weak var stage: ArcadeView?
  var isBar = false
  var down: CGPoint?
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
  override func resetCursorRects() { addCursorRect(bounds, cursor: .pointingHand) }
  override func draw(_ dirtyRect: NSRect) {
    guard let stage else { return }
    drawControl(stage, bar: isBar)
  }
  override func mouseDown(with event: NSEvent) {
    guard let stage else { return }
    if isBar {
      stage.control(event.locationInWindow.x)
      return
    }
    down = stage.action == "" ? event.locationInWindow : nil
    stage.act()
  }
  private func aim(_ event: NSEvent, release: Bool) {
    guard let stage, let start = down, stage.kind == .sling, stage.sling.pull != nil else { return }
    let p = event.locationInWindow
    stage.sling.aim(
      CGPoint(
        x: PearlShot.start.x + (p.x - start.x) / stage.factor,
        y: PearlShot.start.y + (p.y - start.y) / stage.factor))
    if release {
      down = nil
      stage.sling.release()
    }
    stage.changed()
  }
  override func mouseDragged(with event: NSEvent) { aim(event, release: false) }
  override func mouseUp(with event: NSEvent) { aim(event, release: true) }
}

extension App {
  private func populateGames(_ menu: NSMenu) {
    func add(_ name: String, _ action: Selector, _ image: String) {
      let item = menu.addItem(withTitle: name, action: action, keyEquivalent: "")
      item.target = self
      item.image = NSImage(systemSymbolName: image, accessibilityDescription: nil)
    }
    add("珍珠弹射", #selector(playSling), "scope")
    add("潮汐棒球", #selector(playBaseball), "baseball.fill")
    add("珊瑚潜游", #selector(playDive), "water.waves")
    add("和鲸鱼玩接球", #selector(playBall), "volleyball.fill")
  }
  func addGames(to menu: NSMenu) {
    menu.addItem(.separator())
    populateGames(menu)
    menu.addItem(.separator())
  }
  func chooseGame() {
    let menu = NSMenu()
    populateGames(menu)
    menuOpen = true
    defer { menuOpen = false }
    menu.popUp(positioning: nil, at: NSEvent.mouseLocation, in: nil)
  }
  @objc func playSling() { openArcade(.sling) }
  @objc func playBaseball() { openArcade(.baseball) }
  @objc func playDive() { openArcade(.dive) }
  func openArcade(_ kind: ArcadeKind) {
    if state.arcade {
      stage.reset(kind)
      return
    }
    endBall()
    stopSwim(restore: true)
    guard let screen = panel.screen ?? NSScreen.main else { return }
    state.finishInvitation()
    state.deferPlay(hours: 2)
    state.expanded = false
    state.arcade = true
    startPoint = panel.frame.origin
    panel.ignoresMouseEvents = true
    let rect = screen.visibleFrame
    let scale = min(1.55, (rect.width - 12) / 800, (rect.height - 62) / 480)
    arena.setFrame(
      CGRect(
        x: rect.midX - 400 * scale, y: rect.minY, width: 800 * scale,
        height: 480 * scale), display: false)
    arcadeBar.setFrameOrigin(CGPoint(x: rect.midX - 262, y: rect.maxY - 54))
    stage.reduced = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    stage.changed = { [weak self] in self?.drawArcade() }
    stage.close = { [weak self] in self?.closeBall() }
    stage.choose = { [weak self] in self?.chooseGame() }
    arcadeBar.showMenu = state.menu
    arcadeButton.showMenu = state.menu
    #if !SMOKE
      arena.orderFrontRegardless()
      arcadeBar.orderFrontRegardless()
      panel.orderFrontRegardless()
    #endif
    stage.reset(kind)
  }
  func drawArcade() {
    guard state.arcade else { return }
    let pos = stage.pet
    let destination = CGPoint(
      x: (arena.frame.minX + pos.x * stage.factor - panel.frame.width / 2).rounded(),
      y: (arena.frame.minY + pos.y * stage.factor - 58).rounded())
    let previous = panel.frame.origin
    if destination != previous { panel.setFrameOrigin(destination) }
    // Face the playing field, even when swimming vertically or swinging.
    state.motor.track(
      from: .zero, to: CGPoint(x: 0, y: max(-20, min(20, destination.y - previous.y))),
      lookRight: true)
    stage.needsDisplay = true
    let status = stage.kind.rawValue + stage.status + (stage.action ?? "-")
    if status != displayedStatus {
      displayedStatus = status
      arcadeBar.contentView?.needsDisplay = true
      arcadeButton.contentView?.needsDisplay = true
      positionAction()
    }
    if stage.running && clock == nil {
      lastFrame = ProcessInfo.processInfo.systemUptime
      let timer = Timer(timeInterval: 1 / 60, repeats: true) { [weak self] _ in
        MainActor.assumeIsolated { self?.tickArcade() }
      }
      clock = timer
      RunLoop.main.add(timer, forMode: .common)
    } else if !stage.running {
      clock?.invalidate()
      clock = nil
    }
  }
  private func positionAction() {
    guard let action = stage.action else {
      arcadeButton.orderOut(nil)
      return
    }
    let drag = action.isEmpty
    let size = drag ? CGSize(width: 54, height: 54) : CGSize(width: 112, height: 42)
    let anchor = drag ? PearlShot.start : CGPoint(x: 108, y: 41)
    let frame = CGRect(
      x: arena.frame.minX + anchor.x * stage.factor - size.width / 2,
      y: arena.frame.minY + anchor.y * stage.factor - size.height / 2,
      width: size.width, height: size.height)
    if arcadeButton.frame != frame { arcadeButton.setFrame(frame, display: true) }
    arcadeButton.contentView?.setAccessibilityLabel(drag ? "拉动珍珠，松手发射" : action)
    #if !SMOKE
      if !arcadeButton.isVisible { arcadeButton.orderFrontRegardless() }
    #endif
  }
  private func tickArcade() {
    guard state.arcade else { return }
    let now = ProcessInfo.processInfo.systemUptime
    let dt = now - lastFrame
    lastFrame = now
    guard !menuOpen else { return }
    if dt > 2 {
      stage.paused = true
      drawArcade()
      return
    }
    let y = stage.kind == .dive ? arena.mouseLocationOutsideOfEventStream.y / stage.factor : 0
    stage.advance(min(0.06, dt), mouseY: y)
  }
}
