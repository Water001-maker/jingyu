import AppKit

@main
struct JingyuNative {
  static func category(name: String, id: String, path: String, kind: String, extra: Set<String>) -> String {
    if id == "com.apple.finder" || id == "fun.deepocean.jingyu.pet" { return "normal" }
    if extra.contains(name.lowercased()) { return "game" }
    if kind.hasPrefix("public.app-category.games") || kind.hasSuffix("-games")
      || path.lowercased().contains("/steamapps/common/")
      || ["com.riotgames.leagueoflegends", "com.blizzard.worldofwarcraft",
          "com.roblox.robloxplayer", "com.mojang.minecraft", "com.valvesoftware.dota2"].contains(id)
    { return "game" }
    if ["chrome", "safari", "firefox", "edgemac", "vlc", "iina", "quicktime", "bilibili"].contains(where: { id.contains($0) }) {
      return "media"
    }
    if ["office", "microsoft", "xcode", "pages", "numbers", "keynote", "vscode"].contains(where: { id.contains($0) }) {
      return "office"
    }
    return "normal"
  }

  @MainActor static func watch(_ parent: pid_t) async {
    let extra = Set((readLine() ?? "").lowercased().split(separator: "|").map(String.init))
    var last = ""
    while getppid() == parent {
      var value = "normal"
      if let app = NSWorkspace.shared.frontmostApplication, !app.isHidden, !app.isTerminated,
        app.processIdentifier != parent, let url = app.bundleURL {
        let kind = Bundle(url: url)?.object(forInfoDictionaryKey: "LSApplicationCategoryType") as? String ?? ""
        value = category(name: url.deletingPathExtension().lastPathComponent,
          id: app.bundleIdentifier?.lowercased() ?? "", path: url.path, kind: kind, extra: extra)
      }
      if last != value {
        FileHandle.standardOutput.write(Data((value + "\n").utf8))
        last = value
      }
      try? await Task.sleep(nanoseconds: 300_000_000)
    }
  }

  @available(macOS 14.0, *)
  @MainActor static func scene(_ mode: String, pet: CGPoint) async throws -> String {
    guard let front = NSWorkspace.shared.frontmostApplication,
      ScreenTopic.allowed(front.bundleIdentifier ?? "") else { return "skip" }
    let pid = front.processIdentifier
    guard CGPreflightScreenCaptureAccess() || CGRequestScreenCaptureAccess() else { return "capture" }
    let allowed = { NSWorkspace.shared.frontmostApplication?.processIdentifier == pid }
    if mode == "front" {
      guard let (id, topic) = try await ScreenTalk.inspect(pid, permitted: allowed),
        allowed(), ScreenTalk.frontID(pid) == id else { return "none" }
      return topic.rawValue
    }
    guard mode == "whole" else { return "skip" }
    var display: CGDirectDisplayID = 0
    var count: UInt32 = 0
    guard CGGetDisplaysWithPoint(pet, 1, &display, &count) == .success, count == 1,
      let result = try await DesktopVision.capture(displayID: display, pet: pet, previous: nil, allowed: allowed),
      allowed() else { return "skip" }
    return ([result.topic.rawValue] + result.cues).prefix(8).joined(separator: " ")
  }

  @MainActor static func main() async {
    let args = Array(CommandLine.arguments.dropFirst())
    if args == ["--test"] {
      precondition(category(name:"Safari", id:"com.apple.safari", path:"", kind:"", extra:[]) == "media")
      precondition(category(name:"Game", id:"", path:"", kind:"public.app-category.action-games", extra:[]) == "game")
      precondition(category(name:"Play", id:"", path:"", kind:"", extra:["play"]) == "game")
      precondition(category(name:"Finder", id:"com.apple.finder", path:"", kind:"", extra:[]) == "normal")
      precondition(ScreenTopic.classify("播放速度 弹幕") == .video && ScreenTopic.classify("密码 弹幕") == nil)
      print("Native classification OK")
    } else if args.count == 1, let parent = pid_t(args[0]) {
      await watch(parent)
    } else if args.count == 4, let x = Double(args[2]), let y = Double(args[3]), #available(macOS 14.0, *) {
      do { print(try await scene(args[0], pet: CGPoint(x: x, y: y))) }
      catch is ScreenTopic.RecognitionError { print("ocr") }
      catch { print("capture") }
    } else { print("capture") }
  }
}
