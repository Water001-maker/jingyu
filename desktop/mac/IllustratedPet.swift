import SwiftUI

extension Companion {
  func art(_ form: PetForm) -> Illustration {
    switch form {
    case .whale: whaleArt
    case .cat: .kitten
    case .dog: .puppy
    case .sailor: .sailor
    case .courier: Illustration(portrait: CourierPose.idle.image)
    }
  }
  func portrait(_ form: PetForm) -> NSImage {
    if illustrated { return art(form).portrait }
    return form == .whale ? image : form.portrait()
  }
}

struct IllustratedPet: View {
  @ObservedObject var motor: SwimMotor
  let art: Illustration
  let form: PetForm
  let asleep: Bool
  let reduced: Bool
  let running: Bool
  var clip: IdleClip?

  var body: some View {
    let pose = motor.pose
    let still = reduced || asleep
    let peek = still ? CGPoint.zero : pose.peek
    let effort = still ? 0 : pose.effort
    let isWhale = form == .whale
    TimelineView(.animation(minimumInterval: 1 / 15, paused: still)) { timeline in
      let time = still ? 0 : timeline.date.timeIntervalSinceReferenceDate
      let closed =
        asleep || clip?.dozing == true || time.truncatingRemainder(dividingBy: 4.3) > 4.14
      let beat = sin(time * 2.7)
      let walk = !still && !isWhale && (running || effort > 0.08)
      let stride = walk ? sin(pose.phase) : 0
      Canvas { ctx, size in
        let mirror: CGFloat = pose.right ? -1 : 1
        ctx.translateBy(
          x: size.width / 2 + (isWhale ? peek.x * 9 : 0),
          y: size.height / 2 - (isWhale ? peek.y * 6 : abs(stride) * 3))
        let scale = 91.0 / 208
        ctx.scaleBy(x: mirror * scale, y: scale)
        if isWhale {
          if effort > 0.12 { drawWake(in: &ctx, pose: pose, power: effort, width: 264, unit: 2) }
          let turn = still ? 0 : pose.turn
          let pitch = still ? 0 : pose.pitch + peek.y * 14 + sin(pose.phase) * effort * 3 + turn * 6
          ctx.rotate(by: .degrees(pitch))
          ctx.scaleBy(x: 1 - 0.22 * turn, y: 1 + 0.06 * turn)
        } else if !still {
          ctx.rotate(by: .degrees(-pose.pitch * 0.32 + mirror * peek.x * 2))
        }
        ctx.translateBy(x: -132, y: -104)
        // The joints are in the original illustration coordinates. The tail
        // pivots behind the body; the face and its highlights stay intact.
        func layer(
          _ key: String, angle: Double = 0, pivot: CGPoint = .zero,
          dx: CGFloat = 0, dy: CGFloat = 0
        ) {
          guard let image = art.pieces[key] else { return }
          var part = ctx
          part.translateBy(x: pivot.x + dx, y: pivot.y + dy)
          part.rotate(by: .degrees(angle))
          part.translateBy(x: -pivot.x, y: -pivot.y)
          part.draw(
            Image(nsImage: image).interpolation(.high),
            in: CGRect(x: 0, y: 0, width: 264, height: 208))
        }
        let wave = sin(pose.phase - 0.8) * effort
        layer(
          "tail", angle: isWhale ? beat * 3 + wave * 10 : beat * 9,
          pivot: CGPoint(x: 180, y: isWhale ? 134 : 164))
        func feet() {
          layer("left", dx: stride * 10, dy: -max(0, stride) * 9)
          layer("right", dx: -stride * 10, dy: min(0, stride) * 9)
        }
        if form == .sailor { feet() }
        layer("body")
        if !isWhale && form != .sailor { feet() }
        if !isWhale {
          ctx.translateBy(x: 114 + peek.x * mirror * 10, y: 121 - peek.y * 7 + beat * 1.7)
          ctx.rotate(by: .degrees(peek.y * 9))
          ctx.translateBy(x: -114, y: -121)
          layer("head")
        }
        layer(closed ? "blink" : "eyes", dx: peek.x * mirror * 3, dy: -peek.y * 2)
        if isWhale {
          layer("fin", angle: beat * 6 - wave * 16, pivot: CGPoint(x: 125, y: 135))
        }
      }.frame(width: 220, height: 146)
    }.allowsHitTesting(false)
  }
}
