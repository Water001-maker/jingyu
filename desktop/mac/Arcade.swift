import AppKit

// The original pet panel floats above this small stage. It keeps the selected
// avatar, swim motor and home position throughout the games.
@MainActor
final class ArcadeView: NSView {
  var kind: ArcadeKind = .sling
  var sling = FishShot()
  var baseball = TideBall()
  var dive = CoralSwim()
  var run = CrabRun()
  var rain = StarRain()
  var shells = ShellHunt()
  var form = PetForm.whale
  var title: String { kind == .sling && form != .whale ? form.name + "弹射" : kind.rawValue }
  var picking: Bool { kind == .shells && shells.phase == .pick && !paused }
  var paused = false
  var reduced = false
  var changed: () -> Void = {}
  var close: () -> Void = {}
  var choose: () -> Void = {}
  override func draw(_ dirtyRect: NSRect) { render() }
  // Keep the physics, drawing and mouse coordinates in the same local space.
  var factor: CGFloat { min(bounds.width / 800, kind == .sling ? 1.06 : 1.32) }
  var offset: CGPoint {
    CGPoint(x: (bounds.width - 800 * factor) / 2, y: kind == .sling ? -49 * factor : 0)
  }
  func screenPoint(_ p: CGPoint) -> CGPoint {
    let origin = window?.frame.origin ?? .zero
    return CGPoint(x: origin.x + offset.x + p.x * factor, y: origin.y + offset.y + p.y * factor)
  }
  var hoveringFish = false
  var showTip = false
  private var tipTask: Task<Void, Never>?
  func hideTip() {
    tipTask?.cancel()
    tipTask = nil
    showTip = false
    hoveringFish = false
    needsDisplay = true
  }
  func welcome() {
    hideTip()
    showTip = true
    tipTask = Task { [weak self] in
      do { try await Task.sleep(for: .seconds(4)) } catch { return }
      self?.hideTip()
    }
  }
  var finished: Bool {
    switch kind {
    case .sling: sling.finished
    case .baseball: baseball.finished
    case .dive: dive.finished
    case .run: run.finished
    case .rain: rain.finished
    case .shells: shells.finished
    }
  }
  var running: Bool {
    guard !paused, !finished else { return false }
    switch kind {
    case .sling:
      return sling.busy || !sling.splashes.isEmpty
        || sling.towers.contains { $0.star && $0.fall > 0 }
    case .baseball: return baseball.phase != .ready
    case .dive: return dive.started

    case .run: return run.started
    case .rain: return rain.started
    case .shells: return shells.running
    }
  }
  var pet: CGPoint {
    switch kind {
    case .sling:
      return sling.position
    case .baseball:
      let kick = baseball.swung && !reduced ? sin(min(1, baseball.time * 3.8) * .pi) : 0
      return CGPoint(x: 87 + kick * 18, y: 139 + kick * 22)
    case .dive: return CGPoint(x: 130, y: dive.y)
    case .run: return CGPoint(x: 130, y: 112 + run.height)
    case .rain: return CGPoint(x: rain.x, y: 106)
    case .shells: return reduced ? CGPoint(x: 127, y: 128) : shells.pet
    }
  }
  func reset(_ mode: ArcadeKind, retry: Bool = false, next: Bool = false) {
    kind = mode
    paused = false
    switch mode {
    case .sling:
      sling = FishShot(
        level: next ? sling.level + 1 : retry ? sling.level : 1, layout: retry ? sling.layout : nil)
      sling.reduced = reduced
    case .baseball: baseball = TideBall()
    case .dive: dive = CoralSwim()
    case .run: run = CrabRun()
    case .rain: rain = StarRain()
    case .shells: shells = ShellHunt()
    }
    changed()
  }
  func advance(_ elapsed: CGFloat, mouseY: CGFloat, mouseX: CGFloat = 400) {
    guard running else { return }
    var left = elapsed * (reduced ? 0.8 : 1)
    while left > 0 {
      let dt = min(left, 1 / 120)
      switch kind {
      case .sling: sling.step(dt)
      case .baseball: baseball.step(dt)
      case .dive: dive.step(dt, target: mouseY)
      case .run: run.step(dt)
      case .rain: rain.step(dt, target: mouseX)
      case .shells: shells.step(dt)
      }
      left -= dt
    }
    changed()
  }
  var action: String? {
    if paused { return "继续" }
    if finished { return kind == .sling ? (sling.won ? "下一关" : "重试本关") : "再来一局" }
    switch kind {
    case .sling: return sling.busy || sling.shots == 0 ? nil : ""
    case .baseball: return baseball.phase == .ready ? "发球" : "挥棒！"
    case .dive: return dive.started ? nil : "开始潜游"
    case .run: return run.started ? (run.jumps == 1 ? "再跳一次" : "跳跃") : "出发"
    case .rain: return rain.started ? nil : "接星星"
    case .shells:
      if picking { return "选贝壳" }
      return shells.phase == .ready ? (shells.round == 1 ? "开始寻宝" : "下一轮") : nil
    }
  }
  var status: String {
    if paused { return "已暂停" }
    switch kind {
    case .sling:
      if finished { return sling.won ? "海星都自由啦！" : "发射次数用完啦" }
      return "第 \(sling.level) 关    海星 \(sling.saved)/\(sling.towers.count)    剩余 \(sling.shots) 次"
    case .baseball:
      return "\(baseball.pitches)/8 球    击中 \(baseball.hits)    全垒打 \(baseball.homers)"
    case .dive:
      return "珍珠 \(dive.count)/10    "
        + (dive.won
          ? "满载而归" : dive.lives == 0 ? "休息一下" : String(repeating: "♥ ", count: dive.lives))
    case .run: return "跨过 \(run.cleared)/12   " + String(repeating: "♥ ", count: run.lives)
    case .rain:
      return "星星 \(rain.score)/12    \(Int(ceil(rain.time))) 秒   "
        + String(repeating: "♥ ", count: rain.hearts)
    case .shells: return "第 \(shells.round)/5 轮    找到 \(shells.correct) 颗"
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
      sling = FishShot(level: sling.level)
      sling.reduced = reduced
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
      case .sling:
        hideTip()
        sling.begin(FishShot.start)
      case .baseball: baseball.tap()
      case .dive: dive.started = true
      case .run: run.tap()
      case .rain:
        hideTip()
        rain.started = true
      case .shells:
        hideTip()
        shells.start()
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
  var hoverX: CGFloat = -1
  private var tracking: NSTrackingArea?
  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    if let tracking { removeTrackingArea(tracking) }
    let area = NSTrackingArea(
      rect: .zero, options: [.mouseEnteredAndExited, .mouseMoved, .activeAlways, .inVisibleRect],
      owner: self)
    addTrackingArea(area)
    tracking = area
  }
  private func hover(_ x: CGFloat) {
    hoverX = x
    needsDisplay = true
    if !isBar, let stage, stage.kind == .sling {
      stage.hoveringFish = x >= 0 && stage.action == ""
      stage.needsDisplay = true
    }
  }
  override func mouseEntered(with event: NSEvent) { hover(event.locationInWindow.x) }
  override func mouseMoved(with event: NSEvent) { hover(event.locationInWindow.x) }
  override func mouseExited(with event: NSEvent) { hover(-1) }
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
  override func resetCursorRects() { addCursorRect(bounds, cursor: .pointingHand) }
  override func draw(_ dirtyRect: NSRect) {
    guard let stage else { return }
    drawControl(stage, bar: isBar, hover: hoverX)
  }
  override func mouseDown(with event: NSEvent) {
    guard let stage else { return }
    if isBar {
      stage.control(event.locationInWindow.x)
      return
    }
    if stage.picking {
      stage.shells.pick(Int(event.locationInWindow.x * 3 / bounds.width))
      stage.changed()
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
        x: FishShot.start.x + (p.x - start.x) / stage.factor,
        y: FishShot.start.y + (p.y - start.y) / stage.factor))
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
  func populateGames(_ menu: NSMenu) {
    func add(_ name: String, _ action: Selector, _ image: String) {
      let item = menu.addItem(withTitle: name, action: action, keyEquivalent: "")
      item.target = self
      item.image = NSImage(systemSymbolName: image, accessibilityDescription: nil)
    }
    add("横行海岸", #selector(playRun), "hare.fill")
    add("流星拾光", #selector(playRain), "sparkles")
    add("贝壳寻宝", #selector(playShells), "questionmark.diamond.fill")
    add(state.form.name + "弹射", #selector(playSling), "scope")
    add("潮汐棒球", #selector(playBaseball), "baseball.fill")
    add("珊瑚潜游", #selector(playDive), "water.waves")
    add("沙滩接球", #selector(playBall), "volleyball.fill")
  }
  func addGames(to menu: NSMenu) {
    let quick = menu.addItem(withTitle: "快速开始", action: nil, keyEquivalent: "")
    let games = NSMenu()
    populateGames(games)
    quick.image = NSImage(systemSymbolName: "play.circle", accessibilityDescription: nil)
    quick.submenu = games
  }
  func chooseGame() {
    if !state.playing {
      showDeck()
      return
    }
    let menu = NSMenu()
    populateGames(menu)
    menuOpen = true
    defer { menuOpen = false }
    menu.popUp(positioning: nil, at: NSEvent.mouseLocation, in: nil)
  }
  @objc func playRun() { openArcade(.run) }
  @objc func playRain() { openArcade(.rain) }
  @objc func playShells() { openArcade(.shells) }
  @objc func playSling() { openArcade(.sling) }
  @objc func playBaseball() { openArcade(.baseball) }
  @objc func playDive() { openArcade(.dive) }
  func openArcade(_ kind: ArcadeKind) {
    closeChat()
    hideDeck()
    stage.form = state.form
    let origin = panel.frame.origin
    let originalScale = state.fishScale
    if state.arcade {
      clock?.invalidate()
      clock = nil
      displayedStatus = ""
      arcadeButton.orderOut(nil)
      beginArrival(from: origin, scale: originalScale)
      stage.welcome()
      stage.reset(kind)
      return
    }
    endBall()
    stopSwim(restore: true)
    guard let screen = panel.screen ?? NSScreen.main else { return }
    state.endComment()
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
    beginArrival(from: origin, scale: originalScale)
    #if !SMOKE
      arena.orderFrontRegardless()
      arcadeBar.orderFrontRegardless()
      panel.orderFrontRegardless()
    #endif
    stage.welcome()
    stage.reset(kind)
  }
  func drawArcade() {
    guard state.arcade else { return }
    let running = stage.kind == .run && stage.running && stage.run.height == 0
    if state.running != running { state.running = running }
    let pos = stage.screenPoint(stage.pet)
    let destination = CGPoint(
      x: (pos.x - panel.frame.width / 2).rounded(),
      y: (pos.y - 58).rounded())
    let sling = stage.kind == .sling
    let small = stage.kind == .run || stage.kind == .shells || stage.kind == .rain
    let size: CGFloat = sling ? 0.41 * stage.factor : small ? 0.75 * stage.factor : 1
    movePlayer(
      to: destination, scale: size,
      lookRight: (sling && stage.sling.busy) || stage.kind == .rain
        || stage.kind == .shells && stage.shells.running ? nil : true)
    stage.needsDisplay = true
    let status =
      stage.kind.rawValue + stage.status + (arrival != nil ? "enter" : (stage.action ?? "-"))
    if status != displayedStatus {
      displayedStatus = status
      arcadeBar.contentView?.needsDisplay = true
      arcadeButton.contentView?.needsDisplay = true
      positionAction()
    }
    let active = stage.running || arrival != nil
    if active && clock == nil {
      lastFrame = ProcessInfo.processInfo.systemUptime
      let timer = Timer(timeInterval: 1 / 60, repeats: true) { [weak self] _ in
        MainActor.assumeIsolated { self?.tickArcade() }
      }
      clock = timer
      RunLoop.main.add(timer, forMode: .common)
    } else if !active {
      clock?.invalidate()
      clock = nil
    }
  }
  private func positionAction() {
    guard arrival == nil, let action = stage.action else {
      arcadeButton.orderOut(nil)
      return
    }
    let drag = action.isEmpty
    var size = drag ? CGSize(width: 62, height: 52) : CGSize(width: 112, height: 42)
    var location = CGPoint(x: 108, y: 41)
    switch stage.kind {
    case .sling: location = drag ? FishShot.start : CGPoint(x: 400, y: 104)
    case .shells:
      location = CGPoint(x: 400, y: 54)
      if stage.picking { size.width = (366 * stage.factor).rounded() }
    case .rain: location = CGPoint(x: 400, y: 39)
    default: break
    }
    let anchor = stage.screenPoint(location)
    let frame = CGRect(
      x: anchor.x - size.width / 2,
      y: anchor.y - size.height / 2,
      width: size.width, height: size.height)
    if arcadeButton.frame != frame { arcadeButton.setFrame(frame, display: true) }
    arcadeButton.contentView?.setAccessibilityLabel(
      drag ? "拉动" + stage.form.name + "，松手发射" : action)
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
    if arrival != nil {
      drawArcade()
      return
    }
    if dt > 2 {
      stage.paused = true
      drawArcade()
      return
    }
    let p =
      stage.kind == .dive || stage.kind == .rain ? arena.mouseLocationOutsideOfEventStream : .zero
    stage.advance(
      min(0.06, dt), mouseY: p.y / stage.factor, mouseX: (p.x - stage.offset.x) / stage.factor)
  }
}
