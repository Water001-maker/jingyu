import SwiftUI

// AppKit screen coordinates have positive Y upwards. Preserve the last facing
// during vertical strokes, even with small lateral changes from the trackpad.
struct SwimPose {
  private(set) var right = false
  private(set) var pitch: CGFloat = 0
  private(set) var effort: CGFloat = 0
  private(set) var phase: CGFloat = 0
  private(set) var turn: CGFloat = 0
  private(set) var peek = CGPoint.zero
  mutating func easePeek(to target: CGPoint, dt: CGFloat) {
    let amount = 1 - exp(-min(0.08, dt) * (target == .zero ? 12 : 21))
    peek.x += (target.x - peek.x) * amount
    peek.y += (target.y - peek.y) * amount
    if hypot(target.x - peek.x, target.y - peek.y) < 0.006 { peek = target }
  }
  private var vx: CGFloat = 0
  private var vy: CGFloat = 0

  mutating func step(distance: CGPoint, dt: CGFloat, lookRight: Bool?, reduced: Bool) {
    let dt = min(0.08, max(dt, 0.005))
    let blend = 1 - exp(-dt * 23)
    func velocity(_ distance: CGFloat, _ current: CGFloat) -> CGFloat {
      current + (min(1100, max(-1100, distance / dt)) - current) * blend
    }
    vx = velocity(distance.x, vx)
    vy = velocity(distance.y, vy)
    let speed = hypot(vx, vy)
    var next = right
    if abs(vx) > max(18, abs(vy) * 0.24) {
      next = vx > 0
    } else if let lookRight, abs(vx) < 12 {
      next = lookRight
    }
    if right != next {
      right = next
      turn = 1
    }
    if reduced {
      pitch = 0
      effort = 0
      turn = 0
      return
    }
    // Faster swimming shortens the interval between fluke beats. Turn through
    // a slight bank and ease back to horizontal once the stroke ends.
    let power = min(1, speed / 380)
    let slope = atan2(vy, abs(vx) + 75) * 180 / .pi
    let target = max(-38, min(34, slope * 0.61))
    pitch += (target - pitch) * (1 - exp(-dt * 15))
    effort += (power - effort) * (1 - exp(-dt * 12))
    phase = (phase + dt * (6 + 10 * effort)).truncatingRemainder(dividingBy: 2 * .pi)
    turn = max(0, turn - dt * 4.8)
  }
  var settled: Bool { effort < 0.008 && abs(pitch) < 0.2 && turn == 0 && hypot(vx, vy) < 2 }
  mutating func rest() {
    pitch = 0
    effort = 0
    turn = 0
    vx = 0
    vy = 0
  }
}

// Coalesce mouse events and animation steps. No repeating stroke timer at rest.
@MainActor final class SwimMotor: ObservableObject {
  @Published private(set) var pose = SwimPose()
  private var distance = CGPoint.zero
  private var aim = CGPoint.zero
  private var look: Bool?
  private var timer: Timer?
  private var last = 0.0
  func track(from: CGPoint, to: CGPoint, lookRight: Bool? = nil) {
    aim = .zero
    distance.x += to.x - from.x
    distance.y += to.y - from.y
    look = lookRight
    animateIfNeeded()
  }
  func watch(_ target: PointerPeek.Aim) {
    // An inactive cursor must never override facing during play or movement.
    if aim == .zero && target.direction == .zero { return }
    aim = target.direction
    if aim != .zero, let right = target.right { look = right }
    animateIfNeeded()
  }
  private func animateIfNeeded() {
    guard timer == nil, distance != .zero || pose.peek != aim || (look != nil && pose.right != look)
    else {
      return
    }
    last = ProcessInfo.processInfo.systemUptime
    let t = Timer(timeInterval: 1.0 / 40, repeats: true) { [weak self] _ in
      MainActor.assumeIsolated { self?.tick() }
    }
    timer = t
    RunLoop.main.add(t, forMode: .common)
  }
  private func tick() {
    let now = ProcessInfo.processInfo.systemUptime
    var next = pose
    let reduced = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    if reduced { aim = .zero }
    next.easePeek(to: aim, dt: now - last)
    next.step(distance: distance, dt: now - last, lookRight: look, reduced: reduced)
    distance = .zero
    last = now
    if next.settled && next.peek == aim && (look == nil || look == next.right) {
      timer?.invalidate()
      timer = nil
      next.rest()
    }
    pose = next
  }
}

func drawWake(
  in context: inout GraphicsContext, pose: SwimPose, power: CGFloat, width: CGFloat,
  unit: CGFloat = 1
) {
  // Draw the wake in water coordinates, always behind the moving flukes.
  for i in 0..<4 where power > 0.12 {
    let age = (pose.phase / (2 * .pi) + CGFloat(i) * 0.25).truncatingRemainder(dividingBy: 1)
    let r = CGFloat(i % 3 + 2) * unit
    let angle = pose.pitch * .pi / 180
    let d = width * 0.42 + age * 42 * unit
    let x = d * cos(angle)
    let y = d * sin(angle) - (age * 15 - CGFloat(i % 2) * 11 + 4) * unit
    let ring = Path(ellipseIn: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r))
    context.fill(ring, with: .color(.cyan.opacity(0.44 * power * (1 - age))))
    context.stroke(ring, with: .color(.white.opacity(power * (1 - age))), lineWidth: 1.2 * unit)
  }
}

struct SwimmingWhale: View {
  @ObservedObject var motor: SwimMotor
  let image: NSImage
  let reduced: Bool
  var body: some View {
    let pose = motor.pose
    let power = reduced ? 0 : pose.effort
    let turn = reduced ? 0 : pose.turn
    Canvas { context, size in
      let aspect = image.size.width / max(1, image.size.height)
      let w = min(119, 91 * aspect)
      let h = w / aspect
      let fish = context.resolve(Image(nsImage: image).interpolation(.none))
      let rect = CGRect(x: -w / 2, y: -h / 2, width: w, height: h)
      let peek = reduced ? CGPoint.zero : pose.peek
      context.translateBy(x: size.width / 2 + peek.x * 9, y: size.height / 2 - peek.y * 6)
      context.scaleBy(x: pose.right ? -1 : 1, y: 1)
      drawWake(in: &context, pose: pose, power: power, width: w)
      let angle = reduced ? 0 : pose.pitch + peek.y * 17 + sin(pose.phase) * power * 3.4 + turn * 8
      context.rotate(by: .degrees(angle))
      context.scaleBy(x: 1 - 0.29 * turn, y: 1 + 0.07 * turn)
      if power < 0.025 {
        context.draw(fish, in: rect)
      } else {
        // Keep the head, eyes and accessories together. Only the rear third
        // flexes, with the tip trailing the base of the tail.
        let root = rect.minX + w * 0.65
        for i in 0...14 {
          var segment = context
          let u = CGFloat(i) / 14
          let x = i == 0 ? rect.minX : root + (rect.maxX - root) * CGFloat(i - 1) / 14
          let end = root + (rect.maxX - root) * u
          segment.clip(
            to: Path(CGRect(x: x, y: rect.minY - 12, width: end - x, height: h + 24)),
            style: FillStyle(antialiased: false))
          let beat = sin(pose.phase - 1.4 * u) * power * min(9, h * 0.12) * u * u
          segment.draw(fish, in: rect.offsetBy(dx: 0, dy: beat.rounded()))
        }
      }
    }.frame(width: 220, height: 146)
      .allowsHitTesting(false)
  }
}
