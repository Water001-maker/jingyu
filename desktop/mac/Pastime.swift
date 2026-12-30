import SwiftUI

enum Temperament: String, CaseIterable {
  case balanced, calm, lively, curious

  var name: String {
    switch self {
    case .balanced: "随性"
    case .calm: "安静"
    case .lively: "活泼"
    case .curious: "好奇"
    }
  }

  var interval: ClosedRange<Double> {
    switch self {
    case .calm: 44...70
    case .lively: 17...31
    case .curious: 22...40
    case .balanced: 28...48
    }
  }

  func weight(_ act: Pastime) -> Int {
    switch (self, act) {
    case (.calm, .nap), (.lively, .hum), (.curious, .star): 6
    case (.calm, .bubbles), (.lively, .hello), (.curious, .bubbles): 3
    case (.balanced, _): 2
    default: 1
    }
  }
}

enum Pastime: String, CaseIterable {
  case bubbles, star, nap, hum, hello

  var title: String {
    switch self {
    case .bubbles: "吹泡泡"
    case .star: "追星光"
    case .nap: "打个盹"
    case .hum: "哼小调"
    case .hello: "打招呼"
    }
  }
  var symbol: String {
    switch self {
    case .bubbles: "bubbles.and.sparkles.fill"
    case .star: "sparkles"
    case .nap: "moon.zzz.fill"
    case .hum: "music.note"
    case .hello: "heart.fill"
    }
  }
  var duration: Double {
    switch self {
    case .nap: 7.2
    case .hello: 3.2
    default: 4.8
    }
  }
}

// Kept in memory only for the currently selected resident. A bay activity
// can bias a choice but never bypass interruption or immediate-repeat rules.
struct IdleDirector {
  var next = Date().addingTimeInterval(6)
  private(set) var last: Pastime?

  func pool(_ resident: Resident) -> [Pastime] {
    let context: Pastime?
    switch resident.action {
    case "rain": context = .nap
    case "visit", "return": context = .hello
    case "camera", "shelf": context = .star
    case "swim": context = .bubbles
    default: context = nil
    }
    return Pastime.allCases.filter { $0 != last }.flatMap { act in
      Array(repeating: act, count: resident.disposition.weight(act) + (act == context ? 4 : 0))
    }
  }

  mutating func record(_ act: Pastime, for disposition: Temperament, now: Date) {
    last = act
    next = now.addingTimeInterval(act.duration + Double.random(in: disposition.interval))
  }
}

struct IdleClip {
  let act: Pastime
  let start = ProcessInfo.processInfo.systemUptime
  var dozing: Bool { act == .nap && (0.1...0.88).contains(progress) }
  var progress: Double { (ProcessInfo.processInfo.systemUptime - start) / act.duration }

  // Anticipate, follow the prop and settle back to neutral. The same aim is
  // consumed by the head/eye joints, whale fins and the courier pose player.
  func aim(at t: Double) -> CGPoint {
    let ease = max(0, min(1, t * 6, (1 - t) * 6))
    let x: Double
    let y: Double
    switch act {
    case .bubbles:
      x = -0.72
      y = -0.45 + 1.4 * min(1, t * 1.6)
    case .star:
      x = -cos(t * .pi) * 0.95
      y = 0.22 + sin(t * .pi) * 0.75
    case .nap:
      x = 0.18
      y = -0.84 + 0.11 * cos(t * .pi * 6)
    case .hum:
      x = sin(t * .pi * 8) * 0.75
      y = 0.4 * cos(t * .pi * 16)
    case .hello:
      x = 0.5 * sin(t * .pi * 4)
      y = 0.6 * abs(sin(t * .pi * 3))
    }
    return CGPoint(x: x * ease, y: y * ease)
  }

  func pose(at t: Double) -> CourierPose? {
    guard t > 0.1, t < 0.88 else { return nil }
    switch act {
    case .nap: return .blink
    case .hello: return t < 0.66 ? .wave : .home
    case .hum: return sin(t * .pi * 8) > 0 ? .wave : .blink
    case .bubbles: return t < 0.25 ? .blink : nil
    case .star: return t > 0.66 ? .wave : nil
    }
  }
}

struct IdleProps: View {
  let clip: IdleClip
  var body: some View {
    TimelineView(.animation(minimumInterval: 1 / 24)) { _ in
      let t = clip.progress
      Canvas { ctx, size in
        let mid = size.width / 2
        let fade = max(0, min(1, t * 7, (1 - t) * 7))
        func mark(_ symbol: String, _ x: Double, _ y: Double, _ scale: Double, _ color: Color) {
          var stamp = ctx
          stamp.translateBy(x: mid + x, y: y)
          stamp.scaleBy(x: scale, y: scale)
          let glyph = Text(Image(systemName: symbol)).font(.system(size: 18, weight: .bold))
          stamp.draw(glyph.foregroundColor(.white), at: CGPoint(x: 0, y: 1.5))
          stamp.draw(glyph.foregroundColor(color), at: .zero)
        }
        ctx.opacity = fade
        switch clip.act {
        case .star:
          for j in (0...5).reversed() {
            let u = max(0, t - Double(j) * 0.03)
            let r = Double(j)
            ctx.opacity = fade * (1 - r * 0.16)
            mark(
              j == 0 ? "star.fill" : "sparkle", -76 * cos(u * .pi),
              78 - 61 * sin(u * .pi), j == 0 ? 1.12 : 0.66 - r * 0.08, .orange)
          }
        case .bubbles:
          for j in 0..<6 {
            let u = (t - 0.1 - Double(j) * 0.086) * 2.2
            if u <= 0 || u >= 1 { continue }
            ctx.opacity = fade * min(1, (1 - u) * 6)
            let r = (j.isMultiple(of: 2) ? 10.0 : 6.5) * min(1, u * 5)
            let x = mid - 40 - 38 * u + sin(8 * u + Double(j)) * 9
            let y = 91 - u * 78
            let ball = Path(ellipseIn: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2))
            ctx.fill(
              ball,
              with: .linearGradient(
                Gradient(colors: [.white, .cyan.opacity(0.5), .indigo.opacity(0.6)]),
                startPoint: CGPoint(x: x, y: y - r), endPoint: CGPoint(x: x, y: y + r)))
            ctx.stroke(ball, with: .color(.white), lineWidth: 1.3)
            ctx.fill(
              Path(
                ellipseIn: CGRect(x: x - r * 0.56, y: y - r * 0.52, width: r * 0.5, height: r * 0.5)
              ), with: .color(.white))
          }
        case .nap, .hum, .hello:
          let sleepy = clip.act == .nap
          for j in 0..<3 {
            let u = (t * 2 + Double(j) / 3).truncatingRemainder(dividingBy: 1)
            ctx.opacity = fade * sin(u * .pi)
            let x = 47 + u * 27 + sin(u * .pi * 3) * 8
            mark(
              sleepy ? "zzz" : clip.act.symbol, x, 87 - u * 77, 0.55 + u * 0.76,
              sleepy ? .indigo : clip.act == .hum ? .teal : .pink)
          }
        }
      }
    }.frame(width: 208, height: 151).allowsHitTesting(false).accessibilityHidden(true)
  }
}

extension App {
  var allowsPastime: Bool {
    panel.isVisible && !state.moving && !state.quiet && !state.playing && state.game == nil
      && !state.connecting && state.resident?.asleep != true && !state.saving
      && !chatPanel.isVisible && !window.isVisible && !deck.isVisible && !letter.isVisible
      && !state.invitation && state.remark == nil && talk.job == nil && returnTask == nil
      && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
      && !NSWorkspace.shared.isVoiceOverEnabled
  }

  func startPastime(_ act: Pastime, now: Date) {
    state.director.record(act, for: state.resident?.disposition ?? .balanced, now: now)
    state.clip = IdleClip(act: act)
  }

  func considerPastime(now: Date) {
    guard let r = state.resident, now >= state.director.next, !menuOpen,
      allowsPastime, !state.expanded, !state.offline, state.spray == nil,
      state.sparkle == nil, swim == nil, state.clip == nil
    else { return }
    if let act = state.director.pool(r).randomElement() { startPastime(act, now: now) }
  }

  func addPastimeMenu(_ menu: NSMenu) {
    let label = state.resident.map { "日常动作 · " + $0.disposition.name } ?? "日常动作"
    let entry = menu.addItem(withTitle: label, action: nil, keyEquivalent: "")
    entry.image = NSImage(systemSymbolName: "sparkles", accessibilityDescription: nil)
    let items = NSMenu()
    items.autoenablesItems = false
    for act in Pastime.allCases {
      addCommand(items, act.title, act.symbol, #selector(previewPastime(_:)))
      items.items.last?.isEnabled = allowsPastime
      items.items.last?.representedObject = act.rawValue
    }
    entry.submenu = items
  }

  @objc func previewPastime(_ item: NSMenuItem) {
    guard let raw = item.representedObject as? String, let act = Pastime(rawValue: raw),
      allowsPastime
    else { return }
    stopSwim(restore: true)
    state.expanded = false
    startPastime(act, now: Date())
  }
}
