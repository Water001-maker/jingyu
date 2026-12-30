#if SMOKE
  import AppKit

  func testBeach() {
    for _ in 0..<50 {
      var run = CrabRun()
      run.tap()
      for _ in 0..<4200 where !run.finished {
        if let crab = run.crabs.first(where: { $0.x > 130 }), crab.x < 130 + 0.33 * run.speed,
          run.height == 0
        {
          run.tap()
        }
        run.step(1 / 120)
      }
      precondition(run.cleared == 12 && run.lives == 3)
      var shells = ShellHunt()
      for _ in 0..<5 {
        shells.start()
        var found = shells.pearl
        var left = shells.swaps
        for _ in 0..<1400 where shells.running {
          if shells.phase == .swap && shells.swaps == left {
            let (a, b) = shells.pair
            if found == a { found = b } else if found == b { found = a }
            left -= 1
          }
          shells.step(1 / 120)
        }
        precondition(shells.phase == .pick)
        shells.pick(found)
        for _ in 0..<200 { shells.step(1 / 120) }
      }
      precondition(shells.finished && shells.correct == 5)
    }
    var run = CrabRun()
    run.tap()
    run.tap()
    run.tap()
    run.tap()
    precondition(run.jumps == 2)
    for _ in 0..<1600 { run.step(1 / 120) }
    precondition(run.finished && run.lives == 0)
    for hazard in [true, false] {
      var rain = StarRain()
      rain.started = true
      for _ in 0..<12 where !rain.finished {
        rain.drops = [StarRain.Drop(x: 400, y: 150, bad: hazard, speed: 185)]
        rain.step(1 / 120, target: 400)
      }
      precondition(rain.finished && (hazard ? rain.hearts == 0 : rain.score == 12))
    }
    var rain = StarRain()
    rain.started = true
    rain.time = 0.01
    rain.step(0.02, target: 803)
    precondition(rain.finished && rain.x > 400)
    print("PASS · 50 runs and shell sequences, double jump, collisions, score and timeout")
  }

  extension App {
    func testIsland() async {
      testBeach()
      func capture(_ window: NSPanel, _ name: String) {
        let v = window.contentView!
        v.layoutSubtreeIfNeeded()
        let rep = v.bitmapImageRepForCachingDisplay(in: v.bounds)!
        v.cacheDisplay(in: v.bounds, to: rep)
        try! rep.representation(using: .png, properties: [:])!.write(
          to: URL(fileURLWithPath: "outputs/" + name + ".png"))
      }
      let original = state.image
      for f in [PetForm.cat, .dog, .sailor, .whale] {
        transform(f)
        precondition(state.form == f && PetForm.saved == f && state.image === original)
        if f != .whale {
          for step in 0...2 {
            for blink in [false, true] { _ = f.portrait(step: step, blink: blink, wag: blink) }
          }
        }
        try? await Task.sleep(for: .milliseconds(100))
        if f == .cat { capture(deck, "island") }
      }
      precondition(!ScreenTopic.allowed("com.apple.mail"))
      precondition(ScreenTopic.classify("const a = 3\nfunction start()") == .code)
      precondition(ScreenTopic.classify("画板 图层 登录 付款") == nil)
      precondition(ScreenTopic.classify("build failed password") == nil)
      precondition(ScreenTopic.classify("上 一 章，下一章") == .reading)
      let test = NSImage(size: CGSize(width: 800, height: 230))
      test.lockFocus()
      NSColor.white.setFill()
      NSRect(x: 0, y: 0, width: 800, height: 230).fill()
      ("Auto Layout   Layers   Opacity" as NSString).draw(
        at: CGPoint(x: 40, y: 96),
        withAttributes: [.font: NSFont.systemFont(ofSize: 38), .foregroundColor: NSColor.black])
      test.unlockFocus()
      let frame = test.cgImage(forProposedRect: nil, context: nil, hints: nil)!
      precondition(ScreenTopic.recognize(frame) == .design)
      state.comment(.design)
      try? await Task.sleep(for: .milliseconds(180))
      capture(panel, "talk")
      state.respond()
      precondition(state.body == ScreenTopic.design.reply && state.expanded)
      state.endComment()
      precondition(!state.expanded && state.topic == nil)
      talk.snooze()
      precondition(talk.snoozedUntil.timeIntervalSinceNow > 3590)
      talk.setEnabled(false)
      print(
        "PASS · forms, original avatar, Vision OCR on synthetic image, sensitive topic suppression, replies and snooze"
      )
    }
  }
#endif
