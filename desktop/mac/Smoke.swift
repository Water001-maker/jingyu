#if SMOKE
  import AppKit
  import WebKit
  extension App {
    func smoke() {
      Task { @MainActor in
        for _ in 0..<100 where state.connecting { try? await Task.sleep(for: .milliseconds(100)) }
        guard let r = state.resident, let image = state.avatar, image.size.width > 50,
          r.returned?.item == "彩虹贝"
        else {
          print("FAIL: missing snapshot", ready, state.offline)
          exit(2)
        }
        precondition(state.expanded)
        let view = panel.contentView!
        view.layoutSubtreeIfNeeded()
        let bitmap = view.bitmapImageRepForCachingDisplay(in: view.bounds)!
        view.cacheDisplay(in: view.bounds, to: bitmap)
        try! bitmap.representation(using: .png, properties: [:])!.write(
          to: URL(fileURLWithPath: "outputs/desktop-preview.png"))
        state.greet()
        precondition(state.line == r.greeting)
        state.greet()
        precondition(state.line == r.again)
        state.quiet = true
        state.receive(r)
        precondition(!state.expanded)
        state.quiet = false
        state.acknowledge()
        for _ in 0..<100 where state.saving { try? await Task.sleep(for: .milliseconds(100)) }
        precondition(
          state.resident?.id == r.id && state.resident?.returned == nil && !state.offline)
        let home = Resident(
          id: "example", name: "喵！", status: "在家休息", activity: "在晒太阳", greeting: r.greeting,
          again: r.again, avatar: r.avatar, destination: nil, eta: nil, returned: nil)
        let later = Date().addingTimeInterval(300)
        UserDefaults.standard.removeObject(forKey: "nextInvitation")
        state.receive(home)
        state.expanded = false
        precondition(!state.offer(at: Date()))
        state.quiet = true
        precondition(!state.offer(at: later))
        state.quiet = false
        precondition(state.offer(at: later))
        try? await Task.sleep(for: .milliseconds(180))
        view.layoutSubtreeIfNeeded()
        view.cacheDisplay(in: view.bounds, to: bitmap)
        try! bitmap.representation(using: .png, properties: [:])!.write(
          to: URL(fileURLWithPath: "outputs/invite-preview.png"))
        state.decline()
        precondition(!state.invitation && !state.offer(at: later.addingTimeInterval(7200)))
        precondition(state.offer(at: later.addingTimeInterval(14400)))
        playBall()
        precondition(!state.invitation && !state.expanded)
        for _ in 0..<45 {
          try? await Task.sleep(for: .milliseconds(100))
          if (try? await court.view.evaluateJavaScript(
            "document.querySelector('.rally')?.dataset.phase") as? String) == "ready"
          {
            break
          }
        }
        guard
          let page = try? await court.view.evaluateJavaScript("document.body.innerText") as? String,
          page.contains("喵！和我")
        else {
          print("FAIL: local court", court.window.title)
          print(
            (try? await court.view.evaluateJavaScript(
              "document.body.innerText+':'+typeof window.mountGame+location.href")) ?? "failure")
          exit(3)
        }
        try? await Task.sleep(for: .milliseconds(240))
        let shot = try! await court.view.takeSnapshot(configuration: nil)
        let png = NSBitmapImageRep(data: shot.tiffRepresentation!)!.representation(
          using: .png, properties: [:])!
        try! png.write(to: URL(fileURLWithPath: "outputs/rally-preview.png"))
        _ = try! await court.view.evaluateJavaScript(
          "document.querySelector('.rally-action').click()")
        try? await Task.sleep(for: .milliseconds(100))
        let phase =
          try! await court.view.evaluateJavaScript("document.querySelector('.rally').dataset.phase")
          as? String
        precondition(phase == "incoming")
        court.discard()
        print("PASS · quiet, defer, invitation, accept, local WebKit game and serve")
        // Drop a poll and resume on a different selected whale. The old
        // resident must not be retained once the session disappears.
        sync()
        for _ in 0..<100 where syncing { try? await Task.sleep(for: .milliseconds(100)) }
        precondition(state.offline && state.resident?.id == r.id)
        state.greet()
        precondition(state.body.contains("摸到我"))
        sync()
        for _ in 0..<100 where state.offline { try? await Task.sleep(for: .milliseconds(100)) }
        precondition(
          state.resident?.id == "next" && state.line.isEmpty && state.resident?.asleep == true)
        precondition(!state.expanded)
        sync()
        for _ in 0..<100 where syncing { try? await Task.sleep(for: .milliseconds(100)) }
        precondition(!state.offline)
        precondition(state.resident == nil && state.avatar == nil)
        print(
          "PASS · WebKit avatar, SwiftUI panel, repeated touch, quiet, acknowledgement, reconnect, switched resident, sleep and logout cleanup"
        )
        do { try await testMobileCourt() } catch {
          print(error)
          exit(6)
        }
        exit(0)
      }
    }
  }
#endif
