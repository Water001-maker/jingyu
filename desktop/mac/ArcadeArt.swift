import AppKit

private let ink = 0x102842
private let ice = 0xe3faff
private let mint = 0x72f4d4
private let sun = 0xffda65
private func color(_ rgb: Int, _ a: CGFloat = 1) -> NSColor {
  NSColor(
    srgbRed: CGFloat(rgb >> 16) / 255, green: CGFloat(rgb >> 8 & 255) / 255,
    blue: CGFloat(rgb & 255) / 255, alpha: a)
}
@MainActor
extension NSView {
  fileprivate func box(
    _ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ rgb: Int, _ a: CGFloat = 1,
    _ r: CGFloat = 0
  ) {
    color(rgb, a).setFill()
    let rect = NSRect(x: x, y: y, width: w, height: h)
    if r > 0 { NSBezierPath(roundedRect: rect, xRadius: r, yRadius: r).fill() } else { rect.fill() }
  }
  fileprivate func disk(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ rgb: Int, _ a: CGFloat = 1) {
    color(rgb, a).setFill()
    NSBezierPath(ovalIn: NSRect(x: x - r, y: y - r, width: r * 2, height: r * 2)).fill()
  }
  fileprivate func line(_ p: CGPoint, _ q: CGPoint, _ width: CGFloat, _ rgb: Int) {
    let path = NSBezierPath()
    path.move(to: p)
    path.line(to: q)
    path.lineWidth = width
    path.lineCapStyle = .round
    color(rgb).setStroke()
    path.stroke()
  }
  fileprivate func label(
    _ text: String, _ x: CGFloat, _ y: CGFloat, _ size: CGFloat, _ rgb: Int = ice
  ) {
    let font = NSFont.systemFont(ofSize: size, weight: .bold)
    let attr: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: color(rgb)]
    let s = text.size(withAttributes: attr)
    text.draw(at: CGPoint(x: x - s.width / 2, y: y - s.height / 2), withAttributes: attr)
  }
  fileprivate func spark(_ x: CGFloat, _ y: CGFloat, _ s: CGFloat, _ rgb: Int) {
    box(x - s, y - 1, s * 2, 2, rgb)
    box(x - 1, y - s, 2, s * 2, rgb)
  }
  func drawControl(_ stage: ArcadeView, bar: Bool) {
    NSGraphicsContext.current?.cgContext.clear(bounds)
    if bar {
      box(1, 1, 522, 42, ink, 0.96, 21)
      box(6, 6, 117, 32, 0x20667a, 1, 16)
      label(stage.kind.rawValue + "   ▾", 64, 22, 14)
      label(stage.status, 215, 22, 13, mint)
      if stage.kind == .sling { label("换一关", 337, 22, 13, sun) }
      label("重试", 398, 22, 13)
      label(stage.paused ? "继续" : "暂停", 456, 22, 13, stage.finished ? 0x6b8596 : ice)
      disk(502, 22, 14, 0x38566c)
      label("×", 502, 23, 19)
    } else if let action = stage.action {
      if action.isEmpty {
        // Hit target remains fixed while the drawn pearl stretches back.
        disk(bounds.midX, bounds.midY, 26, ice, 0.07)
      } else {
        box(2, 2, 108, 38, ink, 1, 19)
        box(5, 5, 102, 32, sun, 1, 16)
        label(action, 56, 21, 15, ink)
      }
    }
  }
}
extension ArcadeView {
  private func pearl(_ p: CGPoint) {
    disk(p.x, p.y, 15, ink)
    disk(p.x, p.y, 12, 0x49d7ed)
    disk(p.x - 1, p.y + 2, 9, 0xe7fcff)
    disk(p.x + 1, p.y, 6, 0x94ecff)
    disk(p.x - 4, p.y + 5, 3, 0xffffff)
  }
  private func star(_ p: CGPoint) {
    disk(p.x, p.y, 23, 0x0e5b89)
    disk(p.x, p.y, 21, 0xdffffc)
    disk(p.x, p.y, 19, 0x3eb9d7)
    let shape = NSBezierPath()
    for i in 0..<10 {
      let a = CGFloat(i) * CGFloat.pi / 5
      let r: CGFloat = i % 2 == 0 ? 17 : 9
      let v = CGPoint(x: p.x + r * sin(a), y: p.y + r * cos(a))
      if i == 0 { shape.move(to: v) } else { shape.line(to: v) }
    }
    shape.close()
    shape.lineWidth = 3
    shape.lineJoinStyle = .round
    color(0xcd6226).setStroke()
    shape.stroke()
    color(sun).setFill()
    shape.fill()
    for dx: CGFloat in [-4, 4] { box(p.x + dx - 1, p.y, 3, 4, ink) }
    box(p.x - 2, p.y - 4, 5, 2, 0xa64326)
    spark(p.x - 14, p.y + 14, 5, 0xffffff)
  }
  private func slingScene() {
    for t in sling.towers {
      box(t.x - 34, 72, 68, 8, ink, 1, 4)
      box(t.x - 32, 76, 64, 5, 0xffbb61, 1, 2)
    }
    for r in sling.layout.rocks {
      box(r.minX, r.minY, r.width, r.height, ink, 1, 6)
      box(r.minX + 3, r.minY, r.width - 6, r.height - 4, 0x486285, 1, 4)
      box(r.minX + 6, r.maxY - 12, r.width - 12, 8, 0x98c7da)
      for i in 0..<Int(r.height / 27) {
        box(r.minX + 3, r.minY + CGFloat(i * 27), r.width - 6, 4, 0x2d425f)
        box(r.minX + 6, r.minY + CGFloat(i * 27 + 6), 6, 9, 0x708eb3)
      }
      box(r.minX + 2, r.maxY - 4, r.width - 4, 7, 0x57da9f)
      box(r.minX + 10, r.maxY - 10, 6, 10, 0x57da9f)
    }
    for t in sling.towers {
      for i in 0..<t.crates {
        let r = t.box(i)
        box(r.minX, r.minY, 52, 32, 0x533347, 1, 3)
        box(r.minX + 3, r.minY + 3, 46, 26, 0xffbc64)
        box(r.minX + 7, r.minY + 7, 38, 18, 0xb05b39)
        for d: CGFloat in [-1, 1] {
          line(
            CGPoint(x: t.x - 18 * d, y: r.minY + 7), CGPoint(x: t.x + 18 * d, y: r.maxY - 7), 4,
            0xf49b47)
          box(t.x + 20 * d - 2, r.minY + 4, 4, 4, 0x744238)
          box(t.x + 20 * d - 2, r.maxY - 8, 4, 4, 0x744238)
        }
      }
      if t.star { star(t.center) }
    }
    let anchor = PearlShot.start
    let pull = sling.pull ?? anchor
    for x: CGFloat in [165, 195] {
      line(CGPoint(x: 180, y: 90), CGPoint(x: x, y: 168), 15, ink)
      line(CGPoint(x: 180, y: 90), CGPoint(x: x, y: 168), 9, 0xff9360)
      line(CGPoint(x: x, y: 168), pull, 6, ink)
      line(CGPoint(x: x, y: 168), pull, 3, sun)
    }
    box(153, 78, 54, 18, ink, 1, 4)
    box(158, 85, 44, 8, 0xf89e51)
    if !sling.flying && !sling.finished {
      disk(pull.x, pull.y, 23, ice, 0.26)
      pearl(pull)
      if sling.pull == nil {
        line(CGPoint(x: 150, y: 151), CGPoint(x: 126, y: 127), 4, ink)
        box(124, 125, 12, 4, ink)
        box(124, 125, 4, 12, ink)
      }
      for dot in sling.guide() {
        disk(dot.x, dot.y, 4, 0x143e57, 0.7)
        disk(dot.x, dot.y, 3, 0xffffff)
      }
    } else if sling.flying {
      pearl(sling.point)
    }
    for splash in sling.splashes where !reduced {
      for i in 0..<9 {
        let a = CGFloat(i) * 2.4
        let r = splash.age * 116 + 10
        disk(
          splash.point.x + cos(a) * r, splash.point.y + sin(a) * r, 4 - splash.age * 10,
          splash.gold ? sun : ice)
      }
    }
  }
  private func diamondScene() {
    let b = baseball
    let x = TideBall.plate
    box(x - 62, 94, 124, 196, 0x05aa8c, 0.30, 14)
    box(x - 23, 94, 46, 196, sun, 0.56, 6)
    box(x - 62, 94, 124, 6, mint)
    box(x - 23, 94, 46, 6, sun)
    box(x - 62, 284, 124, 6, mint)
    box(x - 23, 284, 46, 6, sun)
    box(x - 45, 303, 90, 26, ink, 0.9, 13)
    label("击球区", x, 316, 13, sun)
    for i in 0..<8 {
      let a = CGFloat(i) * .pi / 4
      disk(734 + cos(a) * 23, 206 + sin(a) * 23, 10, i % 2 == 0 ? ice : 0xfe6559)
    }
    disk(734, 206, 19, ink)
    let base = CGPoint(x: 127, y: 126)
    let angle: CGFloat = b.swung ? 1.6 - 1.9 * sin(min(1, b.time * 2.7) * .pi) : 1.6
    let tip = CGPoint(x: base.x + cos(angle) * 95, y: base.y + sin(angle) * 95)
    line(base, tip, 17, ink)
    line(base, tip, 11, 0xffb55a)
    line(base, CGPoint(x: base.x + cos(angle) * 32, y: base.y + sin(angle) * 32), 11, 0xce5140)
    if b.phase == .result {
      box(320, 309, 160, 38, ink, 0.88, 19)
      label(b.verdict, 400, 328, 21, b.hit ? sun : ice)
    }
    let p = b.ball
    if p.x >= -22 && p.x < 826 {
      if !reduced && b.phase != .ready {
        for i in 1...4 {
          let dx = CGFloat(i * 11) * (b.hit ? -1 : 1)
          disk(p.x + dx, p.y + (b.hit ? dx * 0.46 : 0), CGFloat(12 - i * 2), ice, 0.45)
        }
      }
      disk(p.x, p.y, 17, ink)
      disk(p.x, p.y, 14, ice)
      for s: CGFloat in [-1, 1] {
        for i in -2...2 {
          let y = CGFloat(i)
          box(p.x + s * (5 + y * y) - 2, p.y + y * 4 - 1, 4, 2.5, 0xf15146)
        }
      }
    }
  }
  private func swimScene() {
    for gate in dive.gates {
      let x = gate.x
      for sign: CGFloat in [-1, 1] {
        let tip = gate.y + 83 * sign
        let start = sign > 0 ? tip : 50
        let h = sign > 0 ? 425 - tip : tip - 50
        box(x - 16, start, 32, h, ink, 1, 6)
        box(x - 12, start + 3, 24, h - 5, 0xe55168, 1, 5)
        box(x - 8, start + 5, 7, h - 10, 0xff927a)
        for d: CGFloat in [-1, 1] {
          let a = tip + sign * (d > 0 ? 54 : 34)
          let b = a - 22 * sign
          line(CGPoint(x: x, y: a), CGPoint(x: x + d * 26, y: a), 13, 0xff7563)
          line(CGPoint(x: x + d * 26, y: a), CGPoint(x: x + d * 26, y: b), 13, 0xff7563)
          disk(x + d * 26, b, 7, 0xffb47c)
        }
        disk(x, tip, 14, 0xffb078)
        disk(x, tip, 8, 0xf57862)
      }
      if !gate.resolved {
        disk(x, gate.y, 25, ice, 0.13)
        pearl(CGPoint(x: x, y: gate.y))
        spark(x + 13, gate.y + 12, 7, sun)
      } else if gate.collected {
        label("+1", x, gate.y + 24, 20, sun)
      }
    }
    if dive.flash > 0 {
      box(78, dive.y + 48, 108, 27, ink, 0.9, 13)
      label("撞到珊瑚啦", 132, dive.y + 61, 14, 0xffad8d)
    }
    if !dive.started {
      for i in 0..<12 { disk(205 + CGFloat(i * 23), 236, 3, 0x168db3, 0.55) }
    }
  }
  private var instruction: String? {
    if paused { return "已暂停" }
    if finished {
      switch kind {
      case .sling: return sling.won ? "海星都自由啦！" : "珍珠用完了，再试一次吧"
      case .baseball: return "八球挑战结束 · 击中 \(baseball.hits) 球"
      case .dive: return dive.won ? "满载而归！" : "休息一下，再来潜游吧"
      }
    }
    switch kind {
    case .sling: return sling.flying || sling.pull != nil ? nil : "向左下拉珍珠，松手救海星"
    case .baseball: return baseball.phase == .ready ? "点发球，球进绿区后点挥棒" : nil
    case .dive: return dive.started ? nil : "上下移动鼠标，穿过珊瑚捡珍珠"
    }
  }
  func render() {
    guard let c = NSGraphicsContext.current?.cgContext else { return }
    c.clear(bounds)
    c.saveGState()
    defer { c.restoreGState() }
    c.scaleBy(x: factor, y: factor)
    c.saveGState()
    c.clip(to: CGRect(x: 0, y: 52, width: 800, height: 372))
    switch kind {
    case .sling: slingScene()
    case .baseball: diamondScene()
    case .dive: swimScene()
    }
    c.restoreGState()
    if let text = instruction {
      box(286, 27, 228, 28, ink, 0.92, 14)
      label(text, 400, 41, 13)
    }
  }
}
