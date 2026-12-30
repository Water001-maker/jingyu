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
// Each pixel tile is decoded once, including during continuous aiming.
@MainActor enum TileCache {
  static var tiles: [[String]: CGImage] = [:]
  static func expanded(_ tile: CGImage) -> CGImage {
    let w = tile.width * 8
    let h = tile.height * 8
    guard
      let c = CGContext(
        data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
    else { return tile }
    c.interpolationQuality = .none
    c.draw(tile, in: CGRect(x: 0, y: 0, width: w, height: h))
    return c.makeImage() ?? tile
  }
  private static var icons: [[String]: CGImage] = [:]
  static func icon(_ rows: [String]) -> CGImage {
    if let icon = icons[rows] { return icon }
    let image = expanded(get(rows))
    icons[rows] = image
    return image
  }
  static func get(_ rows: [String]) -> CGImage {
    if let image = tiles[rows] { return image }
    let palette: [Character: Int] = [
      "d": 0x513744, "W": 0xffffff, "r": 0xed5363, "s": 0xff9796, "p": 0xffd6aa, "l": 0x9b77ef,
      "a": 0x5c478f,
      "n": 0x143454, "w": 0xffffff, "i": 0xe1ffff, "c": 0x7be6f4, "t": 0x28bbbc, "b": 0x2889ad,
      "o": 0xdf783a, "y": 0xffb447, "g": 0xffed82, "m": 0x89433a, "v": 0xb35432,
    ]
    let w = rows[0].count
    let rep = NSBitmapImageRep(
      bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: rows.count, bitsPerSample: 8,
      samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
      bytesPerRow: 0, bitsPerPixel: 0)!
    let bytes = rep.bitmapData!
    for (y, row) in rows.enumerated() {
      precondition(row.count == w)
      for (x, ch) in row.enumerated() {
        let offset = y * rep.bytesPerRow + x * 4
        let rgb = palette[ch] ?? 0
        bytes[offset] = UInt8(rgb >> 16)
        bytes[offset + 1] = UInt8((rgb >> 8) & 255)
        bytes[offset + 2] = UInt8(rgb & 255)
        bytes[offset + 3] = ch == "." ? 0 : 255
      }
    }
    let image = rep.cgImage!
    tiles[rows] = image
    return image
  }
}
@MainActor
extension NSView {
  func box(
    _ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ rgb: Int, _ a: CGFloat = 1,
    _ r: CGFloat = 0
  ) {
    color(rgb, a).setFill()
    let rect = NSRect(x: x, y: y, width: w, height: h)
    if r > 0 { NSBezierPath(roundedRect: rect, xRadius: r, yRadius: r).fill() } else { rect.fill() }
  }
  func disk(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ rgb: Int, _ a: CGFloat = 1) {
    color(rgb, a).setFill()
    NSBezierPath(ovalIn: NSRect(x: x - r, y: y - r, width: r * 2, height: r * 2)).fill()
  }
  func line(_ p: CGPoint, _ q: CGPoint, _ width: CGFloat, _ rgb: Int) {
    let path = NSBezierPath()
    path.move(to: p)
    path.line(to: q)
    path.lineWidth = width
    path.lineCapStyle = .round
    color(rgb).setStroke()
    path.stroke()
  }
  func label(
    _ text: String, _ x: CGFloat, _ y: CGFloat, _ size: CGFloat, _ rgb: Int = ice
  ) {
    let font = NSFont.systemFont(ofSize: size, weight: .bold)
    let attr: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: color(rgb)]
    let s = text.size(withAttributes: attr)
    text.draw(at: CGPoint(x: x - s.width / 2, y: y - s.height / 2), withAttributes: attr)
  }
  func spark(_ x: CGFloat, _ y: CGFloat, _ s: CGFloat, _ rgb: Int) {
    box(x - s, y - 1, s * 2, 2, rgb)
    box(x - 1, y - s, 2, s * 2, rgb)
  }
  func sprite(_ rows: [String], _ x: CGFloat, _ top: CGFloat, pixel: CGFloat = 2) {
    guard let c = NSGraphicsContext.current?.cgContext else { return }
    let image = TileCache.get(rows)
    c.saveGState()
    c.interpolationQuality = .none
    c.draw(
      image,
      in: CGRect(
        x: x, y: top - CGFloat(image.height) * pixel, width: CGFloat(image.width) * pixel,
        height: CGFloat(image.height) * pixel))
    c.restoreGState()
  }
  func drawControl(_ stage: ArcadeView, bar: Bool, hover: CGFloat) {
    NSGraphicsContext.current?.cgContext.clear(bounds)
    if bar {
      box(1, 1, 522, 42, ink, 1, 15)
      box(2, 3, 520, 39, 0xcbded9, 1, 14)
      box(3, 5, 518, 36, 0xfffbf0, 1, 13)
      box(6, 7, 116, 32, hover >= 0 && hover < 125 ? 0x117d85 : 0x14334b, 1, 11)
      label(stage.title + "   ▾", 64, 23, 14, 0xb4ffe5)
      if stage.kind == .sling && !stage.paused && !stage.finished {
        let round = stage.sling
        label("第 \(round.level) 关", 154, 22, 13, ink)
        box(184, 14, 1, 16, 0xc7dce7)
        sprite(
          ["...o...", "..ogo..", "ooygyoo", ".ygggy.", "..ygy..", ".yy.yy.", ".o...o."], 197, 29)
        label("\(round.saved)/\(round.towers.count)", 232, 22, 13, ink)
        sprite(DeckTiles.bow, 254, 31, pixel: 1.35)
        label("×\(round.shots)", 284, 22, 13, ink)
      } else {
        if stage.kind != .sling {
          let icon: [String]
          switch stage.kind {
          case .rain: icon = BeachTiles.star
          case .shells: icon = BeachTiles.shell
          case .run: icon = BeachTiles.crab
          case .baseball: icon = DeckTiles.ball
          case .dive: icon = DeckTiles.coral
          case .sling: icon = DeckTiles.bow
          }
          let scale = 24 / CGFloat(icon[0].count)
          sprite(icon, 137, 23 + CGFloat(icon.count) * scale / 2, pixel: scale)
        }
        label(stage.status, stage.kind == .sling ? 215 : 254, 23, 13, ink)
      }
      for (a, z) in [(305, 368), (368, 428), (428, 484), (484, 524)] {
        if a == 305 && stage.kind != .sling { continue }
        if hover >= CGFloat(a) && hover < CGFloat(z) && a != 484 {
          box(CGFloat(a + 2), 7, CGFloat(z - a - 4), 30, 0xb9f0df, 1, 10)
        }
      }
      if stage.kind == .sling { label("换一关", 337, 22, 13, 0x057676) }
      label("重试", 398, 22, 13, ink)
      label(stage.paused ? "继续" : "暂停", 456, 22, 13, stage.finished ? 0x8097a5 : ink)
      disk(502, 22, 13, hover >= 484 ? 0xffa994 : 0xffdfd4)
      label("×", 502, 23, 18, ink)
    } else if let action = stage.action {
      if stage.picking {
        let w = bounds.width / 3
        for i in 0..<3 {
          let x = CGFloat(i) * w
          box(x + 3, 1, w - 6, 40, ink, 1, 13)
          box(x + 5, 5, w - 10, 34, (x..<(x + w)).contains(hover) ? sun : mint, 1, 11)
          label(["左边", "中间", "右边"][i], x + w / 2, 23, 14, ink)
        }
      } else if action.isEmpty {
        // Hit target remains fixed while the fish is pulled back.
        disk(bounds.midX, bounds.midY, 26, ice, 0.07)
      } else {
        box(2, 1, 108, 40, ink, 1, 13)
        box(4, 3, 104, 36, 0xe6983a, 1, 11)
        box(4, 7, 104, 32, hover >= 0 ? 0xffeb95 : sun, 1, 11)
        label(action, 56, 23, 15, ink)
      }
    }
  }
}
extension ArcadeView {
  func pearl(_ p: CGPoint) {
    sprite(
      [
        "....nnnnnn....",
        "..nnwwwwwwnn..",
        ".nwwwwcciiccn.",
        ".nwwwwiccccbn.",
        "nwwwwiccccccbn",
        "nwwiicccccccbn",
        "nwicccccccctbn",
        "niccccccccttbn",
        "ncccccccctttbn",
        "nccccccttttbbn",
        ".ncttttttwbbn.",
        ".nbttttwwbbbn.",
        "..nnbbbbbbnn..",
        "....nnnnnn....",
      ], p.x - 14, p.y + 14)
  }
  private func star(_ p: CGPoint) {
    sprite(
      [
        ".......nnnnnnn.......",
        ".....nnwwwwwwwnn.....",
        "...nnwwciiiiiccwnn...",
        "..nwwciiiioiiiiiicn..",
        "..nwwciiioyoicccicn..",
        ".nwwciiioygyoccccibn.",
        ".nwciciioygyocccccbn.",
        "nwciiooooygyoooocccbn",
        "nwcioygggggggggyoccbn",
        "nwccioygggggggyocccbn",
        "niccccogngggngoccccbn",
        "niccccogngggngocccbbn",
        "ncccccogggmgggocccbbn",
        "nbccccoggggggggoccbbn",
        ".nbccogyyooyooygocbn.",
        ".nbccoooottttoooccwn.",
        "..nbbctttttttttcwwn..",
        "..nbbbtttttttttwwbn..",
        "...nnbbbtttttbbnn....",
        ".....nnbbbbbbbnn.....",
        ".......nnnnnnn.......",
      ], p.x - 21, p.y + 21)
    spark(p.x - 16, p.y + 16, 6, 0xffffff)
    spark(p.x + 16, p.y - 15, 3, sun)
  }
  private func crate(_ r: CGRect) {
    sprite(
      [
        ".nnnnnnnnnnnnnnnnnnnnnnnn.",
        "noyyyyyyyyyyyyyyyyyyyyyyon",
        "nyggyyyyyyyyyyyyyyyyyyggyn",
        "nyvmmmmmmmmmmmmmmmmmmmmvyn",
        "nyvyyooovvvvvvvvvvoooyyvyn",
        "nyvvooyyooovvvvoooyyoovvyn",
        "nyvmmvooyyooooyyoovmmvmvyn",
        "nyvmmmmvooyyyyoovmmmmmmvyn",
        "nyvmmmmvoyyyyyyovmmmmmmvyn",
        "nyvmmvooyyoovoyyoovmmmmvyn",
        "nyvvooyyooommmmoooyyoovvyn",
        "nyvoyyoommmmvmmmmmooyyovyn",
        "nyvmmmmmmmmmmmmmmmmmmmmvyn",
        "nogyooooooooooooooooooygon",
        "nmoooooooooooooooooooooomn",
        ".nnnnnnnnnnnnnnnnnnnnnnnn.",
      ], r.minX, r.maxY)
  }
  func ledge(_ x: CGFloat, _ w: CGFloat) {
    box(x - w / 2 - 4, 68, w + 8, 8, 0x206591, 0.18, 4)
    box(x - w / 2, 70, w, 9, ink, 1, 4)
    box(x - w / 2 + 3, 74, w - 6, 5, 0x20a69e)
    box(x - w / 2 + 4, 77, w - 8, 3, 0x89ffce)
    box(x - w / 2 + 8, 77, 9, 2, ice)
    box(x + w / 2 - 18, 71, 6, 3, 0x52dcd3)
    box(x - w / 2 + 6, 67, 14, 2, 0x47c5c8)
    box(x + w / 2 - 10, 66, 15, 2, 0x47c5c8)
  }
  private func reef(_ r: CGRect) {
    let x = r.minX
    let y = r.minY
    let w = r.width
    let h = r.height
    box(x, y, w, h - 4, ink, 1, 3)
    let rows = Int(ceil(h / 26))
    for i in 0..<rows {
      let f = h / CGFloat(rows)
      let bottom = y + CGFloat(i) * f
      let cut = floor(w * (i % 2 == 0 ? 0.35 : 0.64))
      for (a, b) in [(x + 3, cut - 4), (x + cut + 1, w - cut - 4)] {
        box(a, bottom + 3, b, f - 3, 0x315374)
        box(a, bottom + 6, b - 3, f - 7, 0x4f7693)
        box(a, bottom + f - 4, b - 4, 3, 0x77a0af)
        box(a + 2, bottom + f - 8, 4, 3, 0x96baca)
        if b > 16 { box(a + b - 9, bottom + 7, 4, 3, 0x355778) }
      }
    }
    let top = r.maxY
    box(x - 2, top - 6, w + 4, 9, ink, 1, 3)
    box(x, top - 4, w, 5, 0x17ac91)
    box(x + 3, top, w - 6, 3, 0x86f5a7)
    for (a, b) in [(6, 10), (11, 6), (w - 12, 8)] as [(CGFloat, CGFloat)] {
      box(x + a, top - b, 5, b, 0x29c798)
    }
    sprite(
      [
        "..nn....nn..", ".nggn..nttn.", ".ngggnntttn.", "..ntggnttn..", "...nntttn...",
        ".....ntn....",
      ], x + w - 24, top + 13)
    ledge(r.midX, w + 9)
  }
  private func launcher(_ pull: CGPoint) {
    // Carved wood forks with turquoise bindings.
    for side: CGFloat in [-1, 1] {
      for layer in 0..<3 {
        let width = CGFloat([14, 10, 4][layer])
        let fill = [ink, 0xd87640, 0xffc363][layer]
        for i in 0...33 {
          let u = CGFloat(i) / 33
          let x = 180 + side * (min(1, max(0, (u - 0.29) * 2.4)) * 21).rounded()
          box(x - width / 2 - (layer == 2 ? 2 : 0), 91 + CGFloat(i) * 2, width, 6, fill)
        }
      }
      let x = 180 + side * 21
      box(x - 9, 152, 18, 21, ink, 1, 3)
      box(x - 6, 155, 12, 15, 0x069291)
      box(x - 6, 164, 12, 4, mint)
      box(x - 5, 157, 10, 3, mint)
      let joint = CGPoint(x: x, y: 166)
      line(joint, pull, 5, ink)
      line(joint, pull, 2, sun)
    }
    sprite(
      [
        "....nnnnnnnnnnnn....",
        "...nyyyyyyyyyyyyn...",
        "..nyooooocooooooyn..",
        ".nyvvooocwcooovvyn..",
        ".novvvvoctcovvvvon..",
        ".nmmmmmmmmmmmmmmmn..",
        "..nnnnnnnnnnnnnnn...",
      ], 160, 92)
    ledge(180, 58)
  }
  private func slingScene() {
    for r in sling.layout.rocks { reef(r) }
    for t in sling.towers {
      if t.crates > 0 || t.star { ledge(t.x, 65) }
      for i in 0..<t.crates { crate(t.box(i)) }
      if t.star { star(t.center) }
    }
    launcher(sling.pull ?? (sling.recoil != nil ? sling.point : FishShot.start))
    if !sling.busy && !sling.finished {
      if sling.pull == nil {
        spark(206, 185, 4, 0xffbc47)
        if showTip || hoveringFish {
          box(113, 201, 134, 28, ink, 1, 14)
          box(176, 197, 8, 6, ink)
          label("↙  拉住" + form.name + "，松手飞", 180, 215, 12, ice)
        }
      }
      let dots = sling.guide()
      for (i, dot) in dots.enumerated() {
        let r = 3.5 - CGFloat(i) / CGFloat(dots.count)
        disk(dot.x, dot.y, r + 1, ink, 0.85)
        disk(dot.x, dot.y, r, i % 3 == 0 ? sun : mint)
      }
    }
    for splash in sling.splashes where !reduced {
      for i in 0..<9 {
        let a = CGFloat(i) * 2.4
        let r = splash.age * 116 + 10
        spark(
          splash.point.x + cos(a) * r, splash.point.y + sin(a) * r, 5 - splash.age * 10,
          splash.gold ? sun : mint)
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
    if paused { return nil }
    if finished {
      switch kind {
      case .run: return run.lives > 0 ? "冲过终点！" : "螃蟹拦住了你"
      case .rain: return rain.score == 12 ? "收集齐啦！" : "本轮接到 \(rain.score) 颗星"
      case .shells: return "找到了 \(shells.correct) 颗珍珠"
      case .sling: return nil
      case .baseball: return "八球挑战结束 · 击中 \(baseball.hits) 球"
      case .dive: return dive.won ? "满载而归！" : "休息一下，再来潜游吧"
      }
    }
    switch kind {
    case .sling: return nil
    case .baseball: return baseball.phase == .ready ? "点发球，球进绿区后点挥棒" : nil
    case .run: return "点跳跃躲开螃蟹，空中可以再跳一次"
    case .rain: return "左右移鼠标接星星，躲开紫色海胆"
    case .shells: return "记住珍珠，贝壳换位后选出它"
    case .dive: return dive.started ? nil : "上下移动鼠标，穿过珊瑚捡珍珠"
    }
  }
  func render() {
    guard let c = NSGraphicsContext.current?.cgContext else { return }
    c.clear(bounds)
    c.saveGState()
    defer { c.restoreGState() }
    c.translateBy(x: offset.x, y: offset.y)
    c.scaleBy(x: factor, y: factor)
    c.saveGState()
    c.clip(to: CGRect(x: 0, y: 52, width: 800, height: 372))
    switch kind {
    case .sling: slingScene()
    case .baseball: diamondScene()
    case .dive: swimScene()
    case .run: crabScene()
    case .rain: rainScene()
    case .shells: shellScene()
    }
    c.restoreGState()
    if showTip || finished || (!running && !paused && !picking && kind != .sling),
      let text = instruction
    {
      let upper = kind == .rain || kind == .shells
      let y: CGFloat = upper ? (kind == .rain ? 222 : 348) : 41
      box(270, y - 14, 260, 28, ink, 0.95, 14)
      label(text, 400, y, 13)
    }
  }
}
