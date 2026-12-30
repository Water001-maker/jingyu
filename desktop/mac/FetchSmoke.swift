#if SMOKE
  import AppKit

  extension App {
    func testDesktopBall() async {
      clock?.invalidate()
      stopArrival()
      let start = startPoint!
      let sameWhale = panel.contentView
      let area = fetch!.area
      let left = CGPoint(x: area.minX + 100, y: area.minY + 115)
      let right = CGPoint(x: area.maxX - 100, y: area.midY)
      precondition(state.game?.count == 0 && !window.isVisible)
      precondition(panel.ignoresMouseEvents && ballPanel.ignoresMouseEvents)
      fetch!.advance(0.45, pointer: right)
      drawTurn()
      precondition(abs(fetch!.whale.x - right.x) < 1 && abs(fetch!.whale.y - right.y + 42) < 1)
      pauseBall()
      let frozen = fetch!
      fetch!.advance(4, pointer: left)
      precondition(state.game!.paused && fetch!.whale == frozen.whale && fetch!.time == frozen.time)
      pauseBall()
      fetch!.advance(0.45, pointer: left)
      precondition(abs(fetch!.whale.x - left.x) < 1 && abs(fetch!.whale.y - left.y + 42) < 1)
      // Stay far from the first drop. No automatic pursuit or points.
      let away = fetch!.ball.x < area.midX ? right : left
      fetch!.advance(2.4, pointer: away)
      precondition(fetch!.turn == .missed && fetch!.catches == 0)
      fetch!.advance(0.9, pointer: away)
      precondition(fetch!.turn == .ready)
      func win() {
        for _ in 0..<1800 {
          let pointer = CGPoint(x: fetch!.ball.x, y: area.minY + 130)
          fetch!.advance(1 / 60, pointer: pointer)
          if fetch!.turn == .celebrating { break }
        }
        precondition(fetch!.turn == .celebrating)
        drawTurn()
        precondition(state.game?.count == 6 && panel.contentView === sameWhale)
        precondition(fetch == nil && clock == nil && !state.playing && !panel.ignoresMouseEvents)
        precondition(replayTimeout != nil)
      }
      win()
      let began = ProcessInfo.processInfo.systemUptime
      let finished = panel.frame.origin
      var previous = hypot(finished.x - start.x, finished.y - start.y)
      var steps = 0
      for _ in 0..<100 where returnTask != nil {
        try? await Task.sleep(for: .milliseconds(10))
        let point = panel.frame.origin
        let distance = hypot(point.x - start.x, point.y - start.y)
        precondition(distance <= previous + 1)
        if distance < previous { steps += 1 }
        previous = distance
      }
      let elapsed = ProcessInfo.processInfo.systemUptime - began
      print("PASS · finish to home", elapsed, "s; glide steps", steps)
      precondition(returnTask == nil && panel.frame.origin == start && startPoint == nil)
      precondition(state.game?.count == 6 && !state.playing)
      // The replay affordance can expire independently of the pet.
      for _ in 0..<50 where replayTimeout != nil {
        try? await Task.sleep(for: .milliseconds(100))
      }
      precondition(state.game == nil && replayTimeout == nil)
      playBall()
      win()
      state.play()
      precondition(fetch!.catches == 0 && startPoint == start)
      precondition(replayTimeout == nil && returnTask == nil && state.playing)
      state.pauseGame()
      state.closeGame()
      precondition(clock == nil && state.game == nil && !panel.ignoresMouseEvents)
      endBall()
      precondition(panel.frame.origin == start && !ballPanel.isVisible && !scorePanel.isVisible)
      // An explicit close while far from home also unlocks the pet immediately.
      playBall()
      let target = start.x < area.midX ? right : left
      stopArrival()
      fetch!.advance(0.45, pointer: target)
      drawTurn()
      state.closeGame()
      precondition(fetch == nil && clock == nil && state.game == nil && !state.playing)
      try? await Task.sleep(for: .milliseconds(650))
      precondition(panel.frame.origin == start && returnTask == nil)

      // A new drag owns the pet, even if the previous glide is still sleeping.
      if !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
        playBall()
        stopArrival()
        fetch!.advance(0.45, pointer: target)
        drawTurn()
        state.closeGame()
        precondition(returnTask != nil)
        try? await Task.sleep(for: .milliseconds(45))
        drag(true)
        drag(false)
        precondition(returnTask == nil && startPoint == nil)
        let chosen = panel.frame.origin
        try? await Task.sleep(for: .milliseconds(530))
        precondition(panel.frame.origin == chosen)
        panel.setFrameOrigin(start)
      }

      for width in [800, 1440, 3840] {
        for slow in [true, false] {
          let area = CGRect(x: -width, y: 22, width: width, height: 640)
          let start = CGPoint(x: area.midX - 50, y: area.midY)
          var f = Fetch(area: area, whale: start, reduced: slow)
          let corner = CGPoint(x: area.minX - 200, y: area.maxY + 100)
          f.advance(0.5, pointer: corner)
          precondition(area.contains(f.whale) && area.contains(f.ball))
          // Intercept the falling ball in midair, then let the next one hit the floor.
          for _ in 0..<240 where f.catches == 0 {
            let aim = CGPoint(x: f.ball.x, y: area.midY)
            f.advance(1 / 60, pointer: aim)
          }
          precondition(f.catches == 1 && f.velocity.y > 0 && f.ball.y > area.midY - 20)
          let miss = CGPoint(x: area.maxX - 80, y: area.minY + 90)
          for _ in 0..<320 where f.turn != .missed {
            f.advance(1 / 60, pointer: miss)
            precondition(area.contains(f.ball) && area.contains(f.whale))
          }
          precondition(f.turn == .missed && f.catches == 1)
          if slow { precondition(f.spin == 0) }
          f.advance(46, pointer: miss)
          precondition(f.expired && f.catches == 1)
        }
      }
    }
  }
#endif
