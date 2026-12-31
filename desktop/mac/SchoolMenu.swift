import AppKit
import WebKit

struct BayChoice: Decodable {
  let id, name: String
}

extension App {
  func populateSchool(_ menu: NSMenu) {
    menu.autoenablesItems = false
    func row(_ title: String, _ action: Selector? = nil, _ key: String? = nil, enabled: Bool = true)
    {
      let item = menu.addItem(withTitle: title, action: action, keyEquivalent: "")
      item.target = self
      item.representedObject = key
      item.isEnabled = action != nil && enabled
    }
    guard let main = state.resident else {
      row("登录海湾，接自己的鲸鱼来", #selector(openBay))
      return
    }
    row(main.name + " · 主伙伴（最多共 3 只）")
    let full = school.keys.count >= 2
    for key in school.keys {
      let name = school.members.first { $0.key == key }?.pet.name ?? "同步中的伙伴"
      row("送回 " + name, #selector(toggleMember(_:)), key)
    }
    if !full {
      row("从我的海湾邀请…", #selector(pickFromBay), enabled: ready && !state.offline)
      for (key, name, _) in School.guests where !school.keys.contains(key) {
        row("邀请 " + name + " · 本地访客", #selector(toggleMember(_:)), key)
      }
    }
    if !school.keys.isEmpty {
      menu.addItem(.separator())
      let count = ([main] + school.members.map(\.pet)).filter { !$0.asleep }.count
      row(
        state.quiet ? "免打扰中" : count < 2 ? "等伙伴睡醒" : "聊两句", #selector(chatNow),
        enabled: count >= 2 && !state.quiet && !state.offline && panel.isVisible
          && !window.isVisible)
      row(school.automatic ? "暂停自动闲聊" : "开启自动闲聊", #selector(toggleSchoolChat))
      row("只留主伙伴", #selector(clearSchool))
    }
  }

  @objc func chatNow() {
    closeChat()
    hideDeck()
    state.finishInvitation()
    state.endComment()
    state.expanded = false
    // NSMenu is still tracking when its action is delivered.
    DispatchQueue.main.async { [weak self] in self?.startSchoolChat() }
  }
  @objc func toggleSchoolChat() {
    school.automatic.toggle()
    endSchoolChat()
    school.nextChat = school.now + 2
    school.save()
  }
  @objc func clearSchool() {
    school.keys = []
    school.save()
    syncSchool()
  }
  @objc func toggleMember(_ item: NSMenuItem) {
    guard let key = item.representedObject as? String, let id = school.owner,
      id == state.resident?.id, key != "bay:" + id
    else { return }
    if school.keys.contains(key) {
      school.keys.removeAll { $0 == key }
    } else if school.keys.count < 2 {
      school.keys.append(key)
    }
    school.save()
    syncSchool()
  }

  // Keep the feed inside the signed-in page. Only the picker needs a roster.
  func roster(_ completion: @escaping ([BayChoice]?) -> Void) {
    let owner = school.owner
    let token = epoch
    channel.callAsyncJavaScript(
      """
        const r = await fetch('/api/sea', {cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)})
        if (!r.ok) throw Error()
        const {whales} = await r.json()
        return JSON.stringify(whales.filter(w=>w.mine===1 || w.mine===true).map(({id,name})=>({id,name})))
      """, arguments: [:], in: nil, in: .page
    ) { [weak self] result in
      guard let self, owner == self.school.owner, token == self.epoch, !self.signingOut else {
        return
      }
      guard case .success(let json as String) = result,
        let list = try? JSONDecoder().decode([BayChoice].self, from: Data(json.utf8)),
        list.contains(where: { $0.id == owner })
      else {
        completion(nil)
        return
      }
      completion(list.filter { $0.id != owner })
    }
  }
  @objc func pickFromBay() {
    let point = NSEvent.mouseLocation
    roster { [weak self] list in
      guard let self, !self.state.playing else { return }
      let menu = NSMenu()
      for choice in list ?? [] where !self.school.keys.contains("bay:" + choice.id) {
        let item = menu.addItem(
          withTitle: "邀请 " + choice.name, action: #selector(self.toggleMember(_:)),
          keyEquivalent: "")
        item.target = self
        item.representedObject = "bay:" + choice.id
      }
      if menu.items.isEmpty {
        let title = list == nil ? "读取失败，点此重新同步" : "还没有其他伙伴，打开海湾"
        let item = menu.addItem(
          withTitle: title, action: list == nil ? #selector(self.refresh) : #selector(self.openBay),
          keyEquivalent: "")
        item.target = self
      }
      self.menuOpen = true
      defer { self.menuOpen = false }
      menu.popUp(positioning: nil, at: point, in: nil)
    }
  }

  func syncSchool() {
    school.request += 1
    let request = school.request
    let owner = state.resident?.id
    let changed = owner != school.owner
    if changed {
      school.owner = owner
      school.turn = 0
      school.recent = []
      school.keys = []
      if let owner {
        let saved = UserDefaults.standard.stringArray(forKey: "school." + owner) ?? []
        for key in saved
        where school.keys.count < 2 && !school.keys.contains(key)
          && (School.guests.contains { $0.0 == key }
            || (key.hasPrefix("bay:") && key != "bay:" + owner))
        {
          school.keys.append(key)
        }
        school.automatic = !UserDefaults.standard.bool(forKey: "school.manual." + owner)
      }
    }
    if changed || state.resident?.asleep == true && school.lines.contains(where: { $0.0 == owner })
    {
      endSchoolChat()
    }
    if school.members.contains(where: { !school.keys.contains($0.key) }) { endSchoolChat() }
    let keys = school.keys
    school.members.removeAll { member in
      if changed || !keys.contains(member.key) {
        member.detach()
        return true
      }
      return false
    }
    if school.members.isEmpty {
      school.timer?.invalidate()
      school.timer = nil
    }
    guard let owner else { return }
    for key in school.keys {
      if let (_, name, nature) = School.guests.first(where: { $0.0 == key }) {
        guard !school.members.contains(where: { $0.key == key }),
          let image = Bundle.main.image(forResource: "buddy" + key.suffix(1))
        else { continue }
        let guest = Resident(
          id: key, name: name, status: "在家休息", activity: "", greeting: "",
          again: "", avatar: "", destination: nil, eta: nil, returned: nil, temperament: nature)
        attach(key: key, pet: guest, image: image)
        continue
      }
      let id = String(key.dropFirst(4))
      guard ready, !signingOut, !state.offline, !id.isEmpty, id != owner else { continue }
      channel.callAsyncJavaScript(
        "return await window.jingyuCompanion(id)", arguments: ["id": id], in: nil, in: .page
      ) {
        [weak self] result in
        guard let self, request == self.school.request, self.school.owner == owner,
          self.state.resident?.id == owner, !self.signingOut, self.school.keys.contains(key),
          !self.state.offline,
          case .success(let json as String) = result,
          let snapshot = try? JSONDecoder().decode(Snapshot.self, from: Data(json.utf8))
        else { return }
        guard let pet = snapshot.pet, pet.id == id, let bytes = Data(base64Encoded: pet.avatar),
          let image = NSImage(data: bytes)
        else {
          let wasNew = !self.school.members.contains { $0.key == key }
          self.school.keys.removeAll { $0 == key }
          self.school.save()
          self.syncSchool()
          if wasNew && !self.state.quiet && !self.state.playing && !self.chatPanel.isVisible {
            self.state.schoolNotice("请先让这只鲸鱼去一次自己的海湾，再邀请它。")
          }
          return
        }
        self.attach(key: key, pet: pet, image: image)
      }
    }
  }

  private func attach(key: String, pet: Resident, image: NSImage) {
    if let existing = school.members.first(where: { $0.key == key }) {
      if existing.pet.avatar != pet.avatar {
        existing.image = image
      }
      if pet.asleep && !existing.pet.asleep { endSchoolChat() }
      existing.pet = pet
      return
    }
    guard school.members.count < 2 else { return }
    endSchoolChat()
    school.members.append(SchoolMate(key: key, pet: pet, image: image, app: self))
    arrangeSchool()
    school.nextChat = school.now + 2
    school.encounterAfter = school.nextChat + 60
    if school.timer == nil {
      school.timer = Timer.scheduledTimer(withTimeInterval: 1.0 / 25, repeats: true) {
        [weak self] _ in
        MainActor.assumeIsolated { self?.schoolTick() }
      }
    }
    schoolTick()
  }
}
