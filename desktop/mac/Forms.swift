import SwiftUI

// The old app stored one global style. Let the first signed-in resident
// inherit it once. Never overwrite another whale's settings at sign-out.
struct PetStyle {
  let form: PetForm
  let illustrated: Bool

  static func load(_ id: String?, defaults: UserDefaults = .standard) -> PetStyle {
    let key = id.map { "petStyle." + $0 }
    if let key, let saved = defaults.dictionary(forKey: key),
      let name = saved["form"] as? String, let form = PetForm(rawValue: name),
      let illustrated = saved["illustrated"] as? Bool
    {
      return PetStyle(form: form, illustrated: illustrated)
    }
    let style = PetStyle(
      form: PetForm(rawValue: defaults.string(forKey: "desktopForm") ?? "") ?? .whale,
      illustrated: !defaults.bool(forKey: "usePixelPet"))
    if let id {
      style.save(id, defaults: defaults)
      defaults.removeObject(forKey: "desktopForm")
      defaults.removeObject(forKey: "usePixelPet")
    }
    return style
  }

  func save(_ id: String?, defaults: UserDefaults = .standard) {
    if let id {
      defaults.set(["form": form.rawValue, "illustrated": illustrated], forKey: "petStyle." + id)
    } else {
      defaults.set(form.rawValue, forKey: "desktopForm")
      defaults.set(!illustrated, forKey: "usePixelPet")
    }
  }
}

enum PetForm: String, CaseIterable {
  case whale, cat, dog, sailor, courier
  var name: String {
    switch self {
    case .whale: "小鱼"
    case .cat: "小猫"
    case .dog: "小狗"
    case .sailor: "小人"
    case .courier: "信使"
    }
  }

  enum Layer { case whole, body, head }
  private struct Frame: Hashable {
    let layer: Layer
    let form: PetForm
    let step: Int
    let blink, wag: Bool
  }
  @MainActor private static var frames: [Frame: NSImage] = [:]
  // A shared 28 x 24 pixel grid keeps foot placement and the catch hitbox stable.
  @MainActor func portrait(
    step: Int = 0, blink: Bool = false, wag: Bool = false, layer: Layer = .whole
  ) -> NSImage {
    if self == .courier { return CourierPose.idle.image }
    let key = Frame(
      layer: layer, form: self, step: layer == .head ? 0 : step,
      blink: layer == .body ? false : blink, wag: layer == .head ? false : wag)
    if let frame = Self.frames[key] { return frame }
    var grid = Array(repeating: Array(repeating: Character("."), count: 28), count: 24)
    func paint(_ x: Int, _ y: Int, _ rows: [String], head: Bool = false) {
      if layer != .whole && head != (layer == .head) { return }
      for (j, row) in rows.enumerated() {
        for (i, pixel) in row.enumerated() where pixel != "." {
          grid[y + j][x + i] = pixel
        }
      }
    }
    let eye = blink ? "dd" : "nW"
    let glint = blink ? (self == .sailor ? "pp" : "ww") : "nn"
    if self == .sailor {
      paint(
        8, 19,
        [
          "nnbbbbbbnn", "nbbbnnbbbn", "nwwn..nwwn", "nmmn..nmmn", "nnnn..nnnn",
        ])
      if step != 0 {
        paint(step == 1 ? 5 : 15, 21, [".nnnn.", "nwwwwn", "nnnnnn"])
      }
      paint(
        5, 13,
        [
          "....nnnnnnnn....",
          "...nwwrrrrwwnn..",
          "..nccwtggtwccn..",
          ".nccnwwrrwwnccn.",
          ".nppnbbwwbbnppn.",
          ".nddnwwwwwwnddn.",
          "..nnnbbbbbbnnnn.",
          "....nnnnnnnn....",
        ])
      paint(
        3, 0,
        [
          ".......nnnnnnnn.....",
          "....nnnwwwwwwwwnn...",
          "...nwwwwwwiiiiiiin..",
          "..nwwwwwwwwnnnwwin..",
          "..nbbbbbbbngygnbbn..",
          ".nnnnnnnnnnnynnnnn..",
          "nttttttttttbbbbbdnn.",
          ".nnnnnnnnnnnnnddddn.",
          "..ndddppdppppnddddn.",
          "..ndppppppppppndddn.",
          "..np\(eye)ppppp\(eye)ppdnppn",
          "..np\(glint)ppppp\(glint)ppddpdn",
          "..nprrppppppprrpndn.",
          "...nppppmmpppppdnn..",
          "....nndppppppdnn....",
          "......nnnnnnnn......",
        ], head: true)
    } else {
      let cat = self == .cat
      paint(
        19, wag ? 9 : 11,
        cat
          ? [
            "....nnn.", "...nwwwn", "...nwiwn", "....nyn.", "....non.", "...noyn.", "..nyyn..",
            "nnoyn...", "nyyn....", "nnn.....",
          ]
          : [
            "..nnnn..", ".nwwwwn.", "nwwiiwwn", "niinnnwn", ".nn.nyyn", "...nyyon", "nnnyyon.",
            "nyyyon..", "nnnnn...",
          ])
      paint(
        7, 13,
        [
          "...nnnnnnnnn....",
          "..nyyyyyyyyonn..",
          ".nwwwwyyyyyyyon.",
          "nwwwwwwyyoyoyyon",
          "nwwwwwiyyoyoyyon",
          "nwwwwwiyyyyyyoon",
          "nwwwwiiyyyyoooon",
          "nnwiinnonnwiionn",
          ".nwwn.nnn.nwwn..",
          ".nwwn.....nwwn..",
          ".nnnn.....nnnn..",
        ])
      if step == 1 { paint(5, 21, [".nnnn...nnnnn...", "nwwwwn.nwwwwn...", "nnnnnn.nnnnnn..."]) }
      if step == 2 {
        paint(9, 21, [".nnnn......nnnn..", "nwwwwn....nwwwwn.", "nnnnnn....nnnnnn."])
      }
      paint(
        6, 14,
        [".nnnnnnnnnnnn.", "ntcttttttttttn", ".nnnnggnttnttn", "....nyynnn.nn.", ".....nn......."])
      paint(
        1, 2,
        cat
          ? [
            "...nnn.........nnn..",
            "..nyyyn.......nyyyn.",
            "..nyryynnnnnnnyrryn.",
            "..nysryyyoyoyyrrsyn.",
            "..nyyyyoyoyoyoyyyyn.",
            ".nyyyyyyyyyyyyyyyyon",
            ".nyyyyyyywwyyyyyyyon",
            ".nyyywwwwwwwwyyyyyon",
            ".nyw\(eye)wwwwww\(eye)wwyoon",
            "nwwi\(glint)wwwwww\(glint)wiwwwn",
            "nnwsswwwrrwwwwsswwnn",
            "nwwwwwmwwmwwmwwwwwwn",
            ".nnwwwwmmwmmwwwwinn.",
            "...nniiiwwwwiiinn...",
            ".....nnnnnnnnnn.....",
          ]
          : [
            "......nnnnnnn.......",
            "...nnnyyyyyyynnn....",
            "..nmmoyyywwyyyommn..",
            ".nmmoyyywwwyyyoommn.",
            "nmmoyyyywwwyyyyoommn",
            "nmmyyyywwwwyyyyyommn",
            "nmmyyyyywwwyyyyyommn",
            "nmny\(eye)yywwww\(eye)yyynmn",
            "nnny\(glint)ywwwwww\(glint)yyynn",
            ".nysswwwnnnnwwwssyn.",
            ".nwwwwwwnnnwwwwwwwn.",
            ".nwwwwmnwwnmwwwwwwn.",
            "..nwwwwnnnnwwwwwin..",
            "...nniiiirrriiinn...",
            ".....nnnnrrnnnn.....",
          ], head: true)
    }
    let tile = TileCache.get(grid.map { String($0) })
    let frame = NSImage(
      cgImage: TileCache.expanded(tile), size: CGSize(width: tile.width, height: tile.height))
    Self.frames[key] = frame
    return frame
  }
}

struct WalkingFriend: View {
  @ObservedObject var motor: SwimMotor
  let form: PetForm
  let reduced: Bool
  let running: Bool
  var clip: IdleClip?
  var body: some View {
    TimelineView(.animation(minimumInterval: 1 / 10, paused: reduced)) { timeline in
      let pose = motor.pose
      let t = reduced ? 0 : timeline.date.timeIntervalSinceReferenceDate
      let walking = !reduced && (running || pose.effort > 0.08)
      let step = walking ? [1, 0, 2, 0][Int(t * 9) % 4] : 0
      let blink = clip?.dozing == true || Int(t * 10) % 43 == 42
      let body = form.portrait(step: step, wag: Int(t * 3) % 2 == 1, layer: .body)
      let head = form.portrait(blink: blink, layer: .head)
      let peek = reduced ? CGPoint.zero : pose.peek
      ZStack {
        Image(nsImage: body).resizable().interpolation(.none)
        Image(nsImage: head).resizable().interpolation(.none)
          .rotationEffect(.degrees(peek.y * 14), anchor: UnitPoint(x: 0.44, y: 0.62))
          .offset(x: peek.x * (pose.right ? -7 : 7), y: -peek.y * 3)
      }
      .frame(width: 105, height: 90)
      .scaleEffect(x: pose.right ? -1 : 1, y: 1)
      .rotationEffect(.degrees(peek.x * 2.4), anchor: .bottom)
      .rotationEffect(.degrees(reduced ? 0 : pose.pitch * (pose.right ? -0.38 : 0.38)))
      .offset(y: step == 0 ? 0 : -3)
    }.allowsHitTesting(false)
  }
}

struct ChangeStars: View {
  let start: Date
  let illustrated: Bool
  var body: some View {
    TimelineView(.animation(minimumInterval: 1 / 30)) { clock in
      Canvas { context, size in
        let t = min(1, max(0, clock.date.timeIntervalSince(start) / 0.64))
        context.opacity = 1 - t * t
        for i in 0..<11 {
          let angle = Double(i) * 2.4
          if illustrated {
            let x = size.width / 2 + cos(angle) * (59 + 31 * t)
            let y = size.height / 2 + sin(angle) * (43 + 23 * t) - 5 * t
            let r: CGFloat = i.isMultiple(of: 2) ? 7 : 4
            var star = Path()
            star.move(to: CGPoint(x: x, y: y - r))
            for j in 1...4 {
              let a = Double(j - 1) * .pi / 2
              star.addQuadCurve(
                to: CGPoint(x: x + cos(a) * r, y: y + sin(a) * r),
                control: CGPoint(x: x, y: y))
            }
            context.stroke(star, with: .color(.white), lineWidth: 1.4)
            context.fill(star, with: .color(i.isMultiple(of: 2) ? .orange : .teal))
            continue
          }
          let x = (size.width / 2 + cos(angle) * (27 + 61 * t)).rounded()
          let y = (size.height / 2 + sin(angle) * (21 + 38 * t) - 10 * t).rounded()
          let color: Color = i % 2 == 0 ? .yellow : .seafoam
          for d in [2.0, 0.0] {
            let style: GraphicsContext.Shading = .color(d == 0 ? color : .deepSea)
            context.fill(
              Path(CGRect(x: x - 6 - d / 2, y: y - 1 - d / 2, width: 12 + d, height: 2 + d)),
              with: style)
            context.fill(
              Path(CGRect(x: x - 1 - d / 2, y: y - 6 - d / 2, width: 2 + d, height: 12 + d)),
              with: style)
          }
        }
      }
    }.frame(width: 200, height: 147).allowsHitTesting(false)
  }
}
