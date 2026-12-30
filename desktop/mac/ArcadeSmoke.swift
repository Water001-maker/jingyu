#if SMOKE
  import AppKit

  func testRounds() {
    for level in 1...150 {
      var shot = PearlShot(level: level)
      // Check a high arc to each star using the same bounded drag as a player.
      // A rebound may already have destroyed a later tower's supports.
      for i in shot.towers.indices where shot.towers[i].star {
        let target = shot.towers[i]
        let v: CGFloat = 568
        let t =
          (v + sqrt(v * v - 2 * PearlShot.gravity * (target.height - PearlShot.start.y)))
          / PearlShot.gravity
        let dx = (target.x - PearlShot.start.x) / t
        shot.begin(PearlShot.start)
        shot.aim(CGPoint(x: PearlShot.start.x - dx / 8, y: PearlShot.start.y - v / 8))
        precondition(!shot.guide().isEmpty)
        shot.release()
        for _ in 0..<460
        where shot.flying || !shot.splashes.isEmpty
          || shot.towers.contains(where: { $0.star && $0.fall > 0 })
        { shot.step(1 / 120) }
        precondition(!shot.flying)
      }
      precondition(shot.won, "unreachable map at level \(level)")
    }
    var shot = PearlShot()
    shot.begin(PearlShot.start)
    shot.release()
    precondition(!shot.flying && shot.shots == 4)
    for _ in 0..<4 {
      shot.begin(PearlShot.start)
      shot.aim(CGPoint(x: 160, y: 167))
      shot.release()
      for _ in 0..<480 { shot.step(1 / 120) }
    }
    precondition(shot.finished && !shot.won)
    for aimed in [false, true] {
      var b = TideBall()
      b.tap()
      for _ in 0..<4000 where !b.finished {
        if aimed && b.phase == .pitch && b.ball.x <= TideBall.plate { b.tap() }
        b.step(1 / 120)
      }
      precondition(b.finished && b.homers == (aimed ? 8 : 0))
      var dive = CoralSwim()
      dive.started = true
      for _ in 0..<6000 where !dive.finished {
        let aim = dive.gates.first { !$0.resolved }?.y ?? dive.y
        dive.step(1 / 120, target: aimed ? aim : 105)
      }
      precondition(dive.finished && dive.won == aimed)
    }
    print("PASS · 150 randomized pearl layouts, short shots, baseball timing, coral swim win/loss")
  }
  extension App {
    private func captureStage() {
      func image(_ view: NSView) -> NSImage {
        view.layoutSubtreeIfNeeded()
        let rep = view.bitmapImageRepForCachingDisplay(in: view.bounds)!
        view.cacheDisplay(in: view.bounds, to: rep)
        let image = NSImage(size: view.bounds.size)
        image.addRepresentation(rep)
        return image
      }
      let scene = image(stage)
      let bar = image(arcadeBar.contentView!)
      let button = image(arcadeButton.contentView!)
      let pet = image(panel.contentView!)
      let bitmap = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: 800, pixelsHigh: 480, bitsPerSample: 8,
        samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
        bytesPerRow: 0, bitsPerPixel: 0)!
      NSGraphicsContext.saveGraphicsState()
      NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
      scene.draw(in: NSRect(x: 0, y: 0, width: 800, height: 480))
      bar.draw(in: NSRect(x: 138, y: 430, width: 524, height: 44))
      if stage.action != nil && stage.action != "" {
        button.draw(in: NSRect(x: 52, y: 20, width: 112, height: 42))
      }
      let point = stage.pet
      pet.draw(in: NSRect(x: point.x - 118, y: point.y - 58, width: 236, height: 230))
      NSGraphicsContext.restoreGraphicsState()
      precondition(bitmap.colorAt(x: 380, y: 235)!.alphaComponent == 0)
      precondition(bitmap.colorAt(x: 165, y: 28)!.alphaComponent > 0.8)
      try! bitmap.representation(using: .png, properties: [:])!.write(
        to: URL(fileURLWithPath: "outputs/arcade-\(stage.kind).png"))
    }
    func testArcade() async {
      testRounds()
      func input(_ type: NSEvent.EventType, _ x: CGFloat, _ y: CGFloat) {
        let view = arcadeButton.contentView!
        let e = NSEvent.mouseEvent(
          with: type, location: CGPoint(x: x, y: y), modifierFlags: [], timestamp: 0,
          windowNumber: arcadeButton.windowNumber, context: nil, eventNumber: 1, clickCount: 1,
          pressure: 1)!
        if type == .leftMouseDown {
          view.mouseDown(with: e)
        } else if type == .leftMouseDragged {
          view.mouseDragged(with: e)
        } else {
          view.mouseUp(with: e)
        }
      }
      let home = panel.frame.origin
      for kind in ArcadeKind.allCases {
        openArcade(kind)
        precondition(state.playing && stage.kind == kind && clock == nil)
        precondition(panel.ignoresMouseEvents && startPoint == home)
        precondition(
          arena.ignoresMouseEvents && !arcadeBar.ignoresMouseEvents
            && !arcadeButton.ignoresMouseEvents)
        if kind == .sling {
          input(.leftMouseDown, 27, 27)
          input(.leftMouseDragged, 27 - 46 * stage.factor, 27 - 68 * stage.factor)
          precondition(abs(stage.sling.launch.x - 368) < 1 && abs(stage.sling.launch.y - 544) < 1)
        }
        try? await Task.sleep(for: .milliseconds(280))
        captureStage()
        if kind == .sling {
          let map = stage.sling.layout.rocks
          input(.leftMouseUp, 27 - 46 * stage.factor, 27 - 68 * stage.factor)
          precondition(stage.sling.flying && clock?.isValid == true)
          stage.control(398)
          precondition(stage.sling.layout.rocks == map && clock == nil)
          stage.control(337)
          precondition(stage.sling.layout.rocks != map)
          stage.act()
          stage.sling.aim(CGPoint(x: 126, y: 105))
          stage.sling.release()
          drawArcade()
        } else {
          input(.leftMouseDown, 56, 21)
          input(.leftMouseUp, 56, 21)
        }
        precondition(clock?.isValid == true)
        stage.control(456)
        precondition(clock == nil && stage.paused)
        stage.control(456)
        precondition(clock?.isValid == true)
        stage.control(502)
        precondition(!state.playing && clock == nil && !arena.isVisible)
        endBall()
        precondition(panel.frame.origin == home)
      }
      playSling()
      playDive()
      playBall()
      precondition(!state.arcade && fetch != nil)
      playBaseball()
      precondition(state.arcade && fetch == nil)
      state.resetGame()
      precondition(!state.playing && clock == nil && panel.frame.origin == home)
      print("PASS · arcade switch, pause, retry, reroll, close, account reset and home")
    }
  }
#endif
