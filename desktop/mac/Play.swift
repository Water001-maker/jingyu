import AppKit

extension App {
  // Roaming only needs the pet panel coordinates. No window list, accessibility
  // permissions or screen content is read. Only a corner peek has a return point.
  func stopSwim(restore: Bool) {
    swim?.cancel()
    swim = nil
    if restore, let origin = restingPoint { panel.setFrameOrigin(origin) }
    restingPoint = nil
  }

  func goPeek() {
    guard !anchored, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion, canWander,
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
      let distance = Double(hypot(corner.x - start.x, corner.y - start.y))
      let travel = max(1.2, min(3.4, distance / 340))
      let began = ProcessInfo.processInfo.systemUptime
      while !Task.isCancelled && self.canWander {
        let elapsed = ProcessInfo.processInfo.systemUptime - began
        let returning = elapsed > travel + 2.5
        let t = returning ? 1 - (elapsed - travel - 2.5) / travel : min(elapsed / travel, 1)
        if t <= 0 && returning { break }
        let s = t * t * (3 - 2 * t)
        let bob = sin(elapsed * 5) * 6 * s
        let before = self.panel.frame.origin
        self.panel.setFrameOrigin(
          NSPoint(
            x: start.x + (corner.x - start.x) * s, y: start.y + (corner.y - start.y) * s + bob))
        self.state.motor.track(
          from: before, to: self.panel.frame.origin, lookRight: s > 0.98 ? left : nil)
        try? await Task.sleep(for: .milliseconds(33))
      }
    }
  }
  var canWander: Bool {
    !chatPanel.isVisible && state.available && !deck.isVisible && panel.isVisible
      && !window.isVisible && fetch == nil
      && !menuOpen
      && !NSWorkspace.shared.isVoiceOverEnabled
  }
  func activityTick() {
    guard !school.speaking, panel.isVisible, swim == nil, returnTask == nil, state.clip == nil else { return }
    let now = Date()
    considerTalking(now: now)
    guard talk.job == nil && state.remark == nil else { return }
    if canWander && talk.snoozedUntil <= now && state.offer(at: now) {
      nextPeek = now.addingTimeInterval(480)
    } else if ProcessInfo.processInfo.systemUptime < pointerPeek.nearUntil {
      return
    } else if canWander && !anchored && now >= nextPeek {
      nextPeek = now.addingTimeInterval(Double.random(in: 540...900))
      goPeek()
    } else if mayRoam && now >= nextRoam, let screen = panel.screen {
      roam(on: screen)
    } else {
      considerPastime(now: now)
    }
  }
}
