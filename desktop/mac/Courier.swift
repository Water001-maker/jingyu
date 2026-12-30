import SwiftUI

// Rows share a baseline. Align the head for the idle/blink pair so the
// mailbag and the feet stay still while changing facial expression.
enum CourierPose: Int, CaseIterable {
  case idle, blink, wave, stride, pass, home

  @MainActor private static let atlas: [NSImage] = {
    guard let source = Bundle.main.image(forResource: "Courier"),
      let sheet = source.cgImage(forProposedRect: nil, context: nil, hints: nil)
    else { return [] }
    let w = sheet.width / 3
    let h = sheet.height / 2
    return allCases.map { pose in
      let i = pose.rawValue
      let rect = CGRect(x: (i % 3) * w, y: (i / 3) * h, width: w, height: h)
      guard let tile = sheet.cropping(to: rect),
        let surface = CGContext(
          data: nil, width: w, height: h, bitsPerComponent: 8,
          bytesPerRow: w * 4, space: CGColorSpaceCreateDeviceRGB(),
          bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            | CGBitmapInfo.byteOrder32Big.rawValue),
        let pixel = surface.data?.assumingMemoryBound(to: UInt8.self)
      else { return source }
      surface.draw(tile, in: CGRect(x: 0, y: 0, width: w, height: h))
      // Cut out the faint glow around the sprite on dark desktops. Apply
      // coverage to premultiplied color channels once when loading the atlas.
      for j in Swift.stride(from: 0, to: w * h * 4, by: 4) {
        let alpha = Int(pixel[j + 3])
        let coverage = min(255, max(0, (alpha - 78) * 255 / 164))
        for k in 0..<3 {
          pixel[j + k] = UInt8(min(255, Int(pixel[j + k]) * coverage / max(1, alpha)))
        }
        pixel[j + 3] = UInt8(coverage)
      }
      guard let cg = surface.makeImage() else { return source }
      return NSImage(cgImage: cg, size: CGSize(width: w, height: h))
    }
  }()

  @MainActor var image: NSImage {
    Self.atlas.isEmpty ? Illustration.sailor.portrait : Self.atlas[rawValue]
  }

  var centerOffset: CGFloat {
    switch self {
    case .idle: -16
    case .blink: -8
    case .wave, .home: 0
    case .stride: -31
    case .pass: -37
    }
  }

  static func select(
    time: Double, motion: SwimPose, asleep: Bool, carrying: Bool, waving: Bool,
    running: Bool, reduced: Bool
  ) -> CourierPose {
    if asleep { return .blink }
    if carrying { return .home }
    if waving { return .wave }
    if reduced { return .idle }
    if running || motion.effort > 0.08 {
      return cos(motion.phase * 2) > 0 ? .stride : .pass
    }
    return time.truncatingRemainder(dividingBy: 4.8) > 4.63 ? .blink : .idle
  }
}

struct CourierView: View {
  @ObservedObject var motor: SwimMotor
  let asleep, carrying, waving, running, reduced: Bool
  var clip: IdleClip?

  var body: some View {
    let motion = motor.pose
    let peek = reduced || asleep ? CGPoint.zero : motion.peek
    TimelineView(.animation(minimumInterval: 1 / 12, paused: reduced || asleep)) { clock in
      let pose =
        clip.flatMap { $0.pose(at: $0.progress) }
        ?? CourierPose.select(
          time: clock.date.timeIntervalSinceReferenceDate,
          motion: motion, asleep: asleep, carrying: carrying, waving: waving, running: running,
          reduced: reduced)
      let walking = pose == .stride || pose == .pass
      let right = walking && motion.right
      let lift = walking ? 2.5 * abs(sin(motion.phase)) : 0
      Image(nsImage: pose.image).resizable().interpolation(.high)
        .frame(width: 106, height: 106)
        .offset(x: pose.centerOffset * 106 / 512)
        .scaleEffect(x: right ? -1 : 1, y: 1)
        .rotationEffect(.degrees(peek.x * 5), anchor: .bottom)
        .offset(x: 3 * peek.x, y: -6 - lift - 3 * peek.y)
        .transaction { $0.animation = nil }
    }
    .allowsHitTesting(false)
  }
}

struct HarborLetter: View {
  let illustration: NSImage
  let resize: (Bool) -> Void
  let arrival: Arrival?
  let close: () -> Void
  @State private var page = 0
  @State private var artOnly = false
  @Environment(\.accessibilityReduceMotion) private var reduced

  private var lines: [String] {
    let first =
      arrival.map { "从\($0.place)回来啦。你看，给你带了\($0.item)！" }
      ?? "刚才在码头，我等了好久，才等到这阵风。"
    return [
      first, "本来想把晚霞也装进信封，可它总从指缝里溜走。",
      "所以……下次退潮的时候，陪我一起去看吧？",
    ]
  }
  var body: some View {
    GeometryReader { proxy in
      ZStack(alignment: .topTrailing) {
        VStack(spacing: 0) {
          Button {
            artOnly.toggle()
            resize(artOnly)
          } label: {
            Image(nsImage: illustration).resizable().interpolation(.high).scaledToFill()
              .frame(
                width: proxy.size.width,
                height: (proxy.size.width * 9 / 16).rounded()
              )
              .clipped().contentShape(Rectangle())
          }.accessibilityLabel(artOnly ? "显示对白" : "隐藏对白")
          if !artOnly {
            HStack(spacing: 15) {
              VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 8) {
                  Image(systemName: "envelope.open.fill").foregroundColor(
                    Color(red: 1, green: 0.8, blue: 0.58))
                  Text("海湾信使").font(.system(size: 14, weight: .bold))
                  Text("·  归航来信").foregroundStyle(.white.opacity(0.7)).font(.system(size: 13))
                }
                Text(verbatim: lines[page]).font(.system(size: 16, weight: .medium, design: .serif))
                  .lineLimit(2).minimumScaleFactor(0.8).id(page)
              }
              Spacer(minLength: 0)
              Button {
                if page + 1 == lines.count { close() } else { page += 1 }
              } label: {
                Label(page + 1 == lines.count ? "收起" : "继续", systemImage: "chevron.right")
                  .font(.system(size: 13, weight: .semibold))
                  .padding(.horizontal, 15).padding(.vertical, 9)
                  .background(Color.white.opacity(0.15), in: Capsule())
              }.keyboardShortcut(.defaultAction)
            }.padding(.horizontal, 22).frame(height: 106)
              .background(
                LinearGradient(
                  colors: [
                    Color(red: 0.12, green: 0.18, blue: 0.33),
                    Color(red: 0.25, green: 0.24, blue: 0.42),
                  ], startPoint: .leading, endPoint: .trailing))
          }
        }
        Button(action: close) {
          Image(systemName: "xmark").font(.system(size: 13, weight: .bold)).frame(
            width: 30, height: 30
          )
          .background(Color.black.opacity(0.4), in: Circle())
        }.keyboardShortcut(.cancelAction).accessibilityLabel("收起归航来信").padding(12)
      }.buttonStyle(.plain).foregroundColor(.white)
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        .animation(reduced ? nil : .easeInOut(duration: 0.2), value: page)
    }
  }
}

private final class LetterHost: NSHostingView<HarborLetter> {
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

extension App {
  @objc func showLetter() {
    guard !state.playing, let area = (panel.screen ?? NSScreen.main)?.visibleFrame,
      let illustration = Bundle.main.image(forResource: "Letter")
    else { return }
    closeChat()
    hideDeck()
    stopSwim(restore: true)
    talk.cancelJob()
    state.endComment()
    state.finishInvitation()
    state.expanded = false
    let w = min(724, area.width - 32, max(0, area.height - 138) * 16 / 9)
    guard w > 0 else { return }
    let size = CGSize(width: w, height: (w * 9 / 16).rounded() + 106)
    letter.isOpaque = false
    letter.hasShadow = true
    letter.backgroundColor = .clear
    letter.isReleasedWhenClosed = false
    letter.level = .floating
    letter.hidesOnDeactivate = false
    letter.collectionBehavior = panel.collectionBehavior
    letter.setFrame(
      CGRect(
        x: area.midX - size.width / 2, y: area.midY - size.height / 2, width: w, height: size.height
      ), display: false)
    letter.contentView = LetterHost(
      rootView: HarborLetter(
        illustration: illustration,
        resize: { [weak self] artOnly in
          guard let self else { return }
          let height = size.height - (artOnly ? 106 : 0)
          self.letter.setFrame(
            CGRect(x: area.midX - w / 2, y: area.midY - height / 2, width: w, height: height),
            display: true)
        }, arrival: state.resident?.returned, close: { [weak self] in self?.letter.orderOut(nil) }))
    #if SMOKE
      letter.orderFrontRegardless()
    #else
      letter.makeKeyAndOrderFront(nil)
    #endif
  }
}
