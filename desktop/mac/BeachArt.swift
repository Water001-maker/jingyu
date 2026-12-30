import AppKit

enum BeachTiles {
  static let crab = [
    ".nnn...........nnn.",
    "nrwrn.nn...nn.nrwrn",
    "nrrrn.nw...wn.nrrrn",
    ".nrn.nnnnnnnnn.nrn.",
    "..nnnrrrrrrrrrnnn..",
    "...nrrnrrrrrnrrn...",
    ".nnnrrnrrrrrnrrnnn.",
    "nrnnrrrrnnnrrrrnnrn",
    "nn.nnooooooooonn.nn",
    "..nronnnnnnnnnorn..",
    ".nnn...........nnn.",
  ]
  static let star = [
    "......nnn......",
    ".....ngggn.....",
    ".....ngwyn.....",
    "....ngwwyyn....",
    "nnnngwggyyynnnn",
    "ngwwggggyyyyyon",
    ".ngggngggnyyon.",
    "..nggngggnyon..",
    "...ngggggyon...",
    "..ngggyyyyyon..",
    "..ngyyonnyyon..",
    ".ngyonn.nnyoon.",
    ".nonn.....nnon.",
    "..n.........n..",
  ]
  static let spiky = [
    ".......n.......",
    "..nn..nln..nn..",
    "..nlnnlllnnln..",
    "...nllllllln...",
    "..nlwllllllln..",
    ".nnllllllllann.",
    "nlllnwlllwnaaln",
    ".nllnnlllnnaaa.",
    "..nlllaaalaaa..",
    "..nlaaaaaaaan..",
    ".nlanannnanlan.",
    ".nn..nlan..nn..",
    "......nn.......",
  ]
  static let shell = [
    ".......nnnnn.......",
    "....nnnwwswwnnn....",
    "..nnwsswssswsswnn..",
    ".nwssrswssswssrswn.",
    ".nwswsrswswssrswwn.",
    "nwsswssrsssrswswswn",
    "nsrsswssrsrsswssrsn",
    "nssrsswssrsswssrssn",
    ".nssrsswsrswssrssn.",
    "..nssrsssrsrssssn..",
    "...nnrsssrsrsrnn...",
    ".....nnrrrrrnn.....",
    ".....nsnnnnnsn.....",
    "......nnnnnnn......",
  ]
}
extension ArcadeView {
  func crabScene() {
    for i in 0..<11 {
      let x = CGFloat(i * 80) + 30 - run.distance.truncatingRemainder(dividingBy: 80)
      ledge(x, 72)
      if i % 2 == 0 { spark(x + 8, 93, 4, 0xffc663) }
    }
    for crab in run.crabs {
      let bob: CGFloat = reduced ? 0 : 3 * abs(sin(run.distance / 20))
      sprite(BeachTiles.crab, crab.x - 28, 114 + bob, pixel: 3)
    }
    if run.flash > 0 { labelPanel("−1 ♥", 130, 202, 0xffa08a) }
  }
  func rainScene() {
    for drop in rain.drops {
      if !reduced {
        let tint = drop.bad ? 0xc2a2ff : 0xffdb68
        for i in 1...3 {
          let y = drop.y + 20 + CGFloat(i * 10)
          box(drop.x - 2, y, 4, 7, tint, 0.8 / CGFloat(i))
        }
      }
      sprite(drop.bad ? BeachTiles.spiky : BeachTiles.star, drop.x - 22, drop.y + 21, pixel: 3)
    }
    ledge(rain.x, 96)
    if rain.flash > 0 {
      labelPanel(rain.hurt ? "−1 ♥" : "+1 ★", rain.x, 170, rain.hurt ? 0xff9b8d : 0xffdc67)
    }
  }
  func labelPanel(_ text: String, _ x: CGFloat, _ y: CGFloat, _ tint: Int) {
    box(x - 52, y - 14, 104, 28, 0x142f49, 1, 12)
    label(text, x, y, 14, tint)
  }
  func shellScene() {
    let reveal = shells.phase == .reveal
    let show = shells.phase == .show || reveal
    for i in 0...2 {
      let p = shells.shell(i, reduced: reduced)
      if shells.phase != .swap {
        ledge(p.x, 88)
        if show && shells.pearl == i {
          pearl(CGPoint(x: p.x, y: 104))
          spark(p.x + 17, 115, 5, 0xffca52)
        }
      }
      let dy: CGFloat = show && (shells.pearl == i || shells.choice == i) ? 22 : 0
      sprite(BeachTiles.shell, p.x - 38, p.y + dy + 18, pixel: 4)
      if picking {
        spark(p.x, 205, 6, 0xffbd41)
      }
    }
    if shells.phase == .show { labelPanel("记住珍珠", 400, 260, 0xffdc67) }
    if shells.phase == .swap { labelPanel("看仔细啦", 400, 275, 0x76f1d5) }
    if picking { labelPanel("藏在哪儿？", 400, 260, 0xffdc67) }
    if reveal { labelPanel(shells.choice == shells.pearl ? "找到了！" : "在这里呀", 400, 366, 0xffdc67) }
  }
}
