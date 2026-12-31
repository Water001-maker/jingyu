import SwiftUI

final class PetMenuPanel: NSPanel {
  static let size = CGSize(width: 246, height: 283)
  override var canBecomeKey: Bool { true }
  override var canBecomeMain: Bool { false }
  override func cancelOperation(_ sender: Any?) { orderOut(nil) }
  override func resignKey() {
    super.resignKey()
    if isVisible { orderOut(nil) }
  }

  static func placement(pet: CGRect, area: CGRect) -> CGRect {
    let bounds = area.insetBy(dx: 8, dy: 8)
    let left = pet.midX - 76 - size.width
    let right = pet.midX + 76
    var x = right <= bounds.maxX - size.width ? right : left
    var y = pet.minY + 60 - size.height / 2
    if x < bounds.minX {
      x = pet.midX - size.width / 2
      y = pet.minY + 120
      if y + size.height > bounds.maxY { y = pet.minY - size.height }
    }
    return CGRect(
      x: max(bounds.minX, min(x.rounded(), bounds.maxX - size.width)),
      y: max(bounds.minY, min(y.rounded(), bounds.maxY - size.height)),
      width: size.width, height: size.height)
  }
}

private final class MenuHost: NSHostingView<PetMenu> {
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

enum PetCommand {
  case profile, pin, quiet, more, chat, look, island, bay, games, talk, school
}

private struct MenuPress: ButtonStyle {
  var tint: Color = .clear
  var active = false
  var radius: CGFloat = 10
  func makeBody(configuration: Configuration) -> some View {
    Face(label: configuration.label, style: self, down: configuration.isPressed)
  }
  private struct Face: View {
    let label: ButtonStyleConfiguration.Label
    let style: MenuPress
    let down: Bool
    @State private var hover = false
    var body: some View {
      let shape = RoundedRectangle(cornerRadius: style.radius, style: .continuous)
      label.contentShape(Rectangle())
        .background(shape.fill(style.active ? Color.seafoam : style.tint))
        .overlay(
          shape.fill(Color.teal.opacity(down ? 0.22 : hover ? 0.10 : 0)).allowsHitTesting(false)
        )
        .overlay(
          shape.strokeBorder(Color.deepSea.opacity(hover || style.active ? 0.24 : 0))
            .allowsHitTesting(false)
        )
        .offset(y: down ? 1 : 0)
        .onHover { hover = $0 }
    }
  }
}

private struct PetMenu: View {
  @ObservedObject var state: Companion
  let pinned: Bool
  let schoolStatus: String
  let talkStatus: String
  let choose: (PetCommand) -> Void

  private static let bubble = [
    "...nnnnnnnnnn...", "..nwwwwwwwwwwn..", ".nwiiccccccccin.", ".niccccccccccctn",
    ".niccccccccccctn", ".nicnncnncnncctn",
    ".nicnncnncnncctn", ".niccccccccccctn",
    ".ntccccccccccctn", "..ntttttttttttn.", "...nnnctnnnnnn..", ".....ntn........",
    "....nnn.........",
  ]
  private static let monitor = [
    "..nnnnnnnnnnnn..", ".niiiiiiiiiiiin.", ".niccccccggcccn.", ".nicccccgyygccn.",
    ".niccciccggcccn.", ".niciiwiccicccn.", ".nibbbiibbbiibn.", ".nbttttttttttbn.",
    ".niiiiiiiiiiiin.", "..nnnnnnnnnnnn..", "......nbbn......", ".....niiiin.....",
    "....nnnnnnnn....",
  ]
  private static let gamepad = [
    ".......nn.......", ".......n........", "..nnnnnnnnnnnn..", ".nwgggggggggggn.",
    ".nggnggggggrggn.", "nggnnngggglggtgn", "ngggnggggggrgggn", "nggggggggggggggn",
    "nyyyyyyyyyyyyyyn", "nyyyynnnnnnyyyyn", "noyyn......nyyon", ".nnn........nnn.",
    "................",
  ]
  private var status: String {
    if state.offline { return "暂时离线" }
    if state.connecting { return "同步中…" }
    return state.resident?.destination ?? state.resident?.status ?? "未登录"
  }
  private func tool(_ command: PetCommand, _ icon: String, _ title: String, active: Bool = false)
    -> some View
  {
    Button {
      choose(command)
    } label: {
      Image(systemName: icon).font(.system(size: 13, weight: .semibold))
        .frame(width: 28, height: 28)
    }
    .buttonStyle(MenuPress(tint: .white.opacity(0.76), active: active, radius: 14))
    .help(title).accessibilityLabel(title)
  }
  private var header: some View {
    HStack(spacing: 5) {
      Button {
        choose(.profile)
      } label: {
        HStack(spacing: 6) {
          Image(nsImage: state.portrait(state.form))
            .resizable().interpolation(state.form == .courier ? .high : .none)
            .scaledToFit().frame(
              width: 44, height: 40)
          VStack(alignment: .leading, spacing: 2) {
            Text(state.resident?.name ?? "鲸语").font(.system(size: 15, weight: .bold))
            HStack(spacing: 3) {
              Text(status)
              Image(systemName: "chevron.right").font(.system(size: 8, weight: .bold))
            }.font(.system(size: 11, weight: .medium)).foregroundStyle(Color.deepSea.opacity(0.72))
          }
          Spacer(minLength: 0)
        }.frame(height: 44)
      }.buttonStyle(MenuPress()).help("看看近况").accessibilityHint("看看近况")
      tool(.pin, pinned ? "pin.fill" : "pin", pinned ? "恢复自由游动" : "固定在这里", active: pinned)
      tool(
        .quiet, state.quiet ? "bell.slash.fill" : "bell", state.quiet ? "恢复提醒" : "免打扰",
        active: state.quiet)
      tool(.more, "ellipsis", "更多操作")
    }.padding(.horizontal, 12).frame(height: 60)
  }
  private func shortcut(_ command: PetCommand, _ text: String, _ pixels: [String], _ tint: Color)
    -> some View
  {
    Button {
      choose(command)
    } label: {
      VStack(spacing: 4) {
        if state.form == .courier {
          let symbol =
            command == .chat
            ? "bubble.left.and.text.bubble.right.fill"
            : command == .look ? "display" : "gamecontroller.fill"
          let color = command == .chat ? Color.teal : command == .look ? Color.blue : Color.orange
          Image(systemName: symbol).symbolRenderingMode(.hierarchical)
            .font(.system(size: 22, weight: .bold)).foregroundStyle(color)
            .frame(width: 32, height: 26)
        } else {
          Image(decorative: TileCache.icon(pixels), scale: 1).resizable().interpolation(.none)
            .frame(width: 32, height: 26)
        }
        Text(text).font(.system(size: 12, weight: .semibold))
      }.frame(maxWidth: .infinity).frame(height: 62)
    }.buttonStyle(MenuPress(tint: tint, radius: 13))
  }
  private func row(_ command: PetCommand, _ icon: String, _ title: String, _ detail: String = "")
    -> some View
  {
    Button {
      choose(command)
    } label: {
      HStack(spacing: 9) {
        Image(systemName: icon).font(.system(size: 14, weight: .semibold)).frame(width: 19)
          .foregroundStyle(Color(red: 0, green: 0.47, blue: 0.49))
        Text(title).font(.system(size: 13, weight: .semibold))
        Spacer()
        Text(detail).font(.system(size: 11, weight: .medium)).foregroundStyle(
          Color.deepSea.opacity(0.65))
        Image(systemName: "chevron.right").font(.system(size: 10, weight: .bold))
          .foregroundStyle(Color.deepSea.opacity(0.5))
      }.padding(.horizontal, 9).frame(height: 35)
    }.buttonStyle(MenuPress())
  }
  var body: some View {
    let frame = RoundedRectangle(cornerRadius: 21, style: .continuous)
    VStack(spacing: 0) {
      header
      HStack(spacing: 6) {
        shortcut(.chat, "聊一聊", Self.bubble, .seafoam.opacity(0.56))
        shortcut(.look, "看桌面", Self.monitor, Color(red: 0.85, green: 0.93, blue: 1))
        shortcut(.island, "化形与游戏", Self.gamepad, Color(red: 1, green: 0.92, blue: 0.79))
      }.padding(.horizontal, 11)
      VStack(spacing: 0) {
        row(.bay, "water.waves", "我的海湾")
        row(.school, "bubble.left.and.bubble.right.fill", "鲸鱼小队", schoolStatus)
        row(.games, "play.circle", "快速开始", "\(ArcadeKind.allCases.count + 1) 款游戏")
        row(.talk, "bubble.left.and.bubble.right", "主动搭话", talkStatus)
      }.padding(.horizontal, 9).padding(.top, 8)
    }
    .padding(.bottom, 13).lineLimit(1).foregroundStyle(Color.deepSea)
    .frame(width: PetMenuPanel.size.width, height: PetMenuPanel.size.height)
    .background(
      LinearGradient(
        stops: [
          .init(color: Color(red: 0.82, green: 0.98, blue: 0.95), location: 0),
          .init(color: .white, location: 0.42), .init(color: .white, location: 1),
        ], startPoint: .top, endPoint: .bottom), in: frame
    )
    .overlay(frame.strokeBorder(Color.deepSea.opacity(0.18), lineWidth: 1).allowsHitTesting(false))
    .environment(\.colorScheme, .light)
  }
}

extension App {
  func showOptions() {
    if state.playing || NSWorkspace.shared.isVoiceOverEnabled {
      options.popUp(positioning: nil, at: NSEvent.mouseLocation, in: nil)
      return
    }
    guard !state.moving, let screen = panel.screen ?? NSScreen.main else { return }
    let area = screen.visibleFrame
    if area.height < PetMenuPanel.size.height + 16 || area.width < PetMenuPanel.size.width + 16 {
      options.popUp(positioning: nil, at: NSEvent.mouseLocation, in: nil)
      return
    }
    stopSwim(restore: true)
    hideDeck()
    closeChat()
    quickMenu.isOpaque = false
    quickMenu.backgroundColor = .clear
    quickMenu.hasShadow = true
    quickMenu.hidesOnDeactivate = false
    quickMenu.level = .floating
    quickMenu.collectionBehavior = panel.collectionBehavior
    quickMenu.isReleasedWhenClosed = false
    quickMenu.setFrame(PetMenuPanel.placement(pet: panel.frame, area: area), display: false)
    updatePetMenu()
    #if SMOKE
      quickMenu.orderFrontRegardless()
    #else
      quickMenu.makeKeyAndOrderFront(nil)
    #endif
  }

  func updatePetMenu() {
    let paused = talk.snoozedUntil > Date() || state.quiet
    let label = paused ? "已暂停" : (chat.automatic ? "AI 已开启" : "本地问候")
    let view = PetMenu(
      state: state, pinned: anchored,
      schoolStatus: school.members.isEmpty ? "邀请伙伴" : "共 \(school.members.count + 1) 只",
      talkStatus: label,
      choose: { [weak self] command in self?.choosePetCommand(command) })
    if let host = quickMenu.contentView as? MenuHost {
      host.rootView = view
    } else {
      quickMenu.contentView = MenuHost(rootView: view)
    }
  }

  func choosePetCommand(_ command: PetCommand) {
    if command != .pin && command != .quiet { quickMenu.orderOut(nil) }
    switch command {
    case .profile: checkIn()
    case .chat: openChat()
    case .look: lookNow()
    case .island: showDeck()
    case .bay: openBay()
    case .games, .talk, .more, .school:
      let list = NSMenu()
      if command == .school {
        populateSchool(list)
      } else if command == .games {
        populateGames(list)
      } else if command == .talk {
        populateTalk(list)
      } else {
        addPastimeMenu(list)
        addCommand(list, "归航来信", "envelope.open.fill", #selector(showLetter))
        addCommand(list, "看看近况", "info.circle", #selector(checkIn))
        addCommand(list, "立即同步", "arrow.triangle.2.circlepath", #selector(refresh))
        list.addItem(.separator())
        addCommand(list, "暂时隐藏", "eye.slash", #selector(toggle))
        addCommand(list, "退出鲸语桌宠", "power", #selector(quit))
      }
      menuOpen = true
      defer { menuOpen = false }
      list.popUp(positioning: nil, at: NSEvent.mouseLocation, in: nil)
    case .pin:
      toggleRoaming()
      updatePetMenu()
    case .quiet:
      mute()
      updatePetMenu()
    }
  }

  func addCommand(_ menu: NSMenu, _ title: String, _ symbol: String, _ command: Selector) {
    let item = menu.addItem(withTitle: title, action: command, keyEquivalent: "")
    item.target = self
    item.image = NSImage(systemSymbolName: symbol, accessibilityDescription: nil)
  }
}
