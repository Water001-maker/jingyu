import AppKit

// Cursor samples are already available for click-through. Keep them in panel
// coordinates, where +y means up. Never move the panel to chase the cursor.
struct PointerPeek {
  private var last: CGPoint?
  private var screenPoint: CGPoint?
  mutating func pointerMoved(to point: CGPoint) -> Bool {
    if let p = screenPoint, hypot(point.x - p.x, point.y - p.y) < 2 { return false }
    screenPoint = point
    return true
  }
  private var moved = -Double.infinity
  private var facing: Bool?
  private(set) var nearUntil = -Double.infinity

  struct Aim {
    var direction = CGPoint.zero
    var right: Bool?
  }

  mutating func sample(_ delta: CGPoint?, now: TimeInterval) -> Aim {
    guard let delta else {
      last = nil
      facing = nil
      nearUntil = -.infinity
      return Aim()
    }
    let distance = hypot(delta.x, delta.y)
    if last.map({ hypot($0.x - delta.x, $0.y - delta.y) >= 2 }) ?? true {
      moved = now
      last = delta
      if distance < 185 { nearUntil = now + 2.6 }
    }
    // A soft centre and a wider dead band directly above the pet avoid
    // rapidly flipping left/right when the cursor passes over its head.
    if now - moved >= 2.4 { return Aim() }
    if abs(delta.x) > min(48, 16 + abs(delta.y) * 0.12) {
      facing = delta.x > 0
    }
    let reach = 0.36 + 0.64 / (1 + pow(distance / 480, 2))
    let scale = reach / max(60, distance)
    return Aim(direction: CGPoint(x: delta.x * scale, y: delta.y * scale), right: facing)
  }
}

extension App {
  func watchPointer(_ local: CGPoint) {
    guard !school.speaking else { return }
    let now = ProcessInfo.processInfo.systemUptime
    let delta = CGPoint(x: local.x - panel.frame.width / 2, y: local.y - 62)
    // Compare in screen space so the moving panel itself cannot keep
    // interrupting its own stroll when the pointer is parked nearby.
    let moved = pointerPeek.pointerMoved(to: panel.convertPoint(toScreen: local))
    // A corner peek has its own return point and must not stop off-screen.
    if moved, swim != nil, restingPoint == nil, hypot(delta.x, delta.y) < 132 {
      stopSwim(restore: false)
      nextRoam = Date().addingTimeInterval(6)
    }
    let allowed =
      !state.quiet && !state.playing && !state.moving && state.resident?.asleep != true
      && !menuOpen && !deck.isVisible && swim == nil && returnTask == nil
      && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
      && !NSWorkspace.shared.isVoiceOverEnabled
    if let clip = state.clip {
      let t = clip.progress
      if allowed && allowsPastime && !state.expanded && t < 1
        && !(moved && hypot(delta.x, delta.y) < 132)
      {
        let direction = clip.aim(at: t)
        let facing: Bool?
        switch clip.act {
        case .bubbles: facing = false
        case .star: facing = t > 0.54
        default: facing = nil
        }
        state.motor.watch(.init(direction: direction, right: facing))
        return
      }
      state.clip = nil
    }
    if allowed, let glance = talk.glance, Date() < talk.glanceUntil, !moved {
      let distance = max(1, hypot(glance.x, glance.y))
      state.motor.watch(
        .init(
          direction: CGPoint(x: glance.x / distance * 0.78, y: glance.y / distance * 0.78),
          right: glance.x > 0))
    } else {
      state.motor.watch(pointerPeek.sample(allowed ? delta : nil, now: now))
    }
  }
}
