import AppKit

struct Remark: Equatable {
  let text: String
  let answer: String
  let reply: String
  init(_ text: String, _ answer: String, _ reply: String) {
    self.text = text
    self.answer = answer
    self.reply = reply
  }
}

// Only the current conversation needs to be kept in memory. A screen topic
// can replace a scheduled greeting, but is never required to start one.
struct Conversation {
  var next = Date().addingTimeInterval(11)
  private var lastSpoke = Date.distantPast
  private var lastLine = ""
  private var away = false
  private var pending: (line: Remark, due: Date, expires: Date)?
  private(set) var greeted = false

  mutating func afterGame(_ line: Remark, now: Date = Date()) {
    let due = max(now.addingTimeInterval(6), lastSpoke.addingTimeInterval(45))
    pending = (line, due, now.addingTimeInterval(70))
    next = max(next, due)
  }
  mutating func observeIdle(_ seconds: Double, now: Date) {
    if seconds >= 180 {
      away = true
    } else if seconds < 20 && away {
      away = false
      if greeted && now.timeIntervalSince(lastSpoke) >= 180 {
        let line = Remark("你回来啦！我刚才给你留了个位置。", "挤一挤", "靠过来一点，这里刚好坐得下我们两个。")
        pending = (line, now, now.addingTimeInterval(45))
      }
    }
  }
  mutating func didSpeak(_ line: Remark, now: Date) {
    greeted = true
    lastLine = line.text
    lastSpoke = now
    next = now.addingTimeInterval(.random(in: 180...300))
    pending = nil
  }
  func event(at now: Date) -> Remark? {
    guard let pending, now >= pending.due, now < pending.expires,
      now.timeIntervalSince(lastSpoke) >= 45
    else { return nil }
    return pending.line
  }
  func everyday(at now: Date, form: PetForm, destination: String?) -> Remark {
    if !greeted {
      return Remark("我来陪你啦。先跟我击个掌？", "击掌", "啪！送你一颗闪闪的好运星。")
    }
    var lines = [
      Remark("我在想，浪花打到岸上会不会痒？", "会吧", "难怪每次一靠岸，我就想笑。"),
      Remark("刚才偷偷练了个新动作，要看吗？", "看看", "锵锵！送你一小把星星。"),
      Remark("来比赛眨眼吧，谁先眨谁输。", "开始", "哎呀，我一笑就眯眼了。你赢啦！"),
      Remark("要和我一起伸个懒腰吗？", "一起", "手举高一点，呼——舒服多啦。"),
    ]
    let hour = Calendar.current.component(.hour, from: now)
    switch hour {
    case 6..<11: lines.append(Remark("早呀，今天第一口水喝了吗？", "这就喝", "咕噜。我也陪你喝一口。"))
    case 11..<14: lines.append(Remark("今天午饭吃什么？我想听听菜单。", "你猜", "我猜有一样是你最喜欢的。"))
    case 14..<18: lines.append(Remark("要不要一起看十秒钟远处的东西？", "好啊", "我找到了天边一朵很像你的云。"))
    default: lines.append(Remark("夜里的海面好安静。要听个秘密吗？", "说吧", "星星掉进海里，就变成了发光的小鱼。"))
    }
    if let place = destination {
      lines.append(Remark("去\(place.prefix(10))的路上，要替你捎点什么？", "一阵风", "好，我把它藏进下一封信里。"))
    }
    switch form {
    case .whale: lines.append(Remark("我能吹一串泡泡。你要圆的还是星星的？", "星星的", "接住啦！这颗闪得最亮。"))
    case .cat: lines.append(Remark("我把爪子收起来了，像不像小面包？", "像极了", "刚烤好的，还会咕噜咕噜响。"))
    case .dog: lines.append(Remark("我的尾巴好像有自己的想法。", "它说啥", "它说，见到你就停不下来！"))
    case .courier: lines.append(Remark("今天的信封有点鼓，猜猜里面藏了什么？", "贝壳吗？", "差一点，是一只非要跟我来送信的小鲸鱼。"))
    case .sailor: lines.append(Remark("船长，今天想往哪边开？", "追着云", "收到！下一站就叫棉花糖岛。"))
    }
    return lines.filter { $0.text != lastLine }.randomElement() ?? lines[0]
  }
}

extension ArcadeView {
  var roundRemark: Remark? {
    guard finished else { return nil }
    switch kind {
    case .sling:
      return sling.won
        ? Remark("刚才那一弹好远！海星都自由啦。", "击掌", "啪！这一下也很响亮。")
        : Remark("下一次，我想从高一点的地方飞过去。", "试试看", "记得往左下拉，我负责飞。")
    case .baseball: return Remark("刚才八个球，我们打中了 \(baseball.hits) 个。", "好搭档", "下次盯住金色那一格，我想打个全垒打。")
    case .dive: return Remark("刚才那趟潜水，捡到了 \(dive.count) 颗珍珠。", "辛苦啦", "下次我带你走珊瑚中间那条小路。")
    case .run: return Remark("刚刚一口气跨过了 \(run.cleared) 只螃蟹！", "歇一歇", "好，趁螃蟹还没追来。")
    case .rain: return Remark("接到了 \(rain.score) 颗星，来许个愿吗？", "许好了", "嘘，不说出来才灵。")
    case .shells: return Remark("五轮找对了 \(shells.correct) 次，你是怎么跟住的？", "靠直觉", "下次我也试试，相信第一眼。")
    }
  }
}
