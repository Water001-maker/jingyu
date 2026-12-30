#if SMOKE
  import AppKit
  extension App {
    private func testRoaming() async {
      for rect in [
        CGRect(x: -1440, y: -300, width: 1440, height: 880),
        CGRect(x: 0, y: 48, width: 1920, height: 960),
        CGRect(x: 200, y: 400, width: 260, height: 240),
      ] {
        var start = rect.origin
        for _ in 0..<100 {
          let route = RoamRoute(from: start, screen: rect, size: panel.frame.size)
          precondition(route.point(at: 0) == start)
          for i in 0...80 {
            let p = route.point(at: route.duration * CGFloat(i) / 80)
            precondition(route.limits.insetBy(dx: -0.01, dy: -0.01).contains(p))
          }
          let end = route.point(at: route.duration + 1)
          precondition(hypot(end.x - route.to.x, end.y - route.to.y) < 0.01)
          start = end
        }
      }
      state.quiet = true
      precondition(!mayRoam)
      state.quiet = false
      state.expanded = true
      precondition(!mayRoam)
      state.expanded = false
      menuOpen = true
      precondition(!mayRoam)
      menuOpen = false
      if anchored { toggleRoaming() }
      if !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        && !NSWorkspace.shared.isVoiceOverEnabled
      {
        let screen = panel.screen ?? NSScreen.main!
        let home = panel.frame.origin
        precondition(mayRoam)
        roam(on: screen)
        await swim?.value
        let stop = panel.frame.origin
        precondition(stop != home && restingPoint == nil && swim == nil && nextRoam > Date())
        try? await Task.sleep(for: .milliseconds(100))
        precondition(panel.frame.origin == stop)
        roam(on: screen)
        try? await Task.sleep(for: .milliseconds(300))
        toggleRoaming()
        let pinned = panel.frame.origin
        precondition(anchored && !mayRoam && swim == nil)
        try? await Task.sleep(for: .milliseconds(100))
        precondition(panel.frame.origin == pinned)
        toggleRoaming()
        precondition(mayRoam)
        drag(false)
        precondition(nextRoam.timeIntervalSinceNow > 34)
        panel.setFrameOrigin(home)
      }
      print("PASS · 300 roaming routes, new resting spot, pin, resume, quiet and drag delay")
    }

    func testSwim() async {
      await testRoaming()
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
        "PASS · left/right, rise/dive, no vertical jitter, settling, reduced motion"
      )
    }
  }
#endif
