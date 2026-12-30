#if SMOKE
  import AppKit
  import SwiftUI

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
      UserDefaults.standard.removeObject(forKey: "desktopAIRevision")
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
      chatPanel.contentView = NSHostingView(rootView: ChatCard(chat: chat, state: state))
      chatPanel.setContentSize(NSSize(width: 360, height: 424))
      try? await Task.sleep(for: .milliseconds(200))
      capture(chatPanel, "chat")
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
