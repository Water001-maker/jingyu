import AppKit

// All positions are desktop points, including on Retina and secondary displays.
// Only the on-screen whale and the ball have windows. The desktop is untouched.
struct Fetch {
  enum Turn { case serving, waiting, held, chasing, celebrating }
  static let goal = 6
  let area: CGRect
  let reduced: Bool
  private(set) var whale: CGPoint
  private(set) var ball: CGPoint
  private(set) var turn: Turn = .serving
  private(set) var catches = 0
  private(set) var facing: CGFloat
  private(set) var time: CGFloat = 0
  private(set) var spin: CGFloat = 0
  private(set) var velocity = CGPoint.zero
  private var swimSpeed = CGPoint.zero
  private var lastThrow: CGFloat = 0
  private let gravity: CGFloat = 1020
  var expired: Bool {
    (turn == .waiting && time > 45) || (turn == .celebrating && time > 9)
      || (turn == .held && time > 120)
  }
  var catchable: Bool { turn == .serving || turn == .waiting }
  var bottom: CGFloat { area.minY + 40 }
  var top: CGFloat { area.maxY - 40 }
  var badge: String {
    switch turn {
    case .serving: return catches == 0 ? "我先发球，接好！" : ["接到了！", "再来一球！", "嘿，看这边！"][catches % 3]
    case .waiting: return "点球，或拖起来扔给我"
    case .held: return "往哪儿扔？我准备好了"
    case .chasing: return "让我来！"
    case .celebrating: return "六球全接住啦！"
    }
  }
  init(area: CGRect, whale: CGPoint, reduced: Bool = false) {
    self.area = area
    self.reduced = reduced
    self.whale = whale
    self.facing = whale.x < area.midX ? 1 : -1
    self.ball = whale
    serve()
  }
  private func bound(_ x: CGFloat) -> CGFloat { min(area.maxX - 52, max(area.minX + 52, x)) }
  private mutating func serve() {
    time = 0
    turn = .serving
    let distance = min(area.width * 0.39, reduced ? 210 : 370 + CGFloat(catches % 3) * 52)
    if whale.x + facing * distance > area.maxX - 48 || whale.x + facing * distance < area.minX + 48
    {
      facing = whale.x < area.midX ? 1 : -1
    }
    let targetX = bound(whale.x + facing * distance)
    ball = CGPoint(x: bound(whale.x + facing * 48), y: min(top, whale.y + 39))
    let vy = min(reduced ? 220 : 410, sqrt(max(0, 2 * gravity * (top - ball.y))))
    let duration = (vy + sqrt(vy * vy + 2 * gravity * (ball.y - bottom))) / gravity
    velocity = CGPoint(x: (targetX - ball.x) / max(0.1, duration), y: vy)
  }
  mutating func grab() {
    guard catchable else { return }
    turn = .held
    time = 0
    velocity = .zero
  }
  mutating func drag(to p: CGPoint) {
    guard turn == .held else { return }
    ball = CGPoint(x: bound(p.x), y: min(top, max(bottom, p.y)))
    time = 0
  }
  mutating func release(flick: CGPoint?) {
    guard turn == .held else { return }
    turn = .chasing
    time = 0
    lastThrow = ball.x
    if let flick {
      let limit: CGFloat = reduced ? 480 : 1180
      let scale = min(1, limit / max(1, hypot(flick.x, flick.y)))
      velocity = CGPoint(x: flick.x * scale, y: flick.y * scale)
    } else {
      // A tap is a gentle guided pass. Alternate shorter and longer catches.
      let dx = whale.x - ball.x
      let seconds: CGFloat = min(1.35, max(0.72, abs(dx) / 650))
      let target = whale.x - (dx > 0 ? 1 : -1) * min(165, abs(dx) * 0.4)
      velocity.x = (target - ball.x) / seconds
      velocity.y = (bottom + 59 - ball.y) / seconds + gravity * seconds / 2
    }
  }
  mutating func advance(_ seconds: CGFloat) {
    var left = seconds
    while left > 0 {
      let dt = min(left, 1 / 120)
      step(dt)
      left -= dt
    }
  }
  private mutating func step(_ dt: CGFloat) {
    time += dt
    if turn == .serving || turn == .chasing {
      ball.x += velocity.x * dt
      ball.y += velocity.y * dt - gravity * dt * dt / 2
      velocity.y -= gravity * dt
      if ball.x != bound(ball.x) {
        ball.x = bound(ball.x)
        velocity.x *= -0.72
      }
      if ball.y > top {
        ball.y = top
        velocity.y = -abs(velocity.y) * 0.55
      }
      if ball.y <= bottom {
        ball.y = bottom
        if turn == .serving {
          // Rest within reach; a return never requires a perfectly timed click.
          turn = .waiting
          time = 0
          velocity = .zero
        } else {
          velocity.y = abs(velocity.y) * 0.53
          velocity.x *= 0.73
          if velocity.y < 48 { velocity.y = 0 }
        }
      }
      if !reduced { spin -= velocity.x * dt / 39 }
    }
    if turn == .waiting {
      ball.y =
        bottom + (reduced ? 0 : abs(sin(time * 9)) * exp(-time * 4) * 36)
    }
    let chasing = turn == .chasing
    let following = chasing || turn == .held
    let dx = ball.x - whale.x
    if following && abs(dx) > 24 { facing = dx > 0 ? 1 : -1 }
    let target = bound(ball.x + (chasing ? velocity.x * 0.14 : 0))
    let tx =
      following
      ? min(area.maxX - 104, max(area.minX + 104, target - facing * (chasing ? 21 : 76))) : whale.x
    let leap =
      chasing && abs(dx) < 135 && velocity.y < 0 ? min(100, max(0, ball.y - bottom - 55)) : 0
    let cheer =
      turn == .celebrating && !reduced ? abs(sin(time * 7)) * 55 * max(0, 1 - time / 2) : 0
    // Track a raised ball in both axes, leaving room for the grip and badge.
    let raised = turn == .held ? max(0, ball.y - area.minY - 120) : 0
    let ty = min(area.maxY - 170, area.minY + 68 + (reduced ? 0 : max(raised, leap) + cheer))
    let speed: CGFloat = (chasing ? 810 : 430) * (reduced ? 0.65 : 1)
    func move(_ d: CGFloat, _ v: CGFloat) -> CGFloat {
      let goal = min(speed, max(-speed, d * 8))
      return v + (goal - v) * (1 - exp(-dt * 14))
    }
    swimSpeed.x = move(tx - whale.x, swimSpeed.x)
    swimSpeed.y = move(ty - whale.y, swimSpeed.y)
    whale.x = min(area.maxX - 104, max(area.minX + 104, whale.x + swimSpeed.x * dt))
    whale.y = min(area.maxY - 170, max(area.minY + 58, whale.y + swimSpeed.y * dt))
    if chasing && velocity.y <= 0 && abs(dx) < 60 && abs(ball.y - whale.y) < 55 {
      catches += 1
      facing = lastThrow >= whale.x ? 1 : -1
      if catches == Self.goal {
        turn = .celebrating
        time = 0
        velocity = .zero
      } else {
        serve()
      }
    }
  }
}

// This tiny view owns the drag from mouseDown to mouseUp, even when the
// pointer moves outside its frame. No global event tap or capture surface.
@MainActor
final class BallView: NSView {
  var begin: () -> Void = {}
  var pull: (CGPoint) -> Void = { _ in }
  var toss: (CGPoint?) -> Void = { _ in }
  var spin: CGFloat = 0
  var held = false
  private var start = CGPoint.zero
  private var offset = CGPoint.zero
  private var moved = false
  private var samples: [(point: CGPoint, time: TimeInterval)] = []
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
  override func resetCursorRects() { addCursorRect(bounds, cursor: held ? .closedHand : .openHand) }
  override func mouseDown(with event: NSEvent) {
    guard let window else { return }
    start = window.convertPoint(toScreen: event.locationInWindow)
    offset = CGPoint(x: window.frame.midX - start.x, y: window.frame.midY - start.y)
    moved = false
    samples = [(start, event.timestamp)]
    begin()
  }
  override func mouseDragged(with event: NSEvent) {
    guard let window else { return }
    let p = window.convertPoint(toScreen: event.locationInWindow)
    if hypot(p.x - start.x, p.y - start.y) > 4 { moved = true }
    guard moved else { return }
    samples.append((p, event.timestamp))
    samples.removeAll { event.timestamp - $0.time > 0.085 }
    pull(CGPoint(x: p.x + offset.x, y: p.y + offset.y))
  }
  override func mouseUp(with event: NSEvent) {
    guard let window, let sample = samples.first else { return }
    let p = window.convertPoint(toScreen: event.locationInWindow)
    let dt = event.timestamp - sample.time
    let speed =
      dt > 0.003 && dt <= 0.16
      ? CGPoint(x: (p.x - sample.point.x) / dt, y: (p.y - sample.point.y) / dt) : .zero
    toss(moved ? speed : nil)
    samples.removeAll()
  }
  override func draw(_ dirtyRect: NSRect) {
    guard let c = NSGraphicsContext.current?.cgContext else { return }
    c.translateBy(x: bounds.midX, y: bounds.midY)
    c.setShouldAntialias(false)
    let radius: CGFloat = held ? 3.3 : 3
    c.scaleBy(x: radius, y: radius)
    let palette: [NSColor] = [
      .init(srgbRed: 0.10, green: 0.21, blue: 0.37, alpha: 1), .white,
      .init(srgbRed: 1, green: 0.32, blue: 0.28, alpha: 1),
      .init(srgbRed: 1, green: 0.78, blue: 0.18, alpha: 1),
      .init(srgbRed: 0.25, green: 0.85, blue: 0.88, alpha: 1),
    ]
    for y in -9...9 {
      for x in -9...9 {
        let d = x * x + y * y
        if d > 86 { continue }
        let a = atan2(CGFloat(y), CGFloat(x)) + spin + sqrt(CGFloat(d)) * 0.065
        let stripe = (Int(floor(a * 3 / .pi)) % 6 + 6) % 6
        let color =
          d > 68
          ? 0
          : d < 4 || ((-5 ... -3).contains(x) && (3...4).contains(y))
            ? 1 : [2, 1, 4, 1, 3, 1][stripe]
        c.setFillColor(palette[color].cgColor)
        c.fill(CGRect(x: CGFloat(x) - 0.5, y: CGFloat(y) - 0.5, width: 1, height: 1))
      }
    }
  }
}

struct GameBadge: Equatable {
  let text: String
  let count: Int
  let offset: CGFloat
}

extension App {
  @objc func playBall() {
    guard let screen = panel.screen ?? NSScreen.main else { return }
    state.finishInvitation()
    stopSwim(restore: true)
    state.deferPlay(hours: 2)
    state.expanded = false
    if startPoint == nil { startPoint = panel.frame.origin }
    let center = CGPoint(x: panel.frame.midX, y: panel.frame.minY + 58)
    fetch = Fetch(
      area: screen.visibleFrame, whale: center,
      reduced: NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)
    ballView.begin = { [weak self] in
      self?.fetch?.grab()
      self?.drawTurn()
    }
    ballView.pull = { [weak self] p in
      self?.fetch?.drag(to: p)
      self?.drawTurn()
    }
    ballView.toss = { [weak self] v in
      self?.fetch?.release(flick: v)
      self?.drawTurn()
    }
    ballPanel.showMenu = state.menu
    #if !SMOKE
      panel.orderFrontRegardless()
      ballPanel.orderFrontRegardless()
    #endif
    drawTurn()
    clock?.invalidate()
    lastFrame = ProcessInfo.processInfo.systemUptime
    let timer = Timer(timeInterval: 1.0 / 60, repeats: true) { [weak self] _ in
      MainActor.assumeIsolated { self?.tickBall() }
    }
    clock = timer
    RunLoop.main.add(timer, forMode: .common)
  }
  func tickBall() {
    let now = ProcessInfo.processInfo.systemUptime
    let elapsed = now - lastFrame
    lastFrame = now
    if elapsed > 3 {
      endBall()
      return
    }
    if menuOpen { return }
    if fetch?.turn == .waiting, (fetch?.time ?? 0) > 2 {
      if elapsed < 0.10 {
        lastFrame = now - elapsed
        return
      }
      fetch?.advance(elapsed)
    } else {
      fetch?.advance(min(0.06, elapsed))
    }
    if fetch?.expired == true { endBall() } else { drawTurn() }
  }
  func drawTurn() {
    guard let f = fetch else { return }
    let left = f.whale.x - panel.frame.width / 2
    let petOrigin = CGPoint(x: left.rounded(), y: (f.whale.y - 58).rounded())
    state.motor.track(from: panel.frame.origin, to: petOrigin, lookRight: f.facing > 0)
    if panel.frame.origin != petOrigin { panel.setFrameOrigin(petOrigin) }
    let shift = max(f.area.minX + 109 - f.whale.x, min(0, f.area.maxX - 109 - f.whale.x))
    let badge = GameBadge(
      text: f.badge, count: f.catches, offset: shift.rounded())
    if state.game != badge { state.game = badge }
    if f.turn == .celebrating {
      if ballPanel.isVisible { ballPanel.orderOut(nil) }
      return
    }
    let held = f.turn == .held
    if held != ballView.held {
      ballView.held = held
      ballView.needsDisplay = true
      ballPanel.invalidateCursorRects(for: ballView)
    }
    let newOrigin = CGPoint(x: (f.ball.x - 34).rounded(), y: (f.ball.y - 34).rounded())
    if newOrigin != ballPanel.frame.origin { ballPanel.setFrameOrigin(newOrigin) }
    if ballView.spin != f.spin {
      ballView.spin = f.spin
      ballView.needsDisplay = true
    }
  }
  @objc func endBall() {
    guard fetch != nil else { return }
    clock?.invalidate()
    clock = nil
    fetch = nil
    state.game = nil
    ballPanel.orderOut(nil)
    if let startPoint { panel.setFrameOrigin(startPoint) }
    startPoint = nil
    if let screen = panel.screen ?? NSScreen.main { position(panel.frame.origin, screen: screen) }
    nextPeek = Date().addingTimeInterval(240)
  }
}
