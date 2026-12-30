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

    private func testPointer() async {
      var tracker = PointerPeek()
      let left = tracker.sample(CGPoint(x: -92, y: 68), now: 0)
      precondition(left.right == false && left.direction.x < -0.7 && left.direction.y > 0.5)
      for x in [-3, 4, -8, 9, 13] {
        let high = tracker.sample(CGPoint(x: x, y: 90), now: 0.1)
        precondition(high.right == false && high.direction.y > 0.9)
      }
      let right = tracker.sample(CGPoint(x: 87, y: -58), now: 0.5)
      precondition(right.right == true && right.direction.y < -0.4)
      precondition(tracker.nearUntil > 3)
      precondition(tracker.sample(CGPoint(x: 87, y: -58), now: 3).direction == .zero)
      let far = tracker.sample(CGPoint(x: -2400, y: 400), now: 4)
      precondition(far.right == false && far.direction.x > left.direction.x && far.direction.x < 0)
      precondition(tracker.sample(nil, now: 5).direction == .zero && tracker.nearUntil < 5)
      var pose = SwimPose()
      pose.easePeek(to: left.direction, dt: 0.025)
      precondition(pose.peek.x > left.direction.x && pose.peek.x < 0)
      for _ in 0..<30 { pose.easePeek(to: .zero, dt: 0.025) }
      precondition(pose.peek == .zero)
      if !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        && !NSWorkspace.shared.isVoiceOverEnabled
      {
        let origin = panel.frame.origin
        let form = state.form
        if anchored { toggleRoaming() }
        watchPointer(CGPoint(x: 68, y: 108))
        roam(on: panel.screen ?? NSScreen.main!)
        watchPointer(CGPoint(x: 68, y: 108))
        precondition(swim != nil)
        watchPointer(CGPoint(x: 70, y: 100))
        precondition(swim == nil && nextRoam.timeIntervalSinceNow > 5)
        for f in PetForm.allCases {
          state.form = f
          for high in [true, false] {
            watchPointer(high ? CGPoint(x: 48, y: 165) : CGPoint(x: 197, y: 3))
            try? await Task.sleep(for: .milliseconds(360))
            let live = state.motor.pose
            precondition(live.right != high && (high ? live.peek.y > 0.6 : live.peek.y < -0.4))
            precondition(panel.frame.origin == origin && live.effort < 0.01)
            let view = panel.contentView!
            view.layoutSubtreeIfNeeded()
            let image = view.bitmapImageRepForCachingDisplay(in: view.bounds)!
            view.cacheDisplay(in: view.bounds, to: image)
            let name = "outputs/peek-\(f.rawValue)-\(high ? "up" : "down").png"
            try! image.representation(using: .png, properties: [:])!.write(
              to: URL(fileURLWithPath: name))
          }
        }
        state.form = form
        state.quiet = true
        watchPointer(CGPoint(x: 0, y: 140))
        try? await Task.sleep(for: .milliseconds(600))
        precondition(state.motor.pose.peek == .zero)
        state.quiet = false
        state.moving = true
        watchPointer(CGPoint(x: 0, y: 120))
        state.moving = false
        menuOpen = true
        watchPointer(CGPoint(x: 210, y: 120))
        menuOpen = false
        try? await Task.sleep(for: .milliseconds(150))
        precondition(state.motor.pose.peek == .zero && panel.frame.origin == origin)
      }
      print(
        "PASS · cursor direction, dead zone, reach, idle, stationary panel, all forms, quiet, drag and menu"
      )
    }

    func testSwim() async {
      await testPointer()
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
