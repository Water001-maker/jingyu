#if SMOKE
  import AppKit
  extension App {
    func testSchool() async {
      let choices: [BayChoice]? = await withCheckedContinuation { continuation in
        roster { continuation.resume(returning: $0) }
      }
      precondition(choices?.map(\.id) == ["friend"])
      let wasVisible = panel.isVisible
      let alpha = panel.alphaValue
      panel.alphaValue = 0
      panel.orderFrontRegardless()
      state.expanded = false
      clearSchool()
      school.automatic = true
      func pick(_ key: String) {
        let item = NSMenuItem()
        item.representedObject = key
        toggleMember(item)
      }
      pick("guest5")
      pick("bay:friend")
      pick("guest6")
      for _ in 0..<80 where school.members.count != 2 {
        try? await Task.sleep(for: .milliseconds(50))
      }
      precondition(school.members.count == 2 && school.keys == ["guest5", "bay:friend"])
      let pink = school.members[0]
      let green = school.members[1]
      precondition(green.pet.name == "星砂" && pink.panel.isVisible && green.panel.isVisible)
      precondition(pink.panel.frame != green.panel.frame && pink.panel.frame != panel.frame)
      school.nextChat = 0
      schoolTick()
      precondition(state.schoolLine != nil && school.lines.count == 3)
      school.nextLine = 0
      schoolTick()
      precondition(state.schoolLine == nil && pink.line != nil)
      try? await Task.sleep(for: .milliseconds(180))
      let image = NSImage(size: NSSize(width: 678, height: 240))
      image.lockFocus()
      NSColor(calibratedRed: 0.85, green: 0.95, blue: 1, alpha: 1).setFill()
      NSRect(origin: .zero, size: image.size).fill()
      let windows = [panel, pink.panel, green.panel].sorted { $0.frame.minX < $1.frame.minX }
      for (index, window) in windows.enumerated() {
        let view = window.contentView!
        view.layoutSubtreeIfNeeded()
        let rep = view.bitmapImageRepForCachingDisplay(in: view.bounds)!
        view.cacheDisplay(in: view.bounds, to: rep)
        let layer = NSImage(size: view.bounds.size)
        layer.addRepresentation(rep)
        layer.draw(
          in: CGRect(x: 1 + index * 220, y: 4, width: 236, height: 230), from: .zero,
          operation: .sourceOver, fraction: 1)
      }
      image.unlockFocus()
      try! NSBitmapImageRep(data: image.tiffRepresentation!)!.representation(
        using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "outputs/school.png"))
      school.nextLine = 0
      schoolTick()
      precondition(pink.line == nil && green.line != nil)
      mute()
      precondition(!school.speaking && green.line == nil)
      mute()
      toggleSchoolChat()
      school.nextChat = 0
      schoolTick()
      precondition(!school.speaking)
      chatNow()
      try? await Task.sleep(for: .milliseconds(140))
      precondition(school.speaking)
      dismissTransientWindows()
      precondition(!school.speaking)
      startSchoolChat(first: "friend")
      precondition(green.line != nil)
      state.arcade = true
      schoolTick()
      precondition(!green.panel.isVisible && !school.speaking)
      state.arcade = false
      schoolTick()
      precondition(green.panel.isVisible)
      pick("guest5")
      precondition(!pink.panel.isVisible && school.members.count == 1)
      let saved = state.resident
      state.receive(nil)
      syncSchool()
      precondition(school.owner == nil && !green.panel.isVisible && school.timer == nil)
      state.receive(saved)
      syncSchool()
      precondition(!school.automatic && school.keys == ["bay:friend"])
      toggleSchoolChat()
      clearSchool()
      try? await Task.sleep(for: .milliseconds(150))
      precondition(school.members.isEmpty && school.keys.isEmpty)
      if !wasVisible { panel.orderOut(nil) }
      panel.alphaValue = alpha
      print(
        "PASS · owned roster, three companions, alternating speech, manual chat, mute, game, removal, account reset and stale sync"
      )
    }
  }
#endif
