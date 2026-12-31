import AppKit

extension App {
  // AppKit delivers other apps' clicks to a non-consuming global monitor.
  // We never need the target app, coordinates, keystrokes or event contents.
  func watchOutsideClicks() {
    let buttons: NSEvent.EventTypeMask = [.leftMouseDown, .rightMouseDown, .otherMouseDown]
    outsideMonitor = NSEvent.addGlobalMonitorForEvents(matching: buttons) { [weak self] _ in
      self?.dismissTransientWindows()
    }
    localMonitor = NSEvent.addLocalMonitorForEvents(matching: buttons) { [weak self] event in
      guard let self, let target = event.window else { return event }
      if target !== self.letter && self.letter.isVisible { self.letter.orderOut(nil) }
      if target !== self.quickMenu && self.quickMenu.isVisible { self.quickMenu.orderOut(nil) }
      if target === self.window {
        self.dismissTransientWindows(keepingBay: true)
      } else if target === self.panel || target === self.chatPanel || target === self.deck {
        self.parkBay()
      }
      return event
    }
  }

  func applicationWillTerminate(_ notification: Notification) {
    if let outsideMonitor { NSEvent.removeMonitor(outsideMonitor) }
    if let localMonitor { NSEvent.removeMonitor(localMonitor) }
  }

  func parkBay() {
    guard window.isVisible, !window.isMiniaturized, window.attachedSheet == nil,
      NSApp.modalWindow == nil, !menuOpen
    else { return }
    // Do not navigate or discard a partially edited profile on a click away.
    bayParked = true
    window.orderOut(nil)
    sync()
  }

  func dismissTransientWindows(keepingBay: Bool = false) {
    endSchoolChat()
    if letter.isVisible { letter.orderOut(nil) }
    if quickMenu.isVisible { quickMenu.orderOut(nil) }
    guard !menuOpen, !state.moving, NSApp.modalWindow == nil, window.attachedSheet == nil else {
      return
    }
    guard
      chatPanel.isVisible || deck.isVisible || state.expanded || state.invitation
        || (!keepingBay && window.isVisible)
    else { return }
    if !keepingBay { parkBay() }
    if chatPanel.isVisible { closeChat() }
    hideDeck()
    state.endComment()
    state.finishInvitation()
    state.expanded = false
    // No immediate reopen from an elapsed timer or an in-flight automatic response.
    talk.cancelJob()
    talk.next = max(talk.next, Date().addingTimeInterval(45))
    talk.conversation.next = max(talk.conversation.next, Date().addingTimeInterval(45))
  }
}
