#if SMOKE
  import AppKit
  import SwiftUI

  extension App {
    // Exercise the actual macOS menu without a web session or screen capture permission.
    func testDeck() {
      testSavedForms()
      precondition(PetForm.allCases == [.whale, .cat, .dog, .courier])
      precondition(state.portrait(.whale) === state.image)
      precondition(Bundle.main.image(forResource: "Courier") != nil)
      prepareDeck()
      for form in [PetForm.whale, .courier] {
        state.form = form
        RunLoop.main.run(until: Date().addingTimeInterval(0.25))
        let view = deck.contentView!
        view.layoutSubtreeIfNeeded()
        let rep = view.bitmapImageRepForCachingDisplay(in: view.bounds)!
        view.cacheDisplay(in: view.bounds, to: rep)
        let data = rep.representation(using: .png, properties: [:])!
        precondition(data.count > 8000)
        try! data.write(to: URL(fileURLWithPath: "outputs/deck-" + form.rawValue + ".png"))
      }
      print("PASS · Mac deck, original avatar, four forms and courier")
    }

    func testSavedForms() {
      let suite = UUID().uuidString
      let defaults = UserDefaults(suiteName: suite)!
      precondition(PetStyle.load(nil, defaults: defaults).form == .whale)
      defaults.set("sailor", forKey: "desktopForm")
      defaults.set(false, forKey: "usePixelPet")
      precondition(PetStyle.load("first", defaults: defaults).form == .courier)
      precondition(defaults.object(forKey: "usePixelPet") == nil)
      precondition(PetStyle.load("second", defaults: defaults).form == .whale)
      for (name, expected) in [("cat", PetForm.cat), ("dog", .dog), ("whale", .whale),
                               ("courier", .courier), ("sailor", .courier), ("unknown", .whale)] {
        for oldMode in [true, false] {
          defaults.set(["form": name, "illustrated": oldMode] as [String: Any], forKey: "petStyle.second")
          precondition(PetStyle.load("second", defaults: defaults).form == expected)
          precondition(defaults.dictionary(forKey: "petStyle.second")?["illustrated"] == nil)
          precondition(PetStyle.load("second", defaults: defaults).form == expected)
        }
      }
      precondition(PetStyle.load("first", defaults: defaults).form == .courier)
      precondition(PetStyle.load(nil, defaults: defaults).form == .whale)
      print("PASS · original whale avatar and per-resident legacy form migration")
      defaults.removePersistentDomain(forName: suite)
    }
  }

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
      let limits = CGRect(x: 1800, y: 89, width: 1920, height: 1050)
      for x in [1800, 2550, 3484] {
        for y in [89, 442, 908] {
          let pet = CGRect(x: x, y: y, width: 236, height: 230)
          let size = CGSize(width: 304, height: 354)
          let origin = BubblePanel.origin(pet: pet, size: size, area: limits)
          precondition(limits.contains(CGRect(origin: origin, size: size)))
          precondition(
            !CGRect(origin: origin, size: size).intersects(
              CGRect(x: pet.midX - 50, y: pet.minY + 8, width: 100, height: 92)))
        }
      }
      if #available(macOS 14, *) {
        let ctx = CGContext(
          data: nil, width: 560, height: 380, bitsPerComponent: 8, bytesPerRow: 0,
          space: CGColorSpaceCreateDeviceRGB(),
          bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        ctx.setFillColor(NSColor.black.cgColor)
        ctx.fillEllipse(in: CGRect(x: 88, y: 68, width: 76, height: 98))
        ctx.setFillColor(CGColor(red: 1, green: 0.56, blue: 0.75, alpha: 1))
        ctx.fillEllipse(in: CGRect(x: 91, y: 71, width: 70, height: 92))
        ctx.setFillColor(NSColor.white.cgColor)
        ctx.fillEllipse(in: CGRect(x: 100, y: 95, width: 50, height: 40))
        let sprite = ctx.makeImage()!
        let testScene = DesktopVision.findFriend(
          sprite, on: sprite, screen: CGRect(x: 1800, y: 89, width: 560, height: 380),
          pet: CGPoint(x: 2150, y: 345), previous: nil)
        precondition(
          testScene?.topic == .companion && testScene!.cues.contains("pink")
            && testScene!.cues.contains("left"))
        precondition(abs(testScene!.friend!.y - 352) < 5)
        precondition(
          ScenePixels(sprite, covering: [CGRect(x: 0, y: 190, width: 560, height: 190)])!.sprite()
            == nil)
        ctx.setFillColor(NSColor.systemPink.cgColor)
        ctx.fill(CGRect(x: 0, y: 0, width: 560, height: 380))
        let flat = ctx.makeImage()!
        precondition(ScenePixels(flat)!.sprite() == nil)
        precondition(
          DesktopVision.findFriend(sprite, on: flat, screen: limits, pet: .zero, previous: nil)
            == nil)
        let fields = chat.request(scene: .companion, message: "", cues: testScene!.cues)
        precondition(fields["cues"] as? [String] == testScene!.cues)
        print(
          "PASS · transparent sprite, color, direction, redaction, occlusion and chat placement")
      }
      UserDefaults.standard.removeObject(forKey: "desktopAIRevision")
      func capture(_ window: NSPanel, _ name: String) {
        let v = window.contentView!
        v.layoutSubtreeIfNeeded()
        let rep = v.bitmapImageRepForCachingDisplay(in: v.bounds)!
        v.cacheDisplay(in: v.bounds, to: rep)
        if window === letter {
          precondition(
            rep.colorAt(x: rep.pixelsWide / 2, y: rep.pixelsHigh / 3)!.alphaComponent > 0.95,
            "Letter illustration missing")
        }
        try! rep.representation(using: .png, properties: [:])!.write(
          to: URL(fileURLWithPath: "outputs/" + name + ".png"))
      }
      precondition(Bundle.main.image(forResource: "Letter") != nil)
      for pose in CourierPose.allCases {
        guard let frame = pose.image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
          fatalError()
        }
        let pixels = NSBitmapImageRep(cgImage: frame)
        precondition(frame.width == frame.height && frame.width >= 256)
        precondition(pixels.colorAt(x: 0, y: 0)!.alphaComponent == 0)
        precondition(pixels.colorAt(x: frame.width / 2, y: frame.height / 2)!.alphaComponent > 0.75)
      }
      let motion = SwimPose()
      precondition(
        CourierPose.select(
          time: 4.72, motion: motion, asleep: false, carrying: false, waving: false, running: false,
          reduced: false) == .blink)
      precondition(
        CourierPose.select(
          time: 0, motion: motion, asleep: false, carrying: true, waving: true, running: false,
          reduced: true) == .home)
      transform(.courier)
      try? await Task.sleep(for: .milliseconds(720))
      capture(deck, "courier-deck")
      capture(panel, "courier-idle")
      letter.alphaValue = 0
      letter.ignoresMouseEvents = true
      state.onLetter()
      try? await Task.sleep(for: .milliseconds(260))
      precondition(letter.isVisible && !deck.isVisible && !mayRoam && !canComment)
      capture(letter, "courier-letter")
      dismissTransientWindows()
      precondition(!letter.isVisible && !state.saving)
      print(
        "PASS · courier sprites, blink and return, letter scene, click away, no acknowledgement")
      let original = state.image
      precondition(PetForm.allCases == [.whale, .cat, .dog, .courier])
      precondition(state.portrait(.whale) === original)
      for f in [PetForm.cat, .dog, .whale] {
        transform(f)
        precondition(
          state.form == f && PetStyle.load(state.resident?.id).form == f && state.image === original
        )
        if f != .whale {
          for step in 0...2 {
            for blink in [false, true] { _ = f.portrait(step: step, blink: blink, wag: blink) }
          }
        }
        try? await Task.sleep(for: .milliseconds(100))
        precondition(state.portrait(.whale) === original)
        if f == .cat { capture(deck, "island") }
        if f == .whale { capture(deck, "pixel-deck") }
        capture(panel, "form-" + f.rawValue)
      }
      let sheet = NSImage(size: CGSize(width: 640, height: 152))
      sheet.lockFocus()
      NSColor(red: 0.94, green: 0.98, blue: 1, alpha: 1).setFill()
      NSBezierPath(roundedRect: CGRect(origin: .zero, size: sheet.size), xRadius: 22, yRadius: 22)
        .fill()
      for (index, form) in PetForm.allCases.enumerated() {
        let image = state.portrait(form)
        image.draw(in: CGRect(x: index * 154 + 17, y: 18, width: 144, height: 114))
      }
      sheet.unlockFocus()
      let sheetRep = NSBitmapImageRep(data: sheet.tiffRepresentation!)!
      try! sheetRep.representation(using: .png, properties: [:])!.write(
        to: URL(fileURLWithPath: "outputs/pet-lineup.png"))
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
      precondition((try? ScreenTopic.recognize(frame)) == .design)
      precondition((try? ScreenTopic.recognize(frame, cpuOnly: true)) == .design)
      for _ in 0..<3 {
        let fast = try? ScreenTopic.readText(frame, cpu: true, fast: true)
        precondition(fast.flatMap(ScreenTopic.classify) == .design)
      }
      print("PASS · repeated CPU and fast local OCR, synthetic design window")
      // Trigger the same scheduler as an ordinary desktop timer, with no user input.
      // The invisible test panel is never made interactive.
      talk.setEnabled(false)
      talk.resume()
      talk.conversation = Conversation()
      talk.conversation.next = .distantPast
      talk.next = .distantPast
      UserDefaults.standard.removeObject(forKey: "screenTalk")
      panel.alphaValue = 0
      panel.ignoresMouseEvents = true
      panel.orderFrontRegardless()
      testSavedForms()
      var resident = state.resident!
      for (mood, favorite) in [(Temperament.calm, Pastime.nap), (.curious, .star), (.lively, .hum)]
      {
        resident.temperament = mood.rawValue
        var director = IdleDirector()
        precondition(director.pool(resident).filter { $0 == favorite }.count == 6)
        director.record(favorite, for: mood, now: Date())
        precondition(!director.pool(resident).contains(favorite))
        resident.action = "rain"
        if favorite != .nap {
          precondition(director.pool(resident).filter { $0 == .nap }.count == 5)
        }
        resident.action = nil
      }
      resident.temperament = "future"
      precondition(resident.disposition == .balanced)
      if allowsPastime {
        state.expanded = false
        let menu = NSMenu()
        addPastimeMenu(menu)
        let items = menu.items[0].submenu!.items
        precondition(items.count == Pastime.allCases.count)
        for (idx, form) in [PetForm.whale, .cat, .dog, .whale, .courier].enumerated() {
          state.form = form
          previewPastime(items[idx])
          guard let clip = state.clip else { fatalError("Missing preview") }
          precondition(clip.act == Pastime.allCases[idx])
          precondition(clip.aim(at: 0) == .zero && clip.aim(at: 1) == .zero)
          activityTick()
          precondition(state.remark == nil && state.clip?.act == clip.act)
          try? await Task.sleep(for: .milliseconds(1150))
          if clip.act == .bubbles || clip.act == .star {
            precondition(!state.motor.pose.right)
          }
          capture(panel, "idle-" + form.rawValue + "-" + String(idx))
        }
        state.form = .whale
        considerPastime(now: Date().addingTimeInterval(200))
        precondition(state.clip != nil && state.clip?.act != .hello)
        state.moving = true
        precondition(state.clip == nil)
        state.moving = false
        state.quiet = true
        previewPastime(items[0])
        precondition(state.clip == nil)
        print("PASS · five idle actions, weighted profiles, rain, no repeats, drag and quiet")
      }
      state.quiet = true
      considerTalking(now: Date())
      precondition(state.remark == nil)
      state.quiet = false
      talk.snooze()
      considerTalking(now: Date())
      precondition(state.remark == nil)
      snoozeTalk()
      precondition(!talk.enabled)
      // Wait for the app's four-second timer. Do not tap the pet or
      // invoke the greeting, scheduler or sample action to produce this bubble.
      for _ in 0..<120 where state.remark == nil {
        try? await Task.sleep(for: .milliseconds(50))
      }
      precondition(state.remark != nil && !state.sample && state.expanded)
      panel.orderOut(nil)
      panel.alphaValue = 1
      panel.ignoresMouseEvents = false
      try? await Task.sleep(for: .milliseconds(700))
      capture(panel, "auto-greeting")
      state.respond()
      precondition(state.line == state.remark?.reply)
      state.endComment()
      let now = Date()
      startConversation(screen: nil, now: now)
      precondition(state.remark == nil)
      startConversation(screen: .design, now: now.addingTimeInterval(130))
      try? await Task.sleep(for: .milliseconds(180))
      capture(panel, "talk")
      state.respond()
      precondition(state.body == ScreenTopic.design.reply && state.expanded)
      state.endComment()
      precondition(!state.expanded && state.remark == nil)
      startConversation(screen: .design, now: now.addingTimeInterval(131))
      precondition(state.remark == nil)
      let later = talk.conversation.next
      startConversation(screen: nil, now: later)
      precondition(state.remark != nil && state.line != ScreenTopic.design.reply)
      state.endComment()
      let game = Remark("测试结束", "好", "嗯")
      talk.conversation.afterGame(game, now: later)
      precondition(talk.conversation.event(at: later.addingTimeInterval(4)) == nil)
      precondition(talk.conversation.event(at: later.addingTimeInterval(48)) == game)
      precondition(talk.conversation.event(at: later.addingTimeInterval(71)) == nil)
      talk.conversation.observeIdle(205, now: later.addingTimeInterval(205))
      talk.conversation.observeIdle(1, now: later.addingTimeInterval(206))
      precondition(
        talk.conversation.event(at: later.addingTimeInterval(206))?.text.contains("回来") == true)
      precondition(chat.hasKey && !chat.automatic)
      UserDefaults.standard.set("fixture", forKey: "desktopAIRevision")
      precondition(chat.automatic)
      panel.alphaValue = 0
      panel.ignoresMouseEvents = true
      panel.orderFrontRegardless()
      talk.conversation = Conversation()
      talk.conversation.next = .distantPast
      considerTalking(now: Date())
      for _ in 0..<60 where talk.job != nil { try? await Task.sleep(for: .milliseconds(50)) }
      precondition(state.ai && chat.lines.last?.text == "今天要去看海吗？")
      try? await Task.sleep(for: .milliseconds(180))
      capture(panel, "ai-bubble")
      chat.draft = "一起去吧！"
      submitChat()
      for _ in 0..<60 where chat.sending { try? await Task.sleep(for: .milliseconds(50)) }
      precondition(chat.lines.count == 3 && chat.lines.last?.text == "好呀，记得带上我。")
      chat.lines.removeAll()
      let messages = [
        "你左边有个粉色的小伙伴耶！", "你看到它了吗？", "嗯！我想跟它打个招呼。", "那你说什么好？", "嗨，要和我一起去看海吗？", "我也要来！", "那我们三个一起出发。",
      ]
      for (i, line) in messages.enumerated() { chat.append(line, user: i % 2 == 1) }
      state.endComment()
      chatPanel.alphaValue = 0
      chatPanel.ignoresMouseEvents = true
      let origin = panel.frame.origin
      let area = panel.screen!.visibleFrame
      panel.setFrameOrigin(CGPoint(x: area.midX - 118, y: area.minY + 20))
      for dx in [-1440, 0, 1440] {
        let bounds = CGRect(x: dx, y: 26, width: 1440, height: 800)
        for x in [bounds.minX, bounds.midX - 118, bounds.maxX - 236] {
          for y in [bounds.minY, bounds.midY, bounds.maxY - 230] {
            let pet = CGRect(x: x, y: y, width: 236, height: 230)
            let frame = PetMenuPanel.placement(pet: pet, area: bounds)
            precondition(bounds.contains(frame) && !frame.intersects(pet.insetBy(dx: 47, dy: 0)))
          }
        }
      }
      quickMenu.alphaValue = 0
      quickMenu.ignoresMouseEvents = true
      showOptions()
      try? await Task.sleep(for: .milliseconds(150))
      precondition(quickMenu.isVisible && menuOpen && !mayRoam && area.contains(quickMenu.frame))
      capture(quickMenu, "pet-menu")
      func clickMenu(x: CGFloat, fromTop y: CGFloat) async {
        let point = CGPoint(x: x, y: quickMenu.frame.height - y)
        func event(_ kind: NSEvent.EventType) -> NSEvent {
          NSEvent.mouseEvent(
            with: kind, location: point, modifierFlags: [],
            timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: quickMenu.windowNumber,
            context: nil, eventNumber: 1, clickCount: 1, pressure: 1)!
        }
        // Route events to the test panel only, without moving the system pointer.
        let down = event(.leftMouseDown)
        NSApp.postEvent(event(.leftMouseUp), atStart: true)
        quickMenu.sendEvent(down)
        try? await Task.sleep(for: .milliseconds(150))
      }
      let pinned = anchored
      await clickMenu(x: 154, fromTop: 30)
      await clickMenu(x: 187, fromTop: 30)
      precondition(anchored != pinned && state.quiet && quickMenu.isVisible)
      try? await Task.sleep(for: .milliseconds(100))
      capture(quickMenu, "pet-menu-quiet")
      choosePetCommand(.pin)
      choosePetCommand(.quiet)
      dismissTransientWindows()
      precondition(!menuOpen && anchored == pinned && !state.quiet)
      showOptions()
      quickMenu.cancelOperation(nil)
      precondition(!quickMenu.isVisible)
      showOptions()
      try? await Task.sleep(for: .milliseconds(100))
      await clickMenu(x: 48, fromTop: 90)
      precondition(!menuOpen && chatPanel.isVisible)
      print("PASS · pet menu, 27 placements, pin, quiet, click away, escape and chat")
      try? await Task.sleep(for: .milliseconds(500))
      capture(chatPanel, "chat")
      for _ in 0..<12 { chat.append("再去找一片贝壳吧！") }
      try? await Task.sleep(for: .milliseconds(300))
      precondition(chatPanel.frame.height <= 355 && chatPanel.frame.height > 300)
      capture(chatPanel, "chat-scroll")
      precondition(chatPanel.parent === panel && chatPanel.isVisible && !chatPanel.isOpaque)
      let firstX = chatPanel.frame.minX
      panel.setFrameOrigin(CGPoint(x: panel.frame.minX + 74, y: panel.frame.minY))
      try? await Task.sleep(for: .milliseconds(150))
      precondition(abs(chatPanel.frame.minX - firstX - 74) < 2)
      chat.draft = "还没说完"
      state.moving = true
      dismissTransientWindows()
      precondition(chatPanel.isVisible)
      state.moving = false
      dismissTransientWindows()
      precondition(!chatPanel.isVisible && chatPanel.parent == nil && panel.isVisible)
      precondition(chat.draft == "还没说完" && !chat.lines.isEmpty)
      state.comment(ScreenTopic.design.remark)
      dismissTransientWindows()
      precondition(!state.expanded && state.remark == nil)
      deck.alphaValue = 0
      showDeck()
      precondition(deck.isVisible)
      dismissTransientWindows()
      precondition(!deck.isVisible && panel.isVisible)
      deck.alphaValue = 1
      panel.setFrameOrigin(origin)
      print(
        "PASS · borderless child tracks fish, outside click collapses deck and messages, draft retained"
      )
      resetChat()
      precondition(chat.lines.isEmpty && chat.scene == nil)
      UserDefaults.standard.removeObject(forKey: "desktopAIRevision")
      panel.orderOut(nil)
      panel.alphaValue = 1
      panel.ignoresMouseEvents = false
      print("PASS · AI conversation, consent, WebKit session, history and clear")
      talk.conversation = Conversation()
      print(
        "PASS · timer greeting without capture, quiet, snooze, screen priority, fallback, game and return"
      )
      talk.snooze()
      precondition(talk.snoozedUntil.timeIntervalSinceNow > 3590)
      talk.setEnabled(false)
      talk.resume()
      print(
        "PASS · forms, original avatar, Vision OCR on synthetic image, sensitive topic suppression, replies and snooze"
      )
    }
  }
#endif
