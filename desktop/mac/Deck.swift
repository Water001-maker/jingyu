import SwiftUI

extension Color {
  static let deepSea = Color(red: 0.08, green: 0.19, blue: 0.29)
  static let seafoam = Color(red: 0.68, green: 0.96, blue: 0.86)
  static let shellWhite = Color(red: 1, green: 0.986, blue: 0.947)
}

private struct Island: View {
  var body: some View {
    Canvas { ctx, size in
      func fill(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ color: Color) {
        ctx.fill(Path(CGRect(x: x, y: y, width: w, height: h)), with: .color(color))
      }
      let ocean = Color(red: 0.09, green: 0.35, blue: 0.47)
      fill(0, 0, size.width, size.height, .deepSea)
      for i in 0..<36 {
        let x = CGFloat(i * 12)
        let y = CGFloat([58, 55, 52, 55, 58, 61][i % 6])
        fill(x, y, 12, 20, ocean)
        fill(x, y + 6, 12, 12, .seafoam.opacity(0.42))
      }
      for (x, y) in [(145, 17), (197, 37), (296, 18), (263, 30), (172, 45)] {
        fill(CGFloat(x) - 4, CGFloat(y), 10, 2, .seafoam)
        fill(CGFloat(x), CGFloat(y) - 4, 2, 10, .seafoam)
      }
      fill(218, 22, 40, 22, .orange)
      fill(222, 17, 32, 32, .orange)
      fill(227, 13, 22, 40, .orange)
      fill(222, 21, 32, 17, .yellow)
      fill(227, 17, 22, 24, .yellow)
      fill(233, 17, 8, 4, .white)
      for (x, y) in [(196, 39), (248, 33)] {
        fill(CGFloat(x), CGFloat(y), 39, 6, .seafoam)
        fill(CGFloat(x + 8), CGFloat(y - 4), 23, 7, .white)
        fill(CGFloat(x + 16), CGFloat(y - 9), 10, 7, .white)
      }
    }
  }
}

struct ReefButton: ButtonStyle {
  let tint: Color
  var chosen = false
  func makeBody(configuration: Configuration) -> some View {
    let face = RoundedRectangle(cornerRadius: 12, style: .continuous)
    configuration.label.contentShape(Rectangle())
      .background(face.fill(chosen ? Color.seafoam : tint))
      .overlay(
        face.strokeBorder(
          chosen ? Color.deepSea : Color.deepSea.opacity(0.15), lineWidth: chosen ? 2 : 1)
      )
      .background(face.fill(Color.deepSea.opacity(0.22)).offset(y: configuration.isPressed ? 0 : 2))
      .offset(y: configuration.isPressed ? 2 : 0)
  }
}

struct PlayDeck: View {
  @ObservedObject var state: Companion
  let choose: (PetForm) -> Void
  let launch: (ArcadeKind?) -> Void
  let close: () -> Void
  @State private var hover: Int?
  private let grid = [GridItem(.flexible(), spacing: 10), GridItem(.flexible())]
  private func heading(_ text: String, _ icon: String) -> some View {
    HStack(spacing: 6) {
      Image(systemName: icon).foregroundColor(Color(red: 0.04, green: 0.49, blue: 0.46))
      Text(text).font(.system(size: 15, weight: .heavy, design: .rounded))
      Spacer()
    }
  }
  private var forms: some View {
    HStack(spacing: 8) {
      ForEach(PetForm.allCases, id: \.self) { f in
        let active = f == state.form
        let i = PetForm.allCases.firstIndex(of: f)!
        Button {
          choose(f)
        } label: {
          VStack(spacing: 1) {
            Image(nsImage: f == .whale ? state.image : f.portrait())
              .resizable().interpolation(.none).scaledToFit().frame(width: 55, height: 43)
            Text(f.name).font(.system(size: 12, weight: .bold))
          }.frame(maxWidth: .infinity).frame(height: 73)
            .overlay(alignment: .topTrailing) {
              if active {
                Image(systemName: "checkmark.circle.fill").font(.system(size: 13, weight: .black))
                  .padding(4)
              }
            }
        }.buttonStyle(
          ReefButton(tint: hover == i ? .seafoam.opacity(0.65) : .white, chosen: active)
        )
        .onHover { hover = $0 ? i : nil }.accessibilityLabel(f.name + (active ? "，当前形态" : "，化形"))
      }
    }
  }
  private func game(
    _ i: Int, _ kind: ArcadeKind?, _ title: String, _ note: String, _ art: [String], _ tint: Color
  ) -> some View {
    Button {
      if i == 7 {
        launch((ArcadeKind.allCases.map(Optional.some) + [nil]).randomElement()!)
      } else {
        launch(kind)
      }
    } label: {
      HStack(spacing: 9) {
        Image(decorative: TileCache.icon(art), scale: 1).resizable().interpolation(.none)
          .scaledToFit().frame(width: 32, height: 32)
        VStack(alignment: .leading, spacing: 3) {
          Text(title).font(.system(size: 14, weight: .bold))
          Text(note).font(.system(size: 11, weight: .medium)).foregroundColor(
            .deepSea.opacity(0.78))
        }.lineLimit(1)
        Spacer(minLength: 0)
      }.padding(.horizontal, 10).frame(height: 54)
    }.buttonStyle(ReefButton(tint: hover == i + 4 ? .seafoam : tint))
      .onHover { hover = $0 ? i + 4 : nil }
  }
  var body: some View {
    VStack(spacing: 0) {
      HStack {
        Text("鲸语游乐岛").font(.system(size: 22, weight: .black, design: .rounded)).tracking(1)
        Spacer()
        Button(action: close) {
          Image(systemName: "xmark").font(.system(size: 12, weight: .heavy))
            .frame(width: 28, height: 28).background(.white.opacity(0.17), in: Circle())
        }.buttonStyle(.plain).accessibilityLabel("关闭")
      }.padding(.horizontal, 19).padding(.bottom, 9).frame(height: 68)
        .foregroundColor(.white).background(Island())
      VStack(spacing: 10) {
        heading("化形", "sparkles")
        forms
        heading("一起玩", "gamecontroller.fill").padding(.top, 6)
        LazyVGrid(columns: grid, spacing: 10) {
          game(0, .run, "横行海岸", "二段跳躲螃蟹", BeachTiles.crab, Color(red: 1, green: 0.90, blue: 0.85))
          game(1, .rain, "流星拾光", "左右移动接星星", BeachTiles.star, Color(red: 1, green: 0.94, blue: 0.74))
          game(
            2, .shells, "贝壳寻宝", "追踪藏起的珍珠", BeachTiles.shell, Color(red: 1, green: 0.89, blue: 0.93))
          game(3, .sling, state.form.name + "弹射", "拉住伙伴救海星", DeckTiles.bow, .seafoam.opacity(0.5))
          game(4, .baseball, "潮汐棒球", "看准时机挥棒", DeckTiles.ball, .white)
          game(5, .dive, "珊瑚潜游", "上下避开珊瑚", DeckTiles.coral, .white)
          game(6, nil, "沙滩接球", "跟随鼠标顶球", DeckTiles.beach, .white)
          game(7, nil, "随便玩玩", "随机挑一款", DeckTiles.dice, Color(red: 0.9, green: 0.9, blue: 1))
        }
      }.padding(.horizontal, 16).padding(.top, 13)
      Spacer(minLength: 0)
    }.frame(width: 378, height: 490)
      .foregroundColor(.deepSea).background(Color.shellWhite)
      .clipShape(RoundedRectangle(cornerRadius: 21, style: .continuous))
      .overlay(
        RoundedRectangle(cornerRadius: 21, style: .continuous).strokeBorder(
          Color.deepSea, lineWidth: 2)
      )
      .environment(\.colorScheme, .light)
  }
}
enum DeckTiles {
  static let bow = [
    "nnn.....nnn", "ncn.....ncn", "ntnnnnnnntn", "non.....non", "nyn.....nyn", ".nyn...nyn.",
    ".noynnnyon.", "..noyyyon..", "...noyon...", "....ntn....", "....nyn....", "....non....",
    "....nnn....",
  ]
  static let ball = [
    "...nnnnn...", "..nwrwwin..", ".nwrrwwiin.", "nwiirwwiiin", "nwwrwwiirrn", "nrrwwiirrin",
    "nwwiiiriiin", "nwiirriiicn", ".niiriiicn.", "..niccccn..", "...nnnnn...",
  ]
  static let coral = [
    "....nnn....", "....nsn....", ".nn.nrn....", "nsn.nrn.nn.", "nrn.nrn.nsn", "nrnnnrn.nrn",
    "nrsrrrn.nrn", ".nnnnrnnnrn", "....nrrrsrn", "....nrnnnn.", "...ntttn...", "..nnnnnnn..",
  ]
  static let beach = [
    "...nnnnn...", "..nggrrrn..", ".nggwwrrrn.", "nggwwwwrrrn", "nggwwttwwwn", "nggwwtttwwn",
    "nwwwttttwwn", "nwwttttcwwn", ".ntttccwwn.", "..ncccwwn..", "...nnnnn...",
  ]
  static let dice = [
    ".nnnnnnnnn.", "nwwwwwwwwwn", "nwaawwwaawn", "nwaawwwaawn", "nwwwwwwwwwn", "nwwwwawwwwn",
    "nwwwwwwwwwn", "nwaawwwaawn", "nwaawwwaawn", "nllllllllln", ".nnnnnnnnn.",
  ]
}

private final class DeckHost: NSHostingView<PlayDeck> {
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

extension App {
  @objc func showDeck() {
    closeChat()
    guard !state.playing, let screen = panel.screen ?? NSScreen.main else { return }
    if deck.isVisible {
      hideDeck()
      return
    }
    stopSwim(restore: true)
    endBall()
    state.endComment()
    state.finishInvitation()
    state.expanded = false
    if !panel.isVisible { panel.orderFrontRegardless() }
    let area = screen.visibleFrame
    let size = deck.frame.size
    let right = panel.frame.midX + 78
    let x = right + size.width <= area.maxX ? right : panel.frame.midX - 78 - size.width
    let y = panel.frame.minY + 55 - size.height / 2
    deck.setFrameOrigin(
      CGPoint(
        x: min(area.maxX - size.width - 6, max(area.minX + 6, x)),
        y: min(area.maxY - size.height - 6, max(area.minY + 6, y))))
    deck.orderFrontRegardless()
  }
  func hideDeck() {
    if deck.isVisible {
      deck.orderOut(nil)
      nextRoam = Date().addingTimeInterval(12)
    }
  }
  func transform(_ form: PetForm) {
    guard !state.playing, state.form != form else { return }
    state.form = form
    UserDefaults.standard.set(form.rawValue, forKey: "desktopForm")
    state.celebrate()
  }
  func prepareDeck() {
    deck.isOpaque = false
    deck.backgroundColor = .clear
    deck.hasShadow = true
    deck.hidesOnDeactivate = false
    deck.level = .floating
    deck.collectionBehavior = panel.collectionBehavior
    deck.isReleasedWhenClosed = false
    deck.contentView = DeckHost(
      rootView: PlayDeck(
        state: state, choose: { [weak self] in self?.transform($0) },
        launch: { [weak self] kind in
          if let kind { self?.openArcade(kind) } else { self?.playBall() }
        }, close: { [weak self] in self?.hideDeck() }))
  }
}
