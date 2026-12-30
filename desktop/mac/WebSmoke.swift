#if SMOKE
  import WebKit
  extension App {
    // Advance a virtual animation clock so the test can exercise a full game
    // even when WebKit throttles frames for the off-screen test window.
    func testMobileCourt() async throws {
      let config = WKWebViewConfiguration()
      config.websiteDataStore = .nonPersistent()
      let clock = """
        let testNow=1000, rafID=0
        const callbacks=new Map()
        performance.now=()=>testNow
        window.requestAnimationFrame=fn=>{callbacks.set(++rafID,fn);return rafID}
        window.cancelAnimationFrame=id=>callbacks.delete(id)
        window.nextFrame=()=>{
          testNow+=50
          const work=Array.from(callbacks.values());callbacks.clear()
          work.forEach(fn=>fn(testNow))
        }
        """
      config.userContentController.addUserScript(
        WKUserScript(source: clock, injectionTime: .atDocumentStart, forMainFrameOnly: true))
      let mobile = WKWebView(
        frame: NSRect(x: 0, y: 0, width: 375, height: 812), configuration: config)
      mobile.load(
        URLRequest(url: URL(string: "/?bay=demo&play=ball", relativeTo: site)!.absoluteURL))
      for _ in 0..<60 {
        try await Task.sleep(for: .milliseconds(100))
        if (try? await mobile.evaluateJavaScript(
          "document.querySelector('dialog[open] .rally')?.dataset.phase") as? String) == "ready"
        {
          break
        }
      }
      let check =
        try await mobile.evaluateJavaScript(
          """
          (()=>{const el = document.querySelector('dialog[open] .rally')
          return !!el && el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=375})()
          """) as? Bool
      guard check == true else {
        print("FAIL: phone layout")
        exit(4)
      }
      let shot = try await mobile.takeSnapshot(configuration: nil)
      let png = NSBitmapImageRep(data: shot.tiffRepresentation!)!.representation(
        using: .png, properties: [:])!
      try png.write(to: URL(fileURLWithPath: "outputs/mobile-rally.png"))
      _ = try await mobile.evaluateJavaScript("document.querySelector('.rally-action').click()")
      try await Task.sleep(for: .milliseconds(100))
      _ = try await mobile.evaluateJavaScript("document.querySelector('.rally-top button').click()")
      try await Task.sleep(for: .milliseconds(100))
      let paused =
        try await mobile.evaluateJavaScript("!!document.querySelector('.rally-field span')")
        as? Bool
      precondition(paused == true)
      _ = try await mobile.evaluateJavaScript("document.querySelector('.rally-action').click()")
      var result: String?
      for _ in 0..<360 {
        result =
          try await mobile.evaluateJavaScript(
            """
            (()=>{
              window.nextFrame()
              const game=document.querySelector(".rally")
              if(game.querySelector(".rally-action").dataset.ready==="true")game.querySelector("canvas").click()
              return game.dataset.phase
            })()
            """) as? String
        if result == "won" || result == "miss" { break }
        try await Task.sleep(for: .milliseconds(5))
      }
      guard result == "won" else {
        print("FAIL · game", result ?? "no result")
        exit(5)
      }
      print("PASS · 375px demo deep link, start, pause, resume, six successful returns")
    }
  }
#endif
