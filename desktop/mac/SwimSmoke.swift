#if SMOKE
  import AppKit
  extension App {
    func testSwim() async {
      var pose = SwimPose()
      func glide(_ x: CGFloat, _ y: CGFloat, reduce: Bool = false) {
        for _ in 0..<16 {
          pose.step(distance: CGPoint(x: x, y: y), dt: 0.025, lookRight: nil, reduced: reduce)
        }
      }
      glide(11, 0)
      precondition(pose.right && pose.effort > 0.85 && abs(pose.pitch) < 1)
      glide(-1, 10)
      precondition(pose.right && pose.pitch > 25)
      glide(1, -10)
      precondition(pose.right && pose.pitch < -25)
      glide(-9, 0)
      precondition(!pose.right && abs(pose.pitch) < 1)
      glide(0, 0)
      glide(0, 0)
      precondition(pose.settled)
      glide(10, 9, reduce: true)
      precondition(pose.right && pose.pitch == 0 && pose.turn == 0 && pose.effort == 0)
      let frame = CGRect(x: -1440, y: 28, width: 1440, height: 900)
      var f = Fetch(area: frame, whale: CGPoint(x: -700, y: 110))
      f.grab()
      f.drag(to: CGPoint(x: -360, y: 650))
      f.advance(1.6)
      precondition(f.whale.y > 550 && f.whale.x > -500)
      f.drag(to: CGPoint(x: -950, y: 105))
      f.advance(1.6)
      precondition(f.whale.x < -820 && f.whale.y < 120)
      f.release(flick: nil)
      f.advance(3)
      precondition(f.catches == 1)
      let motor = state.motor
      for _ in 0..<10 {
        motor.track(from: .zero, to: CGPoint(x: 14, y: 7))
        try? await Task.sleep(for: .milliseconds(30))
      }
      precondition(motor.pose.right)
      try? await Task.sleep(for: .milliseconds(140))
      let view = panel.contentView!
      view.layoutSubtreeIfNeeded()
      let bitmap = view.bitmapImageRepForCachingDisplay(in: view.bounds)!
      view.cacheDisplay(in: view.bounds, to: bitmap)
      try! bitmap.representation(using: .png, properties: [:])!.write(
        to: URL(fileURLWithPath: "outputs/swim-preview.png"))
      print(
        "PASS · left/right, rise/dive, no vertical jitter, settling, reduced motion, two-axis ball following"
      )
    }
  }
#endif
