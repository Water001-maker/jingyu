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
  var asleep: Bool { status == "在家睡觉" }
  var event: String { id + ":" + String(returned?.at ?? 0) }
}

@MainActor
final class Companion: ObservableObject {
  @Published var resident: Resident?
  @Published var offline = false
  @Published var connecting = true
  @Published var expanded = true
  @Published var quiet = UserDefaults.standard.bool(forKey: "quiet") {
    didSet {
      UserDefaults.standard.set(quiet, forKey: "quiet")
      if quiet { expanded = false }
    }
  }
  @Published var line = ""
  @Published var moving = false
  @Published var saving = false
  private var presented = ""
  private var tapped = false
  private var dismissal: Task<Void, Never>?
  private var lastSync: Date?
  let fallback =
    Bundle.main.image(forResource: "blue-spout") ?? NSImage(size: NSSize(width: 64, height: 48))
  var avatar: NSImage?
  var image: NSImage { avatar ?? fallback }
  var onOpen: () -> Void = {}
  var onAck: (Resident) -> Void = { _ in }
  var move: (Bool) -> Void = { _ in }
  var menu: () -> Void = {}

  var heading: String {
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
    if !line.isEmpty { return line }
    if offline { return "我在这里等网络回来。" }
    if connecting { return "沿着浪花游过来啦…" }
    guard let r = resident else { return "登录海湾，接自己的鲸鱼来。" }
    if let home = r.returned { return "上次从" + home.place + "带回了" + home.item + "！" }
    if let eta = r.eta { return r.activity + "，约 " + eta + " 回家。" }
    return r.activity + "。"
  }

  func receive(_ next: Resident?) {
    let changed = next?.id != resident?.id
    let first = connecting
    if changed || first || next?.activity != resident?.activity || next?.event != resident?.event {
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
    }
    resident = next
    lastSync = Date()
    connecting = false
    offline = false
    guard let r = next else {
      presented = ""
      return
    }
    if r.returned != nil && r.event != presented && !quiet && !r.asleep {
      presented = r.event
      expanded = true
    }
    if r.asleep && line.isEmpty && changed { expanded = false }
  }

  func clear() {
    receive(nil)
    lastSync = nil
    expanded = !quiet
  }

  func greet() {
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
      if self.resident?.returned == nil || self.quiet || self.resident?.asleep == true {
        self.expanded = false
      }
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
          state.expanded = false
        } label: {
          Image(systemName: "xmark").frame(width: 18, height: 18)
        }.help("稍后再看")
      }.foregroundColor(Color(red: 0.08, green: 0.42, blue: 0.51))
      Text(state.body).font(.system(size: 14, weight: .medium)).lineLimit(2)
        .fixedSize(horizontal: false, vertical: true).minimumScaleFactor(0.88)
      HStack(spacing: 8) {
        Button(action: state.onOpen) {
          Label(state.resident == nil ? "打开鲸语" : "回海湾", systemImage: "house.fill")
        }
        Spacer()
        if state.resident?.returned != nil && !state.offline {
          Button(state.saving ? "同步中…" : "看过了", action: state.acknowledge).disabled(state.saving)
        }
      }.foregroundStyle(Color(red: 0.1, green: 0.34, blue: 0.62))
        .font(.system(size: 12, weight: .bold)).padding(.top, 3)
    }
    .buttonStyle(.plain)
    .foregroundColor(Color(red: 0.11, green: 0.22, blue: 0.35))
    .padding(.horizontal, 13).padding(.vertical, 9)
    .frame(width: 216)
    .background(
      LinearGradient(
        colors: [.white, Color(red: 0.88, green: 0.98, blue: 1)], startPoint: .topLeading,
        endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 18)
    )
    .overlay(RoundedRectangle(cornerRadius: 18).stroke(.white.opacity(0.94), lineWidth: 1.5))
    .shadow(color: .black.opacity(0.16), radius: 5, y: 3)
  }

  var body: some View {
    VStack(spacing: 4) {
      Spacer(minLength: 0)
      if state.expanded { bubble }
      ZStack(alignment: .bottom) {
        Ellipse().fill(.cyan.opacity(0.24)).frame(width: 85, height: 9).blur(radius: 2)
        Image(nsImage: state.image).interpolation(.none).resizable().scaledToFit()
          .frame(width: 119, height: 91).padding(.bottom, 5)
          .shadow(color: .black.opacity(0.15), radius: 3, y: 4)
          .offset(y: !reduced && float ? -5 : 0)
          .rotationEffect(.degrees(state.moving && !reduced ? -12 : 0))
          .scaleEffect(!state.line.isEmpty && !reduced ? 1.06 : 1)
          .animation(.spring(response: 0.35, dampingFraction: 0.56), value: state.moving)
          .animation(.spring(response: 0.35, dampingFraction: 0.56), value: state.line)
          .onAppear {
            if !reduced {
              withAnimation(.easeInOut(duration: 1.8).repeatForever()) { float = true }
            }
          }
        if state.resident?.asleep == true || state.quiet || state.offline
          || state.resident?.destination != nil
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
          if !state.moving && hypot(value.translation.width, value.translation.height) > 3 {
            state.moving = true
            state.move(true)
          } else if state.moving {
            state.move(true)
          }
        }.onEnded { _ in
          if state.moving {
            state.moving = false
            state.move(false)
          } else {
            state.greet()
          }
        }
      )
      .accessibilityElement().accessibilityLabel("摸摸" + (state.resident?.name ?? "小鲸鱼"))
      .accessibilityAction { state.greet() }
      .onHover { hovering = $0 }
      .overlay(alignment: .bottomTrailing) {
        if hovering || state.expanded {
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
