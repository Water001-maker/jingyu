import AppKit
import SwiftUI

struct Snapshot: Decodable {
  let pet: Resident?
}

struct Arrival: Decodable {
  let at: Int64
  let item, place: String
}

struct Resident: Decodable {
  let id, name, status, activity, greeting, again, avatar: String
  let destination, eta: String?
  let returned: Arrival?
  var temperament: String?
  var action: String?
  var disposition: Temperament { Temperament(rawValue: temperament ?? "") ?? .balanced }
  var asleep: Bool { status == "在家睡觉" }
  var event: String { id + ":" + String(returned?.at ?? 0) }
}

@MainActor
final class Companion: ObservableObject {
  var director = IdleDirector()
  @Published var clip: IdleClip?
  @Published var resident: Resident?
  @Published var offline = false { didSet { if offline { finishInvitation() } } }
  @Published var connecting = true
  @Published var expanded = true { didSet { if expanded { clip = nil } } }
  @Published var quiet = UserDefaults.standard.bool(forKey: "quiet") {
    didSet {
      UserDefaults.standard.set(quiet, forKey: "quiet")
      if quiet {
        clip = nil
        finishInvitation()
        endComment()
        expanded = false
      }
    }
  }
  @Published var line = ""
  @Published var moving = false { didSet { if moving { clip = nil } } }
  @Published var saving = false
  private var presented = ""
  private var tapped = false
  private var dismissal: Task<Void, Never>?
  private var lastSync: Date?
  let fallback =
    Bundle.main.image(forResource: "blue-spout") ?? NSImage(size: NSSize(width: 64, height: 48))
  @Published var illustrated = PetStyle.load(nil).illustrated {
    didSet { if !loadingStyle { saveStyle() } }
  }
  private var loadingStyle = false
  func saveStyle() {
    PetStyle(form: form, illustrated: illustrated).save(resident?.id)
  }
  var whaleArt = Illustration.whale(.init())
  var avatar: NSImage?
  var image: NSImage { avatar ?? fallback }
  var onOpen: () -> Void = {}
  var onLetter: () -> Void = {}
  var onAck: (Resident) -> Void = { _ in }
  var move: (Bool) -> Void = { _ in }
  var menu: () -> Void = {}
  var play: () -> Void = {}
  var chooseGame: () -> Void = {}
  @Published var arcade = false { didSet { if arcade { clip = nil } } }
  @Published var form = PetStyle.load(nil).form { didSet { clip = nil } }
  @Published var running = false
  @Published var sparkle: Date?
  private var changeTask: Task<Void, Never>?
  func celebrate() {
    guard !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
    changeTask?.cancel()
    sparkle = Date()
    changeTask = Task { [weak self] in
      do { try await Task.sleep(for: .milliseconds(640)) } catch { return }
      self?.sparkle = nil
    }
  }
  @Published var fishScale: CGFloat = 1
  @Published private(set) var spray: Date?
  private var lastSpout = Date.distantPast
  func spout() {
    guard form == .whale, !playing, !quiet, !expanded, !moving, resident?.asleep != true,
      !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion,
      Date().timeIntervalSince(lastSpout) > 7
    else { return }
    lastSpout = Date()
    spray = lastSpout
    Task { [weak self] in
      try? await Task.sleep(for: .seconds(1))
      self?.spray = nil
    }
  }
  var retreat: () -> Void = {}
  var pauseGame: () -> Void = {}
  var closeGame: () -> Void = {}
  var resetGame: () -> Void = {}
  @Published var invitation = false
  @Published var game: GameBadge? { didSet { if game != nil && clip != nil { clip = nil } } }
  var playing: Bool { arcade || (game != nil && game?.count != Fetch.goal) }
  let motor = SwimMotor()
  private var invitationTimeout: Task<Void, Never>?
  private var firstOffer = Date().addingTimeInterval(240)
  var available: Bool {
    guard let r = resident else { return false }
    return !arcade && game == nil && !quiet && !offline && !moving && !connecting && !expanded
      && !saving
      && !r.asleep
      && r.destination == nil && r.returned == nil && r.status == "在家休息"
  }
  func deferPlay(hours: Double, at now: Date = Date()) {
    UserDefaults.standard.set(now.addingTimeInterval(3600 * hours), forKey: "nextInvitation")
  }
  @discardableResult func offer(at now: Date) -> Bool {
    let after = UserDefaults.standard.object(forKey: "nextInvitation") as? Date ?? .distantPast
    guard available, now >= firstOffer, now >= after else { return false }
    dismissal?.cancel()
    tapped = false
    line = ""
    invitation = true
    expanded = true
    deferPlay(hours: 1.5, at: now)
    invitationTimeout = Task {
      try? await Task.sleep(for: .seconds(18))
      if !Task.isCancelled { self.finishInvitation() }
    }
    return true
  }
  func finishInvitation() {
    guard invitation else { return }
    invitationTimeout?.cancel()
    invitation = false
    expanded = false
  }
  func decline() {
    finishInvitation()
    deferPlay(hours: 4)
    retreat()
  }

  @Published private(set) var remark: Remark?
  var chat: () -> Void = {}
  var chatVisible: () -> Bool = { false }
  private(set) var ai = false
  var askScreen: () -> Void = {}
  private(set) var showScreenOption = false
  private(set) var sample = false
  var later: () -> Void = {}
  func comment(
    _ subject: Remark, sample: Bool = false, showScreenOption: Bool = false, ai: Bool = false
  ) {
    self.ai = ai
    dismissal?.cancel()
    self.sample = sample
    self.showScreenOption = showScreenOption
    remark = subject
    line = subject.text
    expanded = true
    dismissal = Task { [weak self] in
      do { try await Task.sleep(for: .seconds(32)) } catch { return }
      self?.endComment()
    }
  }
  func endComment() {
    guard remark != nil else { return }
    dismissal?.cancel()
    ai = false
    remark = nil
    showScreenOption = false
    sample = false
    line = ""
    expanded = false
  }
  func respond() {
    guard let subject = remark else { return }
    if ai {
      chat()
      return
    }
    line = subject.reply
    celebrate()
    dismissal?.cancel()
    dismissal = Task { [weak self] in
      do { try await Task.sleep(for: .seconds(6)) } catch { return }
      self?.endComment()
    }
  }
  var heading: String {
    if remark != nil {
      return sample ? "示例 · 没有读取屏幕" : (resident?.name ?? form.name) + (ai ? " · AI 悄悄话" : " · 悄悄话")
    }
    if invitation { return (resident?.name ?? form.name) + " · 陪我玩" }
    if offline {
      return lastSync.map { "离线 · " + $0.formatted(date: .omitted, time: .shortened) + " 同步" }
        ?? "暂时离线"
    }
    if connecting { return "正在连接海湾" }
    guard let r = resident else { return "鲸语 · 桌面伙伴" }
    if r.returned != nil && line.isEmpty {
      return r.name + (r.destination.map { " · 现在去" + $0 + "了" } ?? " · 旅行归来")
    }
    return r.name + " · " + (r.destination ?? r.status)
  }
  var body: String {
    if invitation { return "你动动鼠标，带我去接球吧！" }
    if !line.isEmpty { return line }
    if offline { return "我在这里等网络回来。" }
    if connecting { return "沿着浪花来啦…" }
    guard let r = resident else { return "登录海湾，接自己的伙伴来。" }
    if let home = r.returned { return "上次从" + home.place + "带回了" + home.item + "！" }
    if let eta = r.eta { return r.activity + "，约 " + eta + " 回家。" }
    return r.activity + "。"
  }

  func receive(_ next: Resident?) {
    let changed = next?.id != resident?.id
    let first = connecting
    if changed || next?.asleep == true { clip = nil }
    if changed {
      let style = PetStyle.load(next?.id)
      loadingStyle = true
      form = style.form
      illustrated = style.illustrated
      loadingStyle = false
      director = IdleDirector()
      firstOffer = Date().addingTimeInterval(240)
      resetGame()
    }
    if changed || next?.status != "在家休息" || next?.returned != nil || next?.destination != nil {
      finishInvitation()
    }
    if changed || first || next?.activity != resident?.activity || next?.event != resident?.event {
      endComment()
      dismissal?.cancel()
      line = ""
      tapped = false
      if changed || first {
        expanded = next == nil && !quiet
      } else if resident?.returned != nil && next?.returned == nil {
        expanded = false
      }
    }
    if next?.avatar != resident?.avatar {
      avatar = next.flatMap { Data(base64Encoded: $0.avatar) }.flatMap { NSImage(data: $0) }
      whaleArt = Illustration.whale(.init(avatar))
    }
    resident = next
    lastSync = Date()
    connecting = false
    offline = false
    guard let r = next else {
      presented = ""
      return
    }
    if !chatVisible() && !playing && r.returned != nil && r.event != presented && !quiet
      && !r.asleep
    {
      presented = r.event
      expanded = true
      dismissal?.cancel()
      dismissal = Task { [weak self] in
        do { try await Task.sleep(for: .seconds(35)) } catch { return }
        guard let self, self.line.isEmpty, !self.invitation else { return }
        self.expanded = false
      }
    }
    if r.asleep && line.isEmpty && changed { expanded = false }
  }

  func clear() {
    resetGame()
    receive(nil)
    lastSync = nil
    expanded = !quiet
  }

  func greet() {
    if chatVisible() {
      chat()
      return
    }
    if remark != nil {
      respond()
      return
    }
    finishInvitation()
    dismissal?.cancel()
    expanded = true
    if offline {
      line = "咕噜，摸到我啦。"
    } else if let r = resident {
      line = tapped ? r.again : r.greeting
    } else {
      line = tapped ? "再挠一下，就要吹泡泡啦。" : "嗨！可以拖着我去桌角。"
    }
    tapped = true
    dismissal = Task {
      try? await Task.sleep(for: .seconds(5))
      guard !Task.isCancelled else { return }
      self.line = ""
      self.tapped = false
      self.expanded = false
    }
  }

  func acknowledge() {
    guard let r = resident, r.returned != nil, !offline, !saving else { return }
    saving = true
    onAck(r)
  }
}

struct FloatingWhale: View {
  @ObservedObject var state: Companion
  @Environment(\.accessibilityReduceMotion) var reduced
  @State private var float = false
  @State private var hovering = false

  var bubble: some View {
    VStack(alignment: .leading, spacing: 5) {
      HStack {
        Image(systemName: state.offline ? "wifi.slash" : "water.waves")
        Text(state.heading).font(.system(size: 12, weight: .semibold)).lineLimit(1)
        Spacer(minLength: 0)
        Button {
          state.finishInvitation()
          state.endComment()
          state.expanded = false
        } label: {
          Image(systemName: "xmark").frame(width: 18, height: 18)
        }.help("稍后再看")
      }.foregroundColor(Color(red: 0.08, green: 0.42, blue: 0.51))
      Text(state.body).font(.system(size: 14, weight: .medium)).lineLimit(2)
        .fixedSize(horizontal: false, vertical: true).minimumScaleFactor(0.88)
      HStack(spacing: 8) {
        if let subject = state.remark {
          if state.sample {
            Button("收起", action: state.endComment)
          } else if state.showScreenOption {
            Button("看屏幕搭话…", action: state.askScreen)
          } else {
            Button("安静一小时", action: state.later)
          }
          Spacer()
          if !state.sample && !state.ai {
            Button(action: state.chat) {
              Image(systemName: "text.bubble.fill").frame(width: 21, height: 22)
            }.help("打字聊聊")
          }
          if state.line != subject.reply {
            Button(subject.answer, action: state.respond).padding(.horizontal, 8).padding(
              .vertical, 4
            )
            .background(Color.seafoam, in: Capsule())
          } else {
            Button("好呀", action: state.endComment)
          }
        } else if state.invitation {
          Button("下次吧", action: state.decline)
          Spacer()
          Button(action: state.play) {
            Label("接球！", systemImage: "figure.volleyball")
              .padding(.vertical, 3).padding(.horizontal, 8)
              .background(Color.yellow.opacity(0.55), in: Capsule())
          }
        } else {
          Button(action: state.onOpen) {
            Label(state.resident == nil ? "打开鲸语" : "回海湾", systemImage: "house.fill")
          }
          Spacer()
          if state.form == .courier || state.resident?.returned != nil {
            Button(action: state.onLetter) {
              Image(systemName: "envelope.fill").frame(width: 22, height: 22)
            }.accessibilityLabel("归航来信").help("看归航来信")
          }
          if state.resident?.returned != nil && !state.offline {
            Button(state.saving ? "同步中…" : "看过了", action: state.acknowledge).disabled(state.saving)
          } else {
            Button(action: state.chooseGame) {
              Text("化形 · 一起玩").padding(.horizontal, 7).padding(.vertical, 4)
                .foregroundColor(.deepSea).background(Color.seafoam, in: Capsule())
            }
          }
        }
      }.foregroundStyle(Color(red: 0.1, green: 0.34, blue: 0.62))
        .font(.system(size: 12, weight: .bold)).padding(.top, 3)
    }
    .buttonStyle(.plain)
    .foregroundColor(Color.deepSea)
    .padding(.horizontal, 13).padding(.vertical, 9)
    .frame(width: 216)
    .background(
      LinearGradient(
        colors: [.white, .shellWhite], startPoint: .topLeading,
        endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 18)
    )
    .overlay(RoundedRectangle(cornerRadius: 18).stroke(Color.deepSea, lineWidth: 1.5))
    .shadow(color: .black.opacity(0.16), radius: 5, y: 3)
  }

  var body: some View {
    VStack(spacing: 4) {
      Spacer(minLength: 0)
      if !state.playing && state.expanded {
        if state.ai {
          Button(action: state.chat) {
            Text(verbatim: state.body).font(.system(size: 14, weight: .medium)).lineSpacing(2)
              .lineLimit(4).fixedSize(horizontal: false, vertical: true).foregroundStyle(
                Color.deepSea
              )
              .padding(.vertical, 9).padding(.horizontal, 13).frame(maxWidth: 214)
              .background(.white, in: RoundedRectangle(cornerRadius: 17))
              .overlay(RoundedRectangle(cornerRadius: 17).stroke(Color.deepSea.opacity(0.18)))
              .shadow(color: .black.opacity(0.17), radius: 4, y: 2)
          }.buttonStyle(.plain).help("点一下回复").transition(
            .move(edge: .bottom).combined(with: .opacity))
        } else {
          bubble
        }
      }
      ZStack(alignment: .bottom) {
        Ellipse().fill(.cyan.opacity(state.fishScale < 1 ? 0 : 0.24)).frame(width: 85, height: 9)
          .blur(radius: 2)
        Group {
          if state.form == .courier {
            CourierView(
              motor: state.motor, asleep: state.resident?.asleep == true && !state.playing,
              carrying: !state.playing
                && (state.resident?.returned != nil && state.expanded || state.invitation),
              waving: !state.playing && (state.expanded || state.moving || state.sparkle != nil),
              running: state.running, reduced: reduced, clip: state.clip)
          } else if state.illustrated {
            IllustratedPet(
              motor: state.motor, art: state.art(state.form), form: state.form,
              asleep: state.resident?.asleep == true, reduced: reduced, running: state.running,
              clip: state.clip)
          } else if state.form == .whale {
            SwimmingWhale(motor: state.motor, image: state.image, reduced: reduced)
          } else {
            WalkingFriend(
              motor: state.motor, form: state.form, reduced: reduced, running: state.running,
              clip: state.clip)
          }
        }
        .frame(width: 119, height: 91).padding(.bottom, 5)
        .shadow(color: .black.opacity(0.15), radius: 3, y: 4)
        .offset(y: !reduced && float && state.form == .whale && state.fishScale == 1 ? -5 : 0)
        .scaleEffect(
          state.fishScale * (!state.playing && !state.line.isEmpty && !reduced ? 1.06 : 1)
        )
        .animation(.spring(response: 0.35, dampingFraction: 0.56), value: state.line)
        .onAppear {
          if !reduced {
            withAnimation(.easeInOut(duration: 1.8).repeatForever()) { float = true }
          }
        }
        .overlay(alignment: .bottom) {
          if let clip = state.clip, !reduced {
            IdleProps(clip: clip)
          }
          if let born = state.sparkle, !state.playing, !reduced {
            ChangeStars(start: born, illustrated: state.illustrated).offset(y: 25)
          }
          if let start = state.spray, state.form == .whale, !reduced, !state.playing, !state.quiet,
            !state.expanded,
            !state.moving, state.resident?.asleep != true
          {
            WaterSpout(start: start, illustrated: state.illustrated).offset(y: -80)
          }
        }
        if !state.playing
          && (state.resident?.asleep == true || state.quiet || state.offline
            || state.resident?.destination != nil)
        {
          let symbol =
            state.offline
            ? "wifi.slash"
            : state.quiet
              ? "bell.slash.fill"
              : state.resident?.asleep == true ? "moon.zzz.fill" : "location.fill"
          Image(systemName: symbol).font(.system(size: 12, weight: .bold)).foregroundColor(.indigo)
            .padding(6).background(.white, in: Circle()).offset(x: 48, y: -66)
        }
      }
      .contentShape(Rectangle())
      .gesture(
        DragGesture(minimumDistance: 0, coordinateSpace: .global).onChanged { value in
          if state.playing { return }
          if !state.moving && hypot(value.translation.width, value.translation.height) > 3 {
            state.finishInvitation()
            state.moving = true
            state.move(true)
          } else if state.moving {
            state.move(true)
          }
        }.onEnded { _ in
          if state.playing { return }
          if state.moving {
            state.moving = false
            state.move(false)
          } else {
            state.greet()
          }
        }
      )
      .accessibilityElement().accessibilityLabel("摸摸" + (state.resident?.name ?? state.form.name))
      .accessibilityAction { if !state.playing { state.greet() } else { state.closeGame() } }
      .onHover {
        hovering = $0
        if $0 { state.spout() }
      }
      .overlay(alignment: .bottomTrailing) {
        if !state.playing && (hovering || state.expanded) {
          Button(action: state.menu) {
            Image(systemName: "ellipsis").font(.system(size: 12, weight: .bold)).frame(
              width: 23, height: 23
            )
            .foregroundColor(.indigo).background(.white, in: Circle())
          }.buttonStyle(.plain).offset(x: 5)
        }
      }
    }.padding(.bottom, 10).frame(width: 236, height: 230)
  }
}

// Keep controls stationary while the whale follows the mouse.
struct ScoreBar: View {
  @ObservedObject var state: Companion
  var body: some View {
    ZStack {
      if let badge = state.game {
        HStack(spacing: 8) {
          HStack(spacing: 4) {
            Image(systemName: "volleyball.fill")
            Text("\(badge.count)/\(Fetch.goal)").monospacedDigit()
          }
          .foregroundStyle(.white).padding(.horizontal, 10).frame(height: 30)
          .background(Color(red: 0.04, green: 0.43, blue: 0.5), in: Capsule())
          Text(badge.text).lineLimit(1).minimumScaleFactor(0.85)
          Spacer(minLength: 0)
          if badge.count == Fetch.goal {
            Button("再来一局", action: state.play).foregroundStyle(Color.blue)
          } else {
            Button(action: state.pauseGame) {
              Image(systemName: badge.paused ? "play.fill" : "pause.fill")
                .frame(width: 28, height: 30).contentShape(Rectangle())
            }.help(badge.paused ? "继续接球" : "暂停接球")
          }
          Button(action: state.closeGame) {
            Image(systemName: "xmark.circle.fill").font(.system(size: 19))
              .frame(width: 28, height: 30).contentShape(Rectangle())
          }.help("结束接球，回到原位")
        }
        .font(.system(size: 13, weight: .semibold)).buttonStyle(.plain)
        .foregroundColor(Color.deepSea)
        .padding(.vertical, 5).padding(.leading, 5).padding(.trailing, 8)
        .frame(width: 310)
        .background(Color.shellWhite, in: Capsule())
        .overlay(Capsule().strokeBorder(Color.deepSea, lineWidth: 1.5))
        .shadow(color: .black.opacity(0.18), radius: 4, y: 2)
      }
    }.frame(width: 326, height: 54)
  }
}
