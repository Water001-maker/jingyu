import SwiftUI

// Origins are in the current screen's coordinate system. Leave enough room
// for the whole pet panel, including its bubble, at every stop.
struct RoamRoute {
  let from: CGPoint
  let to: CGPoint
  let limits: CGRect
  let duration: CGFloat
  let waves: CGFloat
  init(from: CGPoint, screen: CGRect, size: CGSize) {
    self.from = from
    let bounds = CGRect(
      origin: screen.origin,
      size: CGSize(
        width: max(0, screen.width - size.width), height: max(0, screen.height - size.height)))
    limits = bounds
    // Prefer the lower edge and occasional trips up the sides. Sample a few
    // stops and choose a medium-length swim to avoid crossing the whole screen.
    let stride = CGFloat.random(in: 240...540)
    var best = CGFloat.infinity
    var target = from
    for _ in 0..<24 {
      let bottom = Int.random(in: 0..<3) != 0
      let p = CGPoint(
        x: bottom
          ? .random(in: bounds.minX...bounds.maxX) : (Bool.random() ? bounds.minX : bounds.maxX),
        y: bounds.minY + CGFloat.random(in: 0...1) * bounds.height * (bottom ? 0.16 : 0.95))
      let cost = abs(hypot(p.x - from.x, p.y - from.y) - stride)
      if cost < best {
        target = p
        best = cost
      }
    }
    to = target
    duration = min(8, max(2.2, hypot(to.x - from.x, to.y - from.y) / 110))
    waves = Bool.random() ? 1 : 2
  }
  func point(at seconds: CGFloat) -> CGPoint {
    let t = max(0, min(1, seconds / duration))
    let u = t * t * (3 - 2 * t)
    let lift = sin(t * .pi) * (29 + 18 * sin(t * .pi * 2 * waves))
    return CGPoint(
      x: min(limits.maxX, max(limits.minX, from.x + (to.x - from.x) * u)),
      y: min(limits.maxY, max(limits.minY, from.y + (to.y - from.y) * u + lift)))
  }
}

extension App {
  var mayRoam: Bool {
    !(chatPanel.isVisible
      && (chat.sending || !chat.draft.isEmpty || chatPanel.frame.contains(NSEvent.mouseLocation)))
      && !anchored && !deck.isVisible && !state.playing && !state.quiet && !state.expanded
      && !state.moving
      && state.resident?.asleep != true && !state.connecting && !window.isVisible
      && returnTask == nil && !menuOpen && !NSWorkspace.shared.isVoiceOverEnabled
      && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
  }

  @objc func toggleRoaming() {
    anchored.toggle()
    UserDefaults.standard.set(anchored, forKey: "fixedPetLocation")
    if anchored { stopSwim(restore: true) } else { nextRoam = Date() }
  }

  func roam(on screen: NSScreen) {
    guard mayRoam, swim == nil else { return }
    let route = RoamRoute(
      from: panel.frame.origin, screen: screen.visibleFrame, size: panel.frame.size)
    let began = ProcessInfo.processInfo.systemUptime
    swim = Task { [weak self] in
      guard let self else { return }
      defer {
        if !Task.isCancelled {
          self.swim = nil
          self.nextRoam = Date().addingTimeInterval(Double.random(in: 12...24))
        }
      }
      while !Task.isCancelled && self.mayRoam {
        let elapsed = ProcessInfo.processInfo.systemUptime - began
        let before = self.panel.frame.origin
        self.panel.setFrameOrigin(route.point(at: elapsed))
        self.state.motor.track(from: before, to: self.panel.frame.origin)
        if elapsed >= route.duration {
          if Bool.random() { self.state.spout() }
          break
        }
        try? await Task.sleep(for: .milliseconds(25))
      }
    }
  }
}

// Only animate droplets during the short burst.
struct WaterSpout: View {
  let start: Date
  let illustrated: Bool
  var body: some View {
    TimelineView(.animation(minimumInterval: 1 / 30)) { timeline in
      Canvas { ctx, size in
        for i in 0..<11 {
          let t = timeline.date.timeIntervalSince(start) - Double(i) * 0.017
          if t < 0 || t > 0.82 { continue }
          let vx = CGFloat(i % 2 == 0 ? -1 : 1) * CGFloat(22 + i * 5)
          let vy = CGFloat(212 + (i % 4) * 22)
          let x = size.width / 2 + vx * t
          let y = size.height - vy * t + 345 * t * t
          let w: CGFloat = i % 3 == 0 ? 6 : 4
          ctx.opacity = min(1, max(0, (0.82 - t) * 5))
          let dot = CGRect(x: x.rounded(), y: y.rounded(), width: w, height: w + 2)
          if illustrated {
            let bubble = Path(ellipseIn: dot)
            ctx.fill(bubble, with: .color(.cyan.opacity(0.8)))
            ctx.stroke(bubble, with: .color(.white.opacity(0.95)), lineWidth: 1)
            ctx.fill(
              Path(ellipseIn: CGRect(x: x + 1, y: y + 1, width: 2, height: 2)), with: .color(.white)
            )
            continue
          }
          ctx.fill(Path(dot), with: .color(Color(red: 0.04, green: 0.62, blue: 0.82)))
          ctx.fill(Path(dot.insetBy(dx: 1, dy: 1)), with: .color(.mint))
          ctx.fill(
            Path(CGRect(origin: dot.origin, size: CGSize(width: 2, height: 2))),
            with: .color(.white))
        }
      }
    }.frame(width: 146, height: 72).allowsHitTesting(false)
  }
}
