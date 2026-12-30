#if SMOKE
  import AppKit

  extension App {
    func testDesktopBall() {
      clock?.invalidate()
      let start = startPoint!
      let first = fetch!.whale
      let sameWhale = panel.contentView
      func advance(_ t: CGFloat) {
        fetch?.advance(t)
        drawTurn()
      }
      func send(_ kind: NSEvent.EventType, _ point: CGPoint, _ time: Double) {
        let location = ballPanel.convertPoint(fromScreen: point)
        let e = NSEvent.mouseEvent(
          with: kind, location: location, modifierFlags: [], timestamp: time,
          windowNumber: ballPanel.windowNumber, context: nil, eventNumber: 1, clickCount: 1,
          pressure: 1)!
        switch kind {
        case .leftMouseDown: ballView.mouseDown(with: e)
        case .leftMouseDragged: ballView.mouseDragged(with: e)
        default: ballView.mouseUp(with: e)
        }
      }
      precondition(state.game?.count == 0 && !window.isVisible)
      advance(2)
      let here = fetch!.ball
      send(.leftMouseDown, here, 0)
      precondition(fetch!.turn == .held)
      send(.leftMouseUp, here, 0.08)
      precondition(fetch!.turn == .chasing)
      advance(3)
      precondition(fetch!.catches == 1 && fetch!.turn == .waiting && first.x != fetch!.whale.x)
      let next = fetch!.ball
      let aim = CGPoint(x: fetch!.area.midX, y: fetch!.area.midY)
      send(.leftMouseDown, next, 1)
      // Hold at the midpoint first. The original window may be on either side.
      send(.leftMouseDragged, aim, 1.24)
      precondition(abs(fetch!.ball.x - aim.x) < 1)
      let flick = CGPoint(x: aim.x + 42, y: aim.y + 20)
      send(.leftMouseDragged, flick, 1.28)
      send(.leftMouseUp, flick, 1.29)
      precondition(fetch!.velocity.x > 0 && fetch!.velocity.y > 0)
      advance(12)
      precondition(fetch!.catches == 2)
      for i in 3...6 {
        let at = fetch!.ball
        send(.leftMouseDown, at, Double(i))
        send(.leftMouseUp, at, Double(i) + 0.05)
        advance(3)
        precondition(fetch!.catches == i)
      }
      precondition(fetch!.turn == .celebrating && panel.contentView === sameWhale)
      playBall()
      precondition(fetch!.catches == 0 && startPoint == start)
      endBall()
      precondition(
        panel.frame.origin == start && !ballPanel.isVisible && clock == nil && state.game == nil)

      // Both sides of the screen, including the far corners.
      let frame = (panel.screen ?? NSScreen.main!).visibleFrame
      for x in [first.x, frame.minX + 140, frame.maxX - 140] {
        panel.setFrameOrigin(CGPoint(x: x - panel.frame.width / 2, y: start.y))
        playBall()
        clock?.invalidate()
        advance(2)
        let at = fetch!.ball
        send(.leftMouseDown, at, 1)
        send(.leftMouseDragged, aim, 1.24)
        send(.leftMouseDragged, flick, 1.28)
        send(.leftMouseUp, flick, 1.29)
        precondition(fetch!.velocity.x > 0 && fetch!.velocity.y > 0)
        advance(12)
        precondition(fetch!.catches == 1 && fetch!.turn == .waiting)
        advance(46)
        precondition(fetch!.expired)
        endBall()
      }
      panel.setFrameOrigin(start)
      // A long throw on a wide screen can rotate past ten full turns.
      for angle: CGFloat in [-225, 225] {
        ballView.spin = angle
        let bitmap = ballView.bitmapImageRepForCachingDisplay(in: ballView.bounds)!
        ballView.cacheDisplay(in: ballView.bounds, to: bitmap)
      }
      // Negative display origins, high-speed throws to the edges and reduced motion.
      for width in [800, 1440, 3840] {
        for slow in [true, false] {
          let area = CGRect(x: -width, y: 22, width: width, height: 640)
          var f = Fetch(area: area, whale: CGPoint(x: area.midX, y: 150), reduced: slow)
          for i in 1...6 {
            f.grab()
            f.drag(to: CGPoint(x: i.isMultiple(of: 2) ? area.minX : area.maxX, y: area.maxY))
            f.release(flick: CGPoint(x: i.isMultiple(of: 2) ? -1800 : 1800, y: 1200))
            for _ in 0..<1500 {
              f.advance(1 / 60)
              precondition(area.contains(f.ball) && area.contains(f.whale))
              if f.catches == i { break }
            }
            precondition(f.catches == i)
          }
          f.advance(10)
          precondition(f.expired)
        }
      }
    }
  }
#endif
