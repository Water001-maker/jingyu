#if SMOKE
  import AppKit

  func testRounds() {
    for level in 1...150 {
      var shot = FishShot(level: level)
      // Check a high arc to each star using the same bounded drag as a player.
      // A rebound may already have destroyed a later tower's supports.
      for i in shot.towers.indices where shot.towers[i].star {
        let target = shot.towers[i]
        let v: CGFloat = 568
        let t =
          (v + sqrt(v * v - 2 * FishShot.gravity * (target.height - FishShot.start.y)))
          / FishShot.gravity
        let dx = (target.x - FishShot.start.x) / t
        shot.begin(FishShot.start)
        shot.aim(CGPoint(x: FishShot.start.x - dx / 8, y: FishShot.start.y - v / 8))
        precondition(!shot.guide().isEmpty)
        shot.release()
        for _ in 0..<460
        where shot.busy || !shot.splashes.isEmpty
          || shot.towers.contains(where: { $0.star && $0.fall > 0 })
        { shot.step(1 / 120) }
        precondition(!shot.busy && shot.position == FishShot.start)
      }
      precondition(shot.won, "unreachable map at level \(level)")
    }
    var shot = FishShot()
    shot.begin(FishShot.start)
    shot.release()
    precondition(!shot.flying && shot.shots == 4)
    for _ in 0..<4 {
      shot.begin(FishShot.start)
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
    print("PASS · 150 randomized fish layouts, short shots, baseball timing, coral swim win/loss")
  }
  extension App {
    private func captureStage(_ suffix: String = "") {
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
      let w = Int(ceil(800 * stage.factor))
      let h = Int(ceil(480 * stage.factor))
      let frame = CGRect(
        x: arena.frame.midX - CGFloat(w) / 2, y: arena.frame.minY, width: CGFloat(w),
        height: CGFloat(h))
      let bitmap = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8,
        samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
        bytesPerRow: 0, bitsPerPixel: 0)!
      NSGraphicsContext.saveGraphicsState()
      NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
      func place(_ image: NSImage, _ rect: CGRect) {
        image.draw(in: rect.offsetBy(dx: -frame.minX, dy: -frame.minY))
      }
      place(scene, arena.frame)
      bar.draw(in: NSRect(x: (CGFloat(w) - 524) / 2, y: CGFloat(h) - 50, width: 524, height: 44))
      if stage.action != nil { place(button, arcadeButton.frame) }
      place(pet, panel.frame)
      NSGraphicsContext.restoreGraphicsState()
      precondition(bitmap.colorAt(x: w / 2, y: 60)!.alphaComponent == 0)
      precondition(bitmap.colorAt(x: w / 2, y: 28)!.alphaComponent > 0.8)
      if stage.kind == .sling {
        for tower in stage.sling.towers {
          let pt = stage.screenPoint(tower.center)
          let pixel = bitmap.colorAt(x: Int(pt.x - frame.minX), y: Int(frame.maxY - pt.y))!
          precondition(pixel.alphaComponent > 0.9)
        }
      }
      try! bitmap.representation(using: .png, properties: [:])!.write(
        to: URL(fileURLWithPath: "outputs/arcade-\(stage.kind)\(suffix).png"))
    }
    func testArcade() async {
      testRounds()
      await testIsland()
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
        let form: PetForm =
          kind == .run ? .cat : kind == .rain ? .dog : kind == .shells ? .courier : .whale
        transform(form)
        openArcade(kind)
        precondition(stage.form == form)
        if !stage.reduced {
          precondition(arrival != nil && clock?.isValid == true)
          try? await Task.sleep(for: .milliseconds(215))
          precondition(arena.alphaValue > 0 && arena.alphaValue < 1)
        }
        for _ in 0..<90 where arrival != nil { try? await Task.sleep(for: .milliseconds(10)) }
        precondition(state.playing && stage.kind == kind && clock == nil && arena.alphaValue == 1)
        precondition(panel.ignoresMouseEvents && startPoint == home)
        precondition(
          arena.ignoresMouseEvents && !arcadeBar.ignoresMouseEvents
            && !arcadeButton.ignoresMouseEvents)
        if kind == .sling {
          let anchor = stage.screenPoint(FishShot.start)
          precondition(
            abs(arcadeButton.frame.midX - anchor.x) < 1
              && abs(arcadeButton.frame.midY - anchor.y) < 1)
          try? await Task.sleep(for: .milliseconds(420))
          captureStage("-idle")
          input(.leftMouseDown, 27, 27)
          precondition(!stage.showTip && state.fishScale < 0.5)
          input(.leftMouseDragged, 27 - 46 * stage.factor, 27 - 68 * stage.factor)
          precondition(abs(stage.sling.launch.x - 368) < 1 && abs(stage.sling.launch.y - 544) < 1)
        }
        try? await Task.sleep(for: .milliseconds(280))
        captureStage()
        if kind == .sling {
          let map = stage.sling.layout.rocks
          input(.leftMouseUp, 27 - 46 * stage.factor, 27 - 68 * stage.factor)
          precondition(stage.sling.flying && clock?.isValid == true)
          precondition(stage.reduced || hypot(stage.pet.x - 134, stage.pet.y - 100) < 1)
          stage.advance(0.24, mouseY: 0)
          precondition(stage.pet.x > FishShot.start.x && stage.pet.y > FishShot.start.y)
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
        if kind == .shells {
          stage.advance(6, mouseY: 0)
          precondition(stage.picking && clock == nil)
          let idx = stage.shells.pearl
          let x = (CGFloat(idx) + 0.5) * arcadeButton.frame.width / 3
          input(.leftMouseDown, x, 21)
          input(.leftMouseUp, x, 21)
          precondition(stage.shells.correct == 1 && stage.running)
        }
        stage.control(502)
        precondition(!state.playing && clock == nil && !arena.isVisible)
        endBall()
        precondition(panel.frame.origin == home)
      }
      transform(.whale)
      playSling()
      playDive()
      playBall()
      precondition(!state.arcade && fetch != nil)
      playBaseball()
      precondition(state.arcade && fetch == nil)
      state.resetGame()
      precondition(!state.playing && clock == nil && panel.frame.origin == home)
      precondition(arrival == nil && state.fishScale == 1)
      print(
        "PASS · fish flight, arrival, arcade switch, pause, retry, reroll, close, account reset and home"
      )
    }
  }
#endif
