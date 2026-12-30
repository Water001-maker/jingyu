import AppKit

// Entry shares the game's frame clock. Closing midway never leaves a second
// animator moving the pet or an invisible control above another application.
struct GameArrival {
  let start: CGPoint
  let scale: CGFloat
  let began = ProcessInfo.processInfo.systemUptime
  static let duration = 0.52
  func position(at t: CGFloat, target: CGPoint, ceiling: CGFloat) -> CGPoint {
    let u = t * t * (3 - 2 * t)
    let lift = min(54, max(0, ceiling - max(target.y, start.y)))
    return CGPoint(
      x: start.x + (target.x - start.x) * u,
      y: start.y + (target.y - start.y) * u + lift * sin(.pi * u))
  }
}

extension App {
  func beginArrival(from origin: CGPoint, scale: CGFloat) {
    let reduced = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    arrival = reduced ? nil : GameArrival(start: origin, scale: scale)
    fadeEquipment(reduced ? 1 : 0)
  }

  private func fadeEquipment(_ opacity: CGFloat) {
    for overlay in [arena, arcadeBar, arcadeButton, ballPanel, scorePanel] {
      overlay.alphaValue = opacity
    }
  }

  func stopArrival() {
    arrival = nil
    fadeEquipment(1)
  }

  func movePlayer(to goal: CGPoint, scale: CGFloat, lookRight: Bool?) {
    var destination = goal
    var size = scale
    let before = panel.frame.origin
    let entering = arrival != nil
    if let a = arrival {
      let t = min(1, (ProcessInfo.processInfo.systemUptime - a.began) / GameArrival.duration)
      if t >= 1 {
        stopArrival()
      } else {
        let ceiling = (panel.screen?.visibleFrame.maxY ?? goal.y + 120) - 120
        destination = a.position(at: t, target: goal, ceiling: ceiling)
        size = a.scale + (scale - a.scale) * t * t * (3 - 2 * t)
        fadeEquipment(min(1, t * 1.65))
      }
    }
    if state.fishScale != size { state.fishScale = size }
    let to = CGPoint(x: destination.x.rounded(), y: destination.y.rounded())
    if to != before { panel.setFrameOrigin(to) }
    // Keep facing the target during a pull, but turn with the flight or swim.
    let directional = entering || lookRight == nil
    let dx = directional ? to.x - before.x : 0
    state.motor.track(from: .zero, to: CGPoint(x: dx, y: to.y - before.y), lookRight: lookRight)
  }
}
