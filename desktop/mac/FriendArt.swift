import AppKit

extension Illustration {
  static let kitten = animal(cat: true)
  static let puppy = animal(cat: false)
  static let sailor = navigator()

  private static func animal(cat: Bool) -> Illustration {
    let defs = #"""
      <linearGradient id="fur" x2=".3" y2="1">
        <stop stop-color="#fff1af"/><stop offset=".48" stop-color="\#(cat ? "#ffb654" : "#d99359")"/>
        <stop offset="1" stop-color="#ce603c"/>
      </linearGradient>
      """#
    let tail =
      cat
      ? ##"""
      <path fill="url(#fur)" d="M160 157C225 160 205 114 222 99C240 83 258 111 242 144C229 173 199 187 162 177Z"/>
      <path fill="url(#milk)" stroke="none" d="M216 123Q222 88 238 101Q248 108 242 131Q232 121 216 123"/>
      <path d="M214 135L233 145M203 149L219 161" stroke="#bf693a" stroke-width="6"/>
      """##
      : ##"""
      <path fill="url(#fur)" d="M165 169C180 132 212 152 226 124Q215 130 206 121Q221 119 226 98C268 115 246 183 176 177Z"/>
      <path fill="url(#milk)" stroke="none" d="M226 102Q225 116 215 121Q223 124 230 119Q228 133 209 139L232 151Q260 125 226 102Z"/>
      """##
    let body = ##"""
      <path fill="url(#fur)" d="M71 145Q85 111 140 121C180 121 208 145 195 177Q190 192 159 190L99 190Q59 191 71 145Z"/>
      <path fill="url(#milk)" stroke="none" d="M86 136Q161 137 147 177Q137 187 102 188Q56 190 86 136"/>
      <path fill="#28c0bf" d="M73 126Q128 141 171 120L163 144Q113 162 74 145Z"/>
      <path d="M155 141L183 151L178 166L149 149" fill="#22a7ba"/>
      <circle cx="107" cy="154" r="12" fill="#ffc448" stroke-width="3.5"/>
      <circle cx="104" cy="150" r="4" fill="#fff9bf" stroke="none"/>
      <path d="M106 161L113 158" stroke-width="3"/>
      """##
    let ears =
      cat
      ? ##"""
      <path fill="url(#fur)" d="M38 83C28 52 35 12 46 10Q56 6 88 43L135 43Q170 5 181 10Q195 18 184 83Z"/>
      <path fill="#ffa0a3" stroke="#b85755" stroke-width="3" d="M46 66Q41 45 48 26Q61 30 75 49M151 47Q162 33 178 25Q184 45 176 65"/>
      """## : ""
    let snout =
      cat
      ? ##"""
      <path d="M96 111Q105 119 112 109Q119 119 127 110" fill="none" stroke-width="3.8"/>
      <path fill="#ff8fa3" stroke="#804348" stroke-width="2.5" d="M106 103Q111 99 118 103L112 110Z"/>
      <path d="M45 103L19 96M46 111L18 116M175 103L201 96M175 111L203 116" fill="none" stroke-width="3"/>
      <path d="M92 36L97 49M112 34L111 52M130 35L125 48" stroke="#c86236" stroke-width="7"/>
      """##
      : ##"""
      <path d="M92 110Q109 100 115 64Q126 104 141 110" fill="#fffaf0" stroke="none"/>
      <path d="M102 114Q102 139 114 138Q125 138 124 113" fill="#ff8191" stroke-width="3"/>
      <path d="M94 111Q104 122 113 108Q122 121 132 111" fill="none" stroke-width="4"/>
      <ellipse cx="113" cy="104" rx="10" ry="7" fill="#382c46" stroke-width="2"/>
      <circle cx="110" cy="102" r="2.6" fill="white" stroke="none"/>
      <path fill="#9c563f" d="M55 42C27 37 6 78 23 103Q28 112 41 105L64 64M170 42C205 40 220 81 205 103Q197 116 182 105L159 62"/>
      <path stroke="#eba774" d="M26 78Q30 60 44 55M197 79Q195 67 184 59" fill="none"/>
      """##
    let head =
      ears + ##"""
        <path fill="url(#fur)" d="M37 72C50 12 161 11 184 67L194 95Q201 96 205 91Q206 104 197 109L203 113C178 151 54 154 24 115L30 110Q19 106 21 95L31 98Z"/>
        <path fill="url(#milk)" stroke="none" d="M32 113Q57 108 64 89Q106 63 123 68Q166 68 182 106L197 114C176 146 60 151 32 113"/>
        <path d="M63 49Q71 42 79 42M147 45L151 47" fill="none" stroke="white" stroke-width="5"/>
        """## + cheek(60, 108) + cheek(165, 108) + snout
    return Illustration(
      [
        ("tail", tail), ("body", body),
        ("left", paw(89)), ("right", paw(171)),
        ("head", head), ("eyes", eyes(78, 87, spacing: 68)),
        ("blink", eyes(78, 87, spacing: 68, closed: true)),
      ], definitions: defs)
  }

  private static func paw(_ x: Int) -> String {
    #"""
    <path transform="translate(\#(x) 175)" fill="url(#milk)" d="M-13 0C-13 11 -25 20 -13 25Q17 31 16 18L16 -2"/>
    """#
  }

  private static func navigator() -> Illustration {
    let defs = ##"""
      <linearGradient id="hair" x2=".17" y2="1"><stop stop-color="#6177a5"/>
      <stop offset=".53" stop-color="#364468"/><stop offset=".8" stop-color="#287790"/><stop offset="1" stop-color="#50c8c8"/></linearGradient>
      """##
    let body = ##"""
      <path d="M89 127Q65 130 52 149L62 164L89 156L83 178Q134 193 176 178L164 151L192 160L197 140L154 122Z" fill="url(#milk)"/>
      <path d="M54 149Q34 160 45 169Q56 177 64 160ZM192 140Q218 137 213 150Q211 162 192 160Z" fill="#ffe3c9"/>
      <path d="M96 140L130 160L159 136M87 173Q125 181 173 171L176 181Q132 194 83 180Z" fill="#2c5a96" stroke-width="3"/>
      <path d="M105 148Q132 159 152 146L148 166L134 161L126 176L115 168L119 161L104 165Z" fill="#fd697d" stroke-width="3"/>
      <circle cx="127" cy="156" r="6" fill="#ffdd72" stroke-width="2.5"/>
      """##
    let head = ##"""
      <path fill="url(#hair)" d="M56 83Q51 38 118 32Q189 23 202 79Q219 124 234 119Q226 142 201 139L217 148Q187 158 151 132L86 137Q68 157 39 143L49 136Q29 132 32 119Q51 131 56 83Z"/>
      <path fill="#ffdfc8" d="M63 94Q54 48 128 55Q195 54 187 106Q206 97 198 115Q193 122 181 122C162 151 83 151 68 119Q54 119 54 108Q54 98 63 101Z"/>
      <path fill="#fff0da" stroke="none" d="M71 107Q95 65 168 82L182 114Q172 143 124 140Q73 137 71 107"/>
      <path d="M113 121Q125 132 135 119Q125 142 113 121" fill="#ef727d" stroke-width="3"/>
      <path fill="url(#hair)" d="M61 118C32 91 60 35 130 36C215 26 219 125 175 131L182 95Q158 87 150 65Q148 77 158 84Q116 76 114 62Q114 78 94 82L97 68L76 85L70 127Z"/>
      <path fill="#899ed2" stroke="none" d="M60 85Q82 54 109 55L104 61L88 65L85 72L79 71ZM166 65L191 73L194 84L181 76L176 78Z"/>
      <path fill="url(#milk)" d="M57 60C23 55 33 15 91 16C145 -6 203 12 208 38Q211 53 190 64Q124 46 57 60Z"/>
      <path d="M60 52Q118 30 196 49L193 63Q109 52 59 66Z" fill="#3265a7"/>
      <path d="M158 60C128 67 45 86 43 70Q41 56 100 52Q142 51 158 60Z" fill="#27466b"/>
      <path d="M63 73Q128 72 156 58" stroke="#5ed3d1" stroke-width="3" fill="none"/>
      <path d="M147 28L154 39L166 40L158 50L161 62L148 56L137 62L138 49L129 41L141 39Z" fill="#ffcd55" stroke-width="3"/>
      <path d="M181 79L191 88M176 85L186 94" stroke="#ffb87d" stroke-width="4"/>
      """## + cheek(81, 118) + cheek(170, 118)
    return Illustration(
      [
        ("left", boot(109)), ("right", boot(150)), ("body", body), ("head", head),
        ("eyes", eyes(94, 100, spacing: 61)), ("blink", eyes(94, 100, spacing: 61, closed: true)),
      ], definitions: defs)
  }

  private static func boot(_ x: Int) -> String {
    #"""
    <g transform="translate(\#(x) 177)"><path fill="white" d="M-9 0H10V22H-9Z"/>
    <path d="M-9 15H11V25H-17Q-22 18-9 15" fill="#436396"/></g>
    """#
  }
}
