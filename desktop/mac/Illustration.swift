import AppKit

// All pieces use the same registration frame. Cache rasterized artwork at
// launch or on an avatar change, never parse paths in a draw callback.
@MainActor
struct Illustration {
  let portrait: NSImage
  let pieces: [String: NSImage]

  init(portrait: NSImage) {
    self.portrait = portrait
    pieces = [:]
  }

  init(_ layers: [(String, String)], definitions: String = "") {
    func render(_ paths: String) -> NSImage {
      let svg = #"""
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 264 208" width="264" height="208">
        <defs>
          <linearGradient id="iris" x2="0" y2="1">
            <stop stop-color="#271e4f"/><stop offset=".52" stop-color="#425bbb"/>
            <stop offset=".83" stop-color="#30c5e1"/><stop offset="1" stop-color="#bcfff1"/>
          </linearGradient>
          <linearGradient id="milk" x2=".3" y2="1">
            <stop stop-color="#fffdf9"/><stop offset=".68" stop-color="#fff9f2"/><stop offset="1" stop-color="#c0e6fc"/>
          </linearGradient>
          <radialGradient id="rose">
            <stop stop-color="#ff7096"/><stop offset="1" stop-color="#ff98ad" stop-opacity="0"/>
          </radialGradient>
          \#(definitions)
        </defs>
        <g stroke="#253653" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round">
          \#(paths)
        </g></svg>
        """#
      let size = NSSize(width: 264, height: 208)
      guard let source = NSImage(data: Data(svg.utf8)),
        let cg = source.cgImage(forProposedRect: nil, context: nil, hints: nil)
      else { return NSImage(size: size) }
      return NSImage(cgImage: cg, size: size)
    }
    portrait = render(layers.filter { $0.0 != "blink" }.map(\.1).joined())
    pieces = Dictionary(uniqueKeysWithValues: layers.map { ($0.0, render($0.1)) })
  }

  static func eyes(
    _ x: Int, _ y: Int, spacing: Int, scale: Double = 1, angle: Int = 0,
    closed: Bool = false
  ) -> String {
    let lid = ##"""
      <path d="M-13 3Q-2 14 13 2" fill="none" stroke="#392a49" stroke-width="5"/>
      """##
    let iris = ##"""
      <ellipse rx="15" ry="20" fill="#fffdf9" stroke="none"/>
      <ellipse rx="12.7" ry="18.2" fill="url(#iris)" stroke="#28203f" stroke-width="2.7"/>
      <g stroke="none">
        <ellipse cy="-3" rx="7.4" ry="11.5" fill="#231f49"/>
        <path d="M-11 6Q-3 16 11 5Q8 16 0 16Q-9 15-11 6" fill="#5ce7f3"/>
        <path d="M-5 13L-1 12L0 9L1 12L5 13L1 14L0 17L-1 14Z" fill="#fffeb2"/>
        <circle cx="-5" cy="-9" r="5.4" fill="white"/><circle cx="6.5" cy="3.5" r="2.8" fill="white"/>
        <circle cx="-8" cy="7" r="1.6" fill="white"/>
      </g>
      <path d="M-15 -4C-14 -24 10 -25 15 -7C8 -17 -7 -21 -15 -4Z" fill="#302347" stroke="#302347" stroke-width="2"/>
      """##
    return #"""
      <g transform="translate(\#(x) \#(y)) rotate(\#(angle))">
        <g transform="scale(\#(scale))">\#(closed ? lid : iris)</g>
        <g transform="translate(\#(spacing) 0)">\#(closed ? lid : iris)</g>
      </g>
      """#
  }

  static func cheek(_ x: Int, _ y: Int) -> String {
    #"""
    <g transform="translate(\#(x) \#(y))">
      <ellipse rx="22" ry="11" fill="url(#rose)" stroke="none"/>
      <path d="M-7 -2l-2 4M0 -2l-2 4M7 -2L5 2" stroke="#e85f80" stroke-width="2.1"/>
    </g>
    """#
  }

  enum Top { case bow, sprout, crown, cap, star }
  struct Look {
    var coat = "#32c8c1"
    var top = Top.sprout

    // The WebKit bridge supplies a flattened avatar, including arbitrary
    // user art. Read palette swatches only, without assuming a facing.
    init(_ avatar: NSImage? = nil) {
      guard let cg = avatar?.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return }
      let bitmap = NSBitmapImageRep(cgImage: cg)
      var colors: [Int: Int] = [:]
      var green = 0
      var rose = 0
      var gold = 0
      var white = 0
      var other = 0
      for y in stride(from: 0, to: cg.height, by: 4) {
        for x in stride(from: 0, to: cg.width, by: 4) {
          guard let c = bitmap.colorAt(x: x, y: y)?.usingColorSpace(.sRGB),
            c.alphaComponent > 0.7
          else { continue }
          let r = Int(255 * c.redComponent)
          let g = Int(255 * c.greenComponent)
          let b = Int(255 * c.blueComponent)
          let hi = max(r, g, b)
          let lo = min(r, g, b)
          if y < cg.height / 5 {
            if g > r + 28 && g > b + 20 {
              green += 1
            } else if r > g + 45 && b > g + 15 {
              rose += 1
            } else if r > 205 && g > 140 && b < 115 {
              gold += 1
            } else if lo > 217 {
              white += 1
            } else if hi > 120 {
              other += 1
            }
          } else if hi > 125 && hi - lo > 28 && lo < 202 {
            colors[(r << 16) | (g << 8) | b, default: 0] += 1
          }
        }
      }
      if let main = colors.max(by: { ($0.value, $0.key) < ($1.value, $1.key) }) {
        coat = String(format: "#%06x", main.key)
      }
      if green >= 3 {
        top = .sprout
      } else if rose >= 5 {
        top = .bow
      } else if white > 8 && white > gold {
        top = .cap
      } else if gold > 5 {
        top = .crown
      } else if other > 5 {
        top = .star
      }
    }
  }

  static func ornament(_ top: Top) -> String {
    switch top {
    case .sprout:
      return ##"""
        <path d="M96 50Q99 35 86 29M95 42L107 27" fill="none" stroke="#21535e" stroke-width="7"/>
        <path fill="#58cb84" d="M93 37C73 44 59 30 59 13Q85 10 93 37ZM100 34C100 16 115 5 135 7Q133 35 100 34Z"/>
        <path fill="#bbf67e" stroke="none" d="M62 15Q85 12 90 32Q76 20 62 15M105 27Q112 8 132 10Z"/>
        <path d="M97 48L97 40" stroke="#88e878" stroke-width="3"/>
        """##
    case .bow:
      return ##"""
        <g transform="rotate(-9 95 38)">
        <path fill="#f9799e" d="M91 36C59 3 51 16 58 50Q67 59 93 44C114 58 132 56 131 35Q135 1 91 36Z"/>
        <path d="M67 24Q74 23 80 29M121 24L116 26" fill="none" stroke="#fff2ce"/>
        <path fill="#c84273" d="M94 40L76 36L93 45L111 35Z" stroke="none"/>
        <circle cx="94" cy="40" r="10" fill="#ffc654"/><circle cx="91" cy="37" r="4" fill="white" stroke="none"/>
        </g>
        """##
    case .crown:
      return ##"""
        <path d="M69 46L60 13L81 27L94 6L108 26L130 12L120 46Q95 40 69 46Z" fill="#ffcf46"/>
        <path d="M75 38L70 27M93 30L95 23" stroke="#fff7c6"/>
        <path d="M95 21L103 30L95 39L87 30Z" fill="#fa7197" stroke-width="2.5"/>
        """##
    case .cap:
      return ##"""
        <path d="M61 39C27 18 89 2 119 9C143 12 135 35 124 40Z" fill="url(#milk)"/>
        <path d="M61 35Q93 21 126 34L124 47Q90 34 60 48Z" fill="#406ab6"/>
        <path d="M95 40Q46 62 48 48Q52 38 95 40Z" fill="#334275"/>
        <circle cx="91" cy="32" r="8" fill="#ffdb69" stroke-width="3"/>
        """##
    case .star:
      return ##"""
        <path d="M98 6L109 24L131 27L116 42L119 61L98 52L80 62L83 42L67 28L89 24Z" fill="#ffce5e"/>
        <path d="M98 16L93 30L81 32" stroke="#fff8cd" fill="none"/>
        """##
    }
  }
}
