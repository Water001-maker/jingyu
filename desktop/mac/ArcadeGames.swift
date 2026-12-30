import Foundation

// Shared playfield in points, origin at bottom left. The fixed physics step is
// small enough that even a full-strength shot cannot skip through a crate.
enum ArcadeKind: String, CaseIterable {
  case sling = "小鱼弹射"
  case baseball = "潮汐棒球"
  case dive = "珊瑚潜游"
  case run = "横行海岸"
  case rain = "流星拾光"
  case shells = "贝壳寻宝"
}
struct SeaTower {
  var x: CGFloat
  var crates: Int
  var star = true
  var height: CGFloat
  var fall: CGFloat = 0
  init(x: CGFloat, crates: Int) {
    self.x = x
    self.crates = crates
    height = 100 + CGFloat(crates) * 32
  }
  var center: CGPoint { CGPoint(x: x, y: height) }
  func box(_ i: Int) -> CGRect {
    CGRect(x: x - 26, y: 78 + CGFloat(i) * 32, width: 52, height: 32)
  }
}
struct ReefLayout {
  let towers: [SeaTower]
  let rocks: [CGRect]
  init(level: Int) {
    let count = level > 1 ? 3 : 2
    let spacing: CGFloat = count == 3 ? 142 : 220
    let first: CGFloat = count == 3 ? 438 : 480
    towers = (0..<count).map { i in
      SeaTower(
        x: first + spacing * CGFloat(i) + .random(in: -16...16),
        crates: .random(in: 1...min(4, level + 2)))
    }
    let x = CGFloat.random(in: 275...307)
    var barriers = [CGRect(x: x, y: 78, width: .random(in: 38...56), height: .random(in: 54...136))]
    if level > 1 || Bool.random() {
      barriers.append(CGRect(x: x - 56, y: 78, width: 42, height: .random(in: 28...72)))
    }
    rocks = barriers
  }
}

struct Splash {
  let point: CGPoint
  let gold: Bool
  var age: CGFloat = 0
}

struct FishShot {
  static let start = CGPoint(x: 180, y: 168)
  static let gravity: CGFloat = 780
  let layout: ReefLayout
  let level: Int
  var towers: [SeaTower]
  var shots: Int
  var pull: CGPoint?
  var point = start
  var velocity = CGPoint.zero
  var flying = false
  var recoil: CGPoint?
  var returningFrom: CGPoint?
  var reduced = false
  var busy: Bool { flying || returningFrom != nil }
  var position: CGPoint { pull ?? point }
  var age: CGFloat = 0
  var splashes: [Splash] = []
  var saved: Int { towers.filter { !$0.star }.count }
  var won: Bool { saved == towers.count }
  var finished: Bool { !busy && (won || (shots == 0 && splashes.isEmpty)) }
  init(level: Int = 1, layout: ReefLayout? = nil) {
    self.level = level
    let map = layout ?? ReefLayout(level: level)
    self.layout = map
    towers = map.towers
    shots = towers.count + 2
  }
  mutating func begin(_ p: CGPoint) {
    guard !busy, !finished, shots > 0, hypot(p.x - point.x, p.y - point.y) < 44 else { return }
    pull = Self.start
  }
  mutating func aim(_ p: CGPoint) {
    guard pull != nil else { return }
    pull = CGPoint(x: min(Self.start.x, max(80, p.x)), y: min(Self.start.y, max(96, p.y)))
  }
  var launch: CGPoint {
    let p = pull ?? Self.start
    return CGPoint(x: (Self.start.x - p.x) * 8, y: (Self.start.y - p.y) * 8)
  }
  mutating func release() {
    let v = launch
    let from = pull
    pull = nil
    guard v.x >= 64, !busy, shots > 0, !finished else { return }
    if !reduced, let from {
      recoil = from
      point = from
    }
    velocity = v
    shots -= 1
    age = 0
    flying = true
  }
  // Simulate the same collisions as a real shot up to first contact.
  func guide() -> [CGPoint] {
    guard pull != nil else { return [] }
    var trial = self
    trial.splashes = []
    trial.reduced = true
    trial.release()
    var dots = [CGPoint]()
    for i in 1...196 {
      if !trial.flying { break }
      trial.step(1 / 120)
      if !trial.splashes.isEmpty || trial.point.y < 94 { break }
      if i % 7 == 0 { dots.append(trial.point) }
    }
    return dots
  }
  private mutating func collide(_ r: CGRect, stone: Bool) -> Bool {
    let dx = point.x - min(r.maxX, max(r.minX, point.x))
    let dy = point.y - min(r.maxY, max(r.minY, point.y))
    let d = hypot(dx, dy)
    guard d < 13, d > 0 else { return false }
    let nx = dx / d
    let ny = dy / d
    let dot = nx * velocity.x + ny * velocity.y
    guard dot < 0 else { return false }
    point.x += nx * (13 - d)
    point.y += ny * (13 - d)
    let impulse = dot * (stone ? 1.52 : 1.22)
    velocity.x -= impulse * nx
    velocity.y -= impulse * ny
    splashes.append(Splash(point: point, gold: false))
    return true
  }
  mutating func step(_ dt: CGFloat) {
    for i in splashes.indices { splashes[i].age += dt }
    splashes.removeAll { $0.age > 0.34 }
    for i in towers.indices where towers[i].star {
      let base = 100 + CGFloat(towers[i].crates) * 32
      if towers[i].height > base {
        towers[i].fall += 820 * dt
        towers[i].height = max(base, towers[i].height - towers[i].fall * dt)
        if towers[i].height == base { towers[i].fall = 0 }
      }
    }
    if let from = returningFrom {
      age += dt
      let t = min(1, age / 0.46)
      let u = t * t * (3 - 2 * t)
      point = CGPoint(
        x: from.x + (Self.start.x - from.x) * u,
        y: from.y + (Self.start.y - from.y) * u + sin(t * .pi) * 66)
      if t == 1 {
        returningFrom = nil
        point = Self.start
      }
      return
    }
    guard flying else { return }
    age += dt
    if let from = recoil {
      let u = min(1, age / 0.11)
      point = CGPoint(
        x: from.x + (Self.start.x - from.x) * u * u,
        y: from.y + (Self.start.y - from.y) * u * u)
      if u == 1 {
        point = Self.start
        recoil = nil
        age = 0
      }
      return
    }
    point.x += velocity.x * dt
    point.y += velocity.y * dt - Self.gravity * dt * dt / 2
    velocity.y -= Self.gravity * dt
    for rock in layout.rocks { _ = collide(rock, stone: true) }
    for i in towers.indices {
      let t = towers[i]
      if t.star && hypot(point.x - t.x, point.y - t.height) < 36 {
        towers[i].star = false
        splashes.append(Splash(point: t.center, gold: true))
        velocity.x *= 0.82
        velocity.y *= 0.68
      }
      for j in 0..<t.crates where collide(t.box(j), stone: false) {
        towers[i].crates -= 1
        break
      }
    }
    if point.y <= 91 {
      point.y = 91
      velocity.y = abs(velocity.y) * 0.39
      velocity.x *= 0.73
    }
    if point.x < 10 || point.x > 812 || age > 3 || (point.y <= 92 && abs(velocity.y) < 38) || won {
      flying = false
      age = 0
      if reduced { point = Self.start } else { returningFrom = point }
      velocity = .zero
    }
  }
}

struct TideBall {
  enum Phase { case ready, pitch, result }
  static let total = 8
  static let plate: CGFloat = 202
  var phase = Phase.ready
  var time: CGFloat = 0
  var speed: CGFloat = 0
  var bend: CGFloat = 0
  var pitches = 0
  var hits = 0
  var homers = 0
  var verdict = ""
  var swung = false
  var hit = false
  var contact = CGPoint.zero
  var finished: Bool { pitches == Self.total && phase == .result && time >= 1.05 }
  var ball: CGPoint {
    if phase == .result && hit {
      let home = verdict == "全垒打！"
      return CGPoint(
        x: contact.x + time * (home ? 680 : 440),
        y: contact.y + time * ((home ? 480 : 300) - 340 * time))
    }
    let elapsed = phase == .result ? time + (734 - contact.x) / speed : time
    let x = 734 - speed * elapsed
    let t = (734 - x) / (734 - Self.plate)
    return CGPoint(x: x, y: 170 + 36 * (1 - t) + bend * 4 * t * (1 - t))
  }
  mutating func serve() {
    time = 0
    phase = .pitch
    speed = .random(in: 368...560)
    bend = .random(in: 12...88)
    swung = false
    hit = false
    verdict = ""
  }
  mutating func tap() {
    if phase == .ready {
      serve()
      return
    }
    guard phase == .pitch else { return }
    let gap = ball.x - Self.plate
    swung = true
    if abs(gap) <= 62 {
      hits += 1
      hit = true
      if abs(gap) <= 23 {
        homers += 1
        verdict = "全垒打！"
      } else {
        verdict = "安打！"
      }
    } else {
      verdict = gap > 0 ? "挥早了" : "挥晚了"
    }
    resolve()
  }
  private mutating func resolve() {
    contact = ball
    pitches += 1
    phase = .result
    time = 0
  }
  mutating func step(_ dt: CGFloat) {
    guard phase != .ready && !finished else { return }
    time += dt
    if phase == .pitch && ball.x < 76 {
      verdict = "漏球啦"
      resolve()
    } else if phase == .result && time >= 1.05 && pitches < Self.total {
      serve()
    }
  }
}

struct CoralSwim {
  struct Gate {
    var x: CGFloat
    let y: CGFloat
    var resolved = false
    var collected = false
  }
  static let goal = 10
  var started = false
  var y: CGFloat = 232
  var lives = 3
  var count = 0
  var gates = [Gate(x: 530, y: 246)]
  var flash: CGFloat = 0
  var won: Bool { count == Self.goal }
  var finished: Bool { won || lives == 0 }
  mutating func step(_ dt: CGFloat, target: CGFloat) {
    guard started && !finished else { return }
    y += min(430 * dt, max(-430 * dt, min(373, max(105, target)) - y))
    flash = max(0, flash - dt)
    for i in gates.indices {
      gates[i].x -= (161 + CGFloat(count) * 9) * dt
      let dx = abs(gates[i].x - 130)
      let dy = abs(gates[i].y - y)
      if !gates[i].resolved && dx < 56 && dy > 56 {
        lives -= 1
        flash = 0.48
        gates[i].resolved = true
      }
      if !gates[i].resolved && dx < 33 && dy < 34 {
        count += 1
        gates[i].collected = true
        gates[i].resolved = true
      }
    }
    if let last = gates.last, last.x < 592 {
      let center = min(326, max(150, last.y + CGFloat.random(in: -140...140)))
      gates.append(Gate(x: last.x + CGFloat.random(in: 250...320), y: center))
    }
    gates.removeAll { $0.x < -55 }
  }
}
