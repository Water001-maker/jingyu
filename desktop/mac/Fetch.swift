import AppKit

// Screen points, positive Y up. Only the pointer steers the whale.
struct Fetch {
  enum Turn { case ready, flying, missed, celebrating }
  static let goal = 6
  let area: CGRect
  let reduced: Bool
  private(set) var whale: CGPoint
  private(set) var ball: CGPoint
  private(set) var turn: Turn = .ready
  private(set) var catches = 0
  private(set) var time: CGFloat = 0
  private(set) var spin: CGFloat = 0
  private(set) var velocity = CGPoint.zero
  private(set) var paused = false
  private var idle: CGFloat = 0
  private var lastPointer: CGPoint?
  private var side: CGFloat
  private var bottom: CGFloat { area.minY + 30 }
  private var top: CGFloat { area.maxY - 100 }
  private var fallTime: CGFloat { reduced ? 2.2 : max(1.22, 1.62 - CGFloat(catches) * 0.08) }
  private var gravity: CGFloat { 2 * (top - bottom) / (fallTime * fallTime) }
  var expired: Bool { idle > 45 }
  var badge: String {
    if paused { return "休息一下" }
    switch turn {
    case .ready: return "移动鼠标，带我接球"
    case .missed: return "差一点！再来"
    case .flying:
      if catches == 0 { return "移到球下方接住它" }
      return time < 0.7 ? "接住啦！" : "再接一球"
    case .celebrating: return "六球接满啦！"
    }
  }

  init(area: CGRect, whale: CGPoint, reduced: Bool = false) {
    self.area = area
    self.reduced = reduced
    self.whale = whale
    self.side = whale.x < area.midX ? 1 : -1
    self.ball = whale
    prepare()
  }
  private mutating func prepare() {
    turn = .ready
    time = 0
    ball = CGPoint(x: area.midX + side * min(area.width * 0.26, 440), y: top)
    velocity = .zero
  }
  mutating func togglePause() {
    guard turn != .celebrating else { return }
    paused.toggle()
    idle = 0
  }
  mutating func advance(_ seconds: CGFloat, pointer: CGPoint) {
    guard !paused else { return }
    if lastPointer != pointer {
      lastPointer = pointer
      idle = 0
    }
    let aim = CGPoint(
      x: min(area.maxX - 65, max(area.minX + 65, pointer.x)),
      y: min(top - 120, max(area.minY + 58, pointer.y - 42)))
    var left = seconds
    while left > 0 && !expired && turn != .celebrating {
      let dt = min(left, 1 / 120)
      step(dt, aim: aim)
      left -= dt
    }
  }
  private mutating func step(_ dt: CGFloat, aim: CGPoint) {
    time += dt
    idle += dt
    let blend = 1 - exp(-dt * 26)
    whale.x += (aim.x - whale.x) * blend
    whale.y += (aim.y - whale.y) * blend
    switch turn {
    case .ready:
      guard time >= (catches == 0 ? 1 : 0.55) else { return }
      turn = .flying
      time = 0
      velocity.x = -side * min(250, area.width * 0.17) / fallTime
    case .missed:
      if time >= 0.8 {
        side = -side
        prepare()
      }
    case .celebrating: break
    case .flying:
      ball.x += velocity.x * dt
      ball.y += velocity.y * dt - gravity * dt * dt / 2
      velocity.y -= gravity * dt
      if ball.x < area.minX + 54 || ball.x > area.maxX - 54 {
        ball.x = min(area.maxX - 54, max(area.minX + 54, ball.x))
        velocity.x *= -1
      }
      if !reduced { spin -= velocity.x * dt / 39 }
      // Only the descending ball can touch the whale's upper surface.
      let dx = abs(ball.x - whale.x)
      let dy = ball.y - whale.y
      if velocity.y <= 0 && dy >= 0 && dx < 68 && dy < 58 - 0.005 * dx * dx {
        catches += 1
        time = 0
        if catches == Self.goal {
          turn = .celebrating
          velocity = .zero
        } else {
          // Send it back up towards the open side of the screen.
          side = ball.x < area.midX ? 1 : -1
          let rise = sqrt(2 * gravity * max(0, top - ball.y))
          let travel = min(460, area.width * (0.27 + CGFloat(catches % 3) * 0.04))
          velocity = CGPoint(x: side * travel / (rise / gravity + fallTime), y: rise)
        }
      } else if ball.y <= bottom {
        ball.y = bottom
        velocity = .zero
        turn = .missed
        time = 0
      }
    }
  }
}

@MainActor
final class BallView: NSView {
  var spin: CGFloat = 0
  override func draw(_ dirtyRect: NSRect) {
    guard let c = NSGraphicsContext.current?.cgContext else { return }
    c.translateBy(x: bounds.midX, y: bounds.midY)
    c.setShouldAntialias(false)
    c.scaleBy(x: 3, y: 3)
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
  let paused: Bool
}

extension App {
  @objc func playBall() {
    closeChat()
    hideDeck()
    let origin = panel.frame.origin
    let originalScale = state.fishScale
    if state.arcade { endBall() }
    guard let screen = panel.screen ?? NSScreen.main else { return }
    // Replaying during the glide keeps the original home and starts here.
    returnTask?.cancel()
    returnTask = nil
    replayTimeout?.cancel()
    replayTimeout = nil
    state.endComment()
    state.finishInvitation()
    stopSwim(restore: true)
    state.deferPlay(hours: 2)
    state.expanded = false
    if startPoint == nil { startPoint = panel.frame.origin }
    let center = CGPoint(x: panel.frame.midX, y: panel.frame.minY + 58)
    fetch = Fetch(
      area: screen.visibleFrame, whale: center,
      reduced: NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)
    panel.ignoresMouseEvents = true
    scorePanel.setFrameOrigin(
      CGPoint(
        x: screen.visibleFrame.midX - scorePanel.frame.width / 2,
        y: screen.visibleFrame.maxY - scorePanel.frame.height - 6))
    beginArrival(from: origin, scale: originalScale)
    #if !SMOKE
      panel.orderFrontRegardless()
      ballPanel.orderFrontRegardless()
      scorePanel.orderFrontRegardless()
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
    guard !menuOpen, fetch?.paused == false else { return }
    fetch?.advance(min(0.06, elapsed), pointer: NSEvent.mouseLocation)
    if fetch?.expired == true { closeBall() } else { drawTurn() }
  }
  func pauseBall() {
    guard var game = fetch, game.turn != .celebrating else { return }
    stopArrival()
    game.togglePause()
    fetch = game
    lastFrame = ProcessInfo.processInfo.systemUptime
    clock?.fireDate = game.paused ? .distantFuture : Date()
    drawTurn()
  }
  func drawTurn() {
    guard let f = fetch else { return }
    let left = f.whale.x - panel.frame.width / 2
    let petOrigin = CGPoint(x: left.rounded(), y: (f.whale.y - 58).rounded())
    movePlayer(to: petOrigin, scale: 1, lookRight: nil)
    let badge = GameBadge(text: f.badge, count: f.catches, paused: f.paused)
    if state.game != badge { state.game = badge }
    if f.turn == .celebrating {
      finishRound(animated: true, won: true)
      return
    }
    let newOrigin = CGPoint(x: (f.ball.x - 34).rounded(), y: (f.ball.y - 34).rounded())
    if newOrigin != ballPanel.frame.origin { ballPanel.setFrameOrigin(newOrigin) }
    if ballView.spin != f.spin {
      ballView.spin = f.spin
      ballView.needsDisplay = true
    }
  }
  // A result is just a replay button. It must never keep the game loop or
  // mouse tracking alive, or delay ordinary pet interactions.
  private func dismissScore() {
    replayTimeout?.cancel()
    replayTimeout = nil
    if state.game != nil { state.game = nil }
    if scorePanel.isVisible { scorePanel.orderOut(nil) }
  }

  @objc func closeBall() {
    guard fetch != nil || state.arcade else {
      dismissScore()
      return
    }
    finishRound(animated: true, won: false)
  }

  // Account changes, display changes, sleep and termination need a synchronous reset.
  @objc func endBall() {
    guard state.arcade || fetch != nil || startPoint != nil || state.game != nil else { return }
    finishRound(animated: false, won: false)
  }

  private func finishRound(animated: Bool, won: Bool) {
    if animated && !state.quiet && talk.snoozedUntil <= Date() {
      if won {
        talk.conversation.afterGame(Remark("六个球都接住了！刚刚配合得真好。", "击掌", "啪！下一局我也接得住。"))
      } else if state.arcade, let line = stage.roundRemark {
        talk.conversation.afterGame(line)
      }
    }
    clock?.invalidate()
    clock = nil
    fetch = nil
    stopArrival()
    state.fishScale = 1
    state.running = false
    if state.arcade {
      stage.hideTip()
      arcadeBar.orderOut(nil)
      arcadeButton.orderOut(nil)
      displayedStatus = ""
      arena.orderOut(nil)
      state.arcade = false
    }
    if ballPanel.isVisible { ballPanel.orderOut(nil) }
    panel.ignoresMouseEvents = false
    nextPeek = Date().addingTimeInterval(240)
    nextRoam = Date().addingTimeInterval(16)
    if won {
      replayTimeout = Task { [weak self] in
        do { try await Task.sleep(for: .seconds(4)) } catch { return }
        self?.dismissScore()
      }
    } else {
      dismissScore()
    }

    returnTask?.cancel()
    returnTask = nil
    guard let home = startPoint else { return }
    let from = panel.frame.origin
    let dx = home.x - from.x
    let dy = home.y - from.y
    let distance = hypot(dx, dy)
    guard animated, distance > 3, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else {
      startPoint = nil
      if let screen = panel.screen ?? NSScreen.main { position(home, screen: screen) }
      return
    }

    // Use elapsed time, so a delayed frame cannot prolong the trip.
    let duration = min(0.48, 0.18 + distance / 4000)
    let began = ProcessInfo.processInfo.systemUptime
    returnTask = Task { [weak self] in
      guard let self else { return }
      while !Task.isCancelled {
        let t = min(1, (ProcessInfo.processInfo.systemUptime - began) / duration)
        let ease = t * t * (3 - 2 * t)
        let point =
          t == 1
          ? home
          : CGPoint(
            x: (from.x + dx * ease).rounded(), y: (from.y + dy * ease).rounded())
        let previous = self.panel.frame.origin
        if point != previous {
          self.panel.setFrameOrigin(point)
          self.state.motor.track(from: previous, to: point)
        }
        if t == 1 {
          self.startPoint = nil
          self.returnTask = nil
          return
        }
        try? await Task.sleep(for: .milliseconds(16))
      }
    }
  }
}
