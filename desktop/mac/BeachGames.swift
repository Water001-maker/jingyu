import Foundation

struct CrabRun {
  struct Crab {
    var x: CGFloat
    var hit = false
  }
  var started = false
  var crabs = [Crab(x: 490), Crab(x: 820)]
  var height: CGFloat = 0
  var vy: CGFloat = 0
  var jumps = 0
  var lives = 3
  var distance: CGFloat = 0
  var cleared = 0
  var flash: CGFloat = 0
  var finished: Bool { lives == 0 || cleared == 12 }
  var speed: CGFloat { 210 + CGFloat(cleared) * 11 }
  mutating func tap() {
    guard started else {
      started = true
      return
    }
    guard jumps < 2, !finished else { return }
    jumps += 1
    vy = jumps == 1 ? 558 : 470
  }
  mutating func step(_ dt: CGFloat) {
    guard started && !finished else { return }
    let advance = dt * speed
    distance += advance
    flash = max(0, flash - dt)
    vy -= 1400 * dt
    height = max(0, height + vy * dt)
    if height == 0 {
      vy = 0
      jumps = 0
    }
    for i in crabs.indices {
      crabs[i].x -= advance
      if !crabs[i].hit && abs(crabs[i].x - 130) < 44 && height < 42 {
        crabs[i].hit = true
        lives -= 1
        flash = 0.4
      }
    }
    if crabs[0].x < 65 {
      let crab = crabs.removeFirst()
      if !crab.hit { cleared += 1 }
      crabs.append(Crab(x: crabs[0].x + .random(in: 296...385)))
    }
  }
}

struct StarRain {
  struct Drop {
    var x: CGFloat
    var y: CGFloat = 412
    let bad: Bool
    let speed: CGFloat
  }
  var started = false
  var x: CGFloat = 400
  var drops = [
    Drop(x: 327, y: 350, bad: false, speed: 170), Drop(x: 545, y: 292, bad: true, speed: 181),
  ]
  var time: CGFloat = 35
  var untilNext: CGFloat = 0.45
  var hearts = 3
  var score = 0
  var flash: CGFloat = 0
  var hurt = false
  var finished: Bool { time <= 0 || hearts == 0 || score == 12 }
  mutating func step(_ dt: CGFloat, target: CGFloat) {
    guard started && !finished else { return }
    time = max(0, time - dt)
    x += min(740 * dt, max(-740 * dt, min(742, max(58, target)) - x))
    flash = max(0, flash - dt)
    untilNext -= dt
    if untilNext <= 0 {
      let v: CGFloat = 165 + (35 - time) * 2.5
      let next = CGFloat.random(in: 78...722)
      let bad = Int.random(in: 0..<4) == 0
      drops.append(Drop(x: next, bad: bad, speed: v))
      untilNext = 0.69 - (35 - time) * 0.006
    }
    for i in drops.indices.reversed() {
      drops[i].y -= dt * drops[i].speed
      if drops[i].y < 149 {
        let drop = drops.remove(at: i)
        if abs(drop.x - x) <= 55 {
          hurt = drop.bad
          flash = 0.35
          if hurt { hearts -= 1 } else { score += 1 }
          if finished { break }
        }
      }
    }
  }
}

struct ShellHunt {
  enum Phase { case ready, show, swap, pick, reveal, done }
  var phase = Phase.ready
  var round = 1
  var correct = 0
  var pearl = Int.random(in: 0...2)
  var pair = (0, 1)
  var swaps = 0
  var choice: Int?
  var elapsed: CGFloat = 0
  var finished: Bool { phase == .done }
  var running: Bool { phase == .show || phase == .swap || phase == .reveal }
  var duration: CGFloat { 0.69 - CGFloat(round) * 0.056 }
  static func slot(_ i: Int) -> CGFloat { 278 + 122 * CGFloat(i) }
  var pet: CGPoint {
    guard let choice, phase == .reveal else { return CGPoint(x: 127, y: 128) }
    let t = min(1, elapsed / 1.4)
    let u = min(1, min(t, 1 - t) * 3.5)
    return CGPoint(x: 127 + (Self.slot(choice) - 127) * u, y: 128 + 144 * u + sin(u * .pi) * 55)
  }
  func shell(_ i: Int, reduced: Bool) -> CGPoint {
    let point = CGPoint(x: Self.slot(i), y: 154)
    guard phase == .swap && (i == pair.0 || i == pair.1) else { return point }
    let t = min(1, elapsed / duration)
    let end = Self.slot(i == pair.0 ? pair.1 : pair.0)
    let lift: CGFloat = i == pair.0 ? 1 : -1
    return CGPoint(
      x: point.x + (end - point.x) * t * t * (3 - 2 * t),
      y: 154 + lift * (reduced ? 38 : 57) * sin(.pi * t))
  }
  mutating func start() {
    guard phase == .ready else { return }
    elapsed = 0
    swaps = round + 2
    phase = .show
  }
  mutating func pick(_ i: Int) {
    guard phase == .pick && (0..<3).contains(i) else { return }
    choice = i
    if i == pearl { correct += 1 }
    elapsed = 0
    phase = .reveal
  }
  private mutating func nextSwap() {
    let a = Int.random(in: 0...2)
    pair = (a, (a + Int.random(in: 1...2)) % 3)
    phase = .swap
  }
  mutating func step(_ dt: CGFloat) {
    guard running else { return }
    elapsed += dt
    switch phase {
    case .show where elapsed >= 1.35:
      elapsed = 0
      nextSwap()
    case .swap where elapsed >= duration:
      if pearl == pair.0 { pearl = pair.1 } else if pearl == pair.1 { pearl = pair.0 }
      elapsed = 0
      swaps -= 1
      if swaps == 0 { phase = .pick } else { nextSwap() }
    case .reveal where elapsed >= 1.4:
      elapsed = 0
      if round == 5 {
        phase = .done
        return
      }
      choice = nil
      pearl = .random(in: 0...2)
      round += 1
      phase = .ready
    default: break
    }
  }
}
