import AppKit
import SwiftUI

struct SchoolBubble: View {
  let name: String
  let text: String
  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(verbatim: name).font(.system(size: 11, weight: .bold)).lineLimit(1)
        .foregroundStyle(Color(red: 0, green: 0.44, blue: 0.48))
      Text(verbatim: text).font(.system(size: 14, weight: .medium)).lineLimit(3)
        .foregroundStyle(Color.deepSea).fixedSize(horizontal: false, vertical: true)
    }
    .frame(maxWidth: 178, alignment: .leading)
    .padding(.horizontal, 12).padding(.vertical, 9)
    .background(.white, in: RoundedRectangle(cornerRadius: 16))
    .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.deepSea.opacity(0.16)))
    .shadow(color: .black.opacity(0.15), radius: 4, y: 2)
    .allowsHitTesting(false)
  }
}

private struct SchoolFigure: View {
  @ObservedObject var member: SchoolMate
  @Environment(\.accessibilityReduceMotion) var reduced
  var body: some View {
    VStack(spacing: 4) {
      Spacer(minLength: 0)
      if let line = member.line {
        SchoolBubble(name: member.pet.name, text: line)
      }
      ZStack(alignment: .bottom) {
        Ellipse().fill(.cyan.opacity(0.2)).frame(width: 78, height: 8).blur(radius: 2)
        SwimmingWhale(motor: member.motor, image: member.image, reduced: reduced)
          .frame(width: 110, height: 86).padding(.bottom, 6)
          .shadow(color: .black.opacity(0.14), radius: 3, y: 3)
        if member.pet.asleep {
          Image(systemName: "moon.zzz.fill").foregroundStyle(.indigo)
            .padding(5).background(.white, in: Circle()).offset(x: 43, y: -63)
        }
      }
      .accessibilityElement().accessibilityLabel(member.pet.name + "，点一下聊两句，右键管理小队")
    }.padding(.bottom, 10).frame(width: 236, height: 230)
  }
}

// Keep each hit region local to its own fish, even on different displays.
private final class SchoolPanel: NSPanel {
  override var canBecomeKey: Bool { false }
  var press: ((NSEvent.EventType) -> Void)?
  override func sendEvent(_ event: NSEvent) {
    switch event.type {
    case .leftMouseDown, .leftMouseDragged, .leftMouseUp, .rightMouseDown: press?(event.type)
    default: super.sendEvent(event)
    }
  }
}

@MainActor final class SchoolMate: ObservableObject {
  let panel: NSPanel
  let motor = SwimMotor()
  let key: String
  @Published var pet: Resident
  @Published var line: String?
  var image: NSImage
  var drag: (CGPoint, CGPoint)?
  var moved = false
  var route: RoamRoute?
  var start = 0.0
  var nextMove = 0.0

  init(key: String, pet: Resident, image: NSImage, app: App) {
    self.key = key
    self.pet = pet
    self.image = image
    let window = SchoolPanel(
      contentRect: app.panel.frame, styleMask: [.borderless, .nonactivatingPanel],
      backing: .buffered, defer: false)
    panel = window
    window.isOpaque = false
    window.backgroundColor = .clear
    window.hasShadow = false
    window.level = .floating
    window.collectionBehavior = app.panel.collectionBehavior
    window.hidesOnDeactivate = false
    window.ignoresMouseEvents = true
    window.isReleasedWhenClosed = false
    window.contentView = NSHostingView(rootView: SchoolFigure(member: self))
    window.press = { [weak app, weak self] type in
      if let self { app?.schoolPress(self, type) }
    }
    #if SMOKE
      window.alphaValue = 0
    #endif
  }
  func detach() {
    panel.orderOut(nil)
    panel.contentView = nil
  }
  func move(to point: CGPoint, in area: CGRect) {
    let old = panel.frame.origin
    let p = CGPoint(
      x: max(area.minX, min(area.maxX - panel.frame.width, point.x)),
      y: max(area.minY, min(area.maxY - panel.frame.height, point.y)))
    panel.setFrameOrigin(p)
    motor.track(from: old, to: p)
  }
}

@MainActor final class School {
  #if SMOKE
  static let guests = [("guest5", "桃桃", "lively"), ("guest6", "小橘", "curious")]
  #else
  static let guests: [(String,String,String)] = []
  #endif
  static let stories: [[String]] = {
    guard let url = Bundle.main.url(forResource: "school", withExtension: "json"),
      let data = try? Data(contentsOf: url),
      let rows = try? JSONDecoder().decode([[String]].self, from: data)
    else { return [] }
    return rows.filter { $0.count == 4 }
  }()
  var owner: String?
  var keys: [String] = []
  var members: [SchoolMate] = []
  var automatic = true
  var timer: Timer?
  var encounterAfter = 0.0
  var nextChat = 0.0
  var nextLine = 0.0
  var turn = 0
  var recent: [Int] = []
  var lines: [(String, String)] = []
  var speaking: Bool { !lines.isEmpty }
  var now: Double { ProcessInfo.processInfo.systemUptime }
  var request = 0
  func save() {
    guard let owner else { return }
    UserDefaults.standard.set(keys, forKey: "school." + owner)
    UserDefaults.standard.set(!automatic, forKey: "school.manual." + owner)
  }
  func script(_ pets: [Resident], first: String?) -> [(String, String)] {
    let awake = pets.filter { !$0.asleep }
    guard awake.count > 1 else { return [] }
    let i = awake.firstIndex { $0.id == first } ?? turn % awake.count
    let a = awake[i]
    let b = awake[(i + 1) % awake.count]
    let c = awake[(i + 2) % awake.count]
    let topic =
      a.returned != nil ? "returned" : a.destination != nil ? "travel" : a.disposition.rawValue
    let candidates = Self.stories.indices.filter { !recent.contains($0) }
    func pick(_ key: String) -> Int? {
      candidates.filter { Self.stories[$0][0] == key }.randomElement()
    }
    guard let index = pick(topic) ?? pick(a.disposition.rawValue) ?? pick("any") else { return [] }
    turn += 1
    recent = Array((recent + [index]).suffix(6))
    let row = Self.stories[index]
    let opener = row[1].replacingOccurrences(of: "{name}", with: String(b.name.prefix(8)))
      .replacingOccurrences(of: "{place}", with: a.returned?.place ?? a.destination ?? "")
      .replacingOccurrences(of: "{item}", with: a.returned?.item ?? "")
    return [(a.id, opener), (b.id, row[2]), (c.id, row[3])]
  }
}

extension App {
  func arrangeSchool() {
    guard let area = (panel.screen ?? NSScreen.main)?.visibleFrame else { return }
    var occupied = [panel.frame]
    for m in school.members {
      m.route = nil
      m.nextMove = school.now + Double.random(in: 12...22)
      let sign: CGFloat = panel.frame.midX > area.midX ? -1 : 1
      let offsets: [CGFloat] = [sign * 220, -sign * 220, sign * 440, -sign * 440]
      var best = panel.frame.origin
      var score: CGFloat = -1
      for dx in offsets {
        var p = panel.frame.origin
        p.x = max(area.minX, min(p.x + dx, area.maxX - panel.frame.width))
        let gap = occupied.map { abs($0.minX - p.x) }.min() ?? 0
        if gap > score {
          best = p
          score = gap
        }
        if gap >= 210 { break }
      }
      m.panel.setFrameOrigin(best)
      m.motor.track(from: best, to: best, lookRight: best.x < panel.frame.minX)
      occupied.append(m.panel.frame)
    }
  }

  func schoolPress(_ m: SchoolMate, _ type: NSEvent.EventType) {
    let mouse = NSEvent.mouseLocation
    switch type {
    case .rightMouseDown:
      showOptions()
    case .leftMouseDown:
      endSchoolChat()
      m.route = nil
      m.drag = (mouse, m.panel.frame.origin)
      m.moved = false
    case .leftMouseDragged:
      guard let (start, origin) = m.drag,
        let area = NSScreen.screens.first(where: { $0.frame.contains(mouse) })?.visibleFrame
      else { return }
      let delta = CGPoint(x: mouse.x - start.x, y: mouse.y - start.y)
      guard m.moved || hypot(delta.x, delta.y) > 3 else { return }
      m.moved = true
      m.move(to: CGPoint(x: origin.x + delta.x, y: origin.y + delta.y), in: area)
    case .leftMouseUp:
      guard m.drag != nil else { return }
      m.drag = nil
      m.nextMove = school.now + 35
      if !m.moved && !m.pet.asleep { startSchoolChat(first: m.pet.id) }
    default: break
    }
  }

  var schoolFree: Bool {
    panel.isVisible && !state.quiet && !state.offline && !state.playing && !state.moving
      && !state.connecting && !state.saving && !state.expanded && !chatPanel.isVisible
      && !chat.sending && !window.isVisible && !menuOpen && !deck.isVisible && talk.job == nil
      && returnTask == nil && !school.members.contains(where: { $0.drag != nil })
  }
  func endSchoolChat() {
    guard school.speaking else { return }
    school.lines = []
    state.schoolLine = nil
    for m in school.members { m.line = nil }
    school.encounterAfter = school.now + 60
    school.nextChat = school.now + .random(in: 95...150)
  }
  func startSchoolChat(first: String? = nil) {
    guard schoolFree, let main = state.resident else { return }
    endSchoolChat()
    stopSwim(restore: true)
    state.clip = nil
    school.lines = school.script([main] + school.members.map(\.pet), first: first)
    guard school.speaking else { return }
    for m in school.members { m.route = nil }
    advanceSchoolChat()
  }
  func advanceSchoolChat() {
    guard let (speaker, text) = school.lines.first else { return }
    state.schoolLine = speaker == state.resident?.id ? text : nil
    let source = school.members.first { $0.pet.id == speaker }?.panel ?? panel
    let target =
      school.members.first { $0.pet.id == school.lines.dropFirst().first?.0 }?.panel ?? panel
    for m in school.members {
      m.line = m.pet.id == speaker ? text : nil
      if m.pet.asleep { continue }
      let other = m.panel === source ? target : source
      m.motor.track(from: .zero, to: .zero, lookRight: m.panel.frame.midX < other.frame.midX)
    }
    if state.resident?.asleep != true {
      let other =
        panel === source
        ? (target === panel ? school.members.first?.panel ?? target : target) : source
      state.motor.track(from: .zero, to: .zero, lookRight: panel.frame.midX < other.frame.midX)
    }
    school.nextLine = school.now + max(3.4, Double(text.count) * 0.22)
  }
  func schoolTick() {
    guard !school.members.isEmpty else { return }
    let now = school.now
    let visible = panel.isVisible && !state.playing && !signingOut
    let free = visible && schoolFree
    let auto = free && !NSWorkspace.shared.isVoiceOverEnabled && talk.snoozedUntil <= Date()
    if !free { endSchoolChat() }
    if school.speaking && now >= school.nextLine {
      if school.lines.count == 1 {
        endSchoolChat()
      } else {
        school.lines.removeFirst()
        advanceSchoolChat()
      }
    } else if !school.speaking && auto && school.automatic && now >= school.nextChat
      && state.clip == nil && swim == nil
    {
      school.nextChat = now + 25
      startSchoolChat()
    }
    for m in school.members {
      let w = m.panel
      if !visible {
        if w.isVisible { w.orderOut(nil) }
        m.drag = nil
        m.route = nil
        continue
      }
      if !w.isVisible { w.orderFrontRegardless() }
      let hit =
        m.drag != nil
        || CGRect(x: 60, y: 10, width: 116, height: 96).contains(
          w.mouseLocationOutsideOfEventStream)
      if w.ignoresMouseEvents == hit { w.ignoresMouseEvents = !hit }
      guard auto, !anchored, !school.speaking, !m.pet.asleep, !hit,
        !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion, let screen = w.screen
      else {
        if m.route != nil {
          m.route = nil
          m.nextMove = now + 6
        }
        continue
      }
      let others = [panel.frame] + school.members.filter { $0 !== m }.map { $0.panel.frame }
      func crowded(_ p: CGPoint) -> Bool {
        others.contains { abs($0.minX - p.x) < 134 && abs($0.minY - p.y) < 105 }
      }
      if m.route == nil && (now >= m.nextMove || crowded(w.frame.origin)) {
        let route = RoamRoute(from: w.frame.origin, screen: screen.visibleFrame, size: w.frame.size)
        if !crowded(route.to) {
          m.route = route
          m.start = now
        }
      }
      if let route = m.route {
        // A close pass can start the next conversation before the idle deadline.
        if school.automatic && now >= school.encounterAfter && state.resident?.asleep == false
          && state.clip == nil && swim == nil && now < school.nextChat
        {
          let gap = hypot(w.frame.midX - panel.frame.midX, w.frame.midY - panel.frame.midY)
          if (165...245).contains(gap) {
            startSchoolChat(first: m.pet.id)
            continue
          }
        }
        m.move(to: route.point(at: now - m.start), in: screen.visibleFrame)
        if now - m.start >= route.duration {
          m.route = nil
          m.nextMove = now + .random(in: 14...32)
        }
      }
    }
  }
}
