import SwiftUI

extension Illustration {
  static func whale(_ look: Look) -> Illustration {
    let gradients = #"""
      <linearGradient id="sea" x1=".24" y1="0" x2=".55" y2="1">
        <stop stop-color="#e5ffff"/><stop offset=".26" stop-color="\#(look.coat)"/>
        <stop offset=".67" stop-color="\#(look.coat)"/><stop offset="1" stop-color="#3871bd"/>
      </linearGradient>
      <linearGradient id="fluke" x2=".3" y2="1">
        <stop stop-color="#c4fff7"/><stop offset=".35" stop-color="\#(look.coat)"/>
        <stop offset="1" stop-color="#4570b9"/>
      </linearGradient>
      """#
    let tail = ##"""
      <path d="M148 111C176 116 202 132 211 89C185 90 175 70 171 46C189 43 210 50 219 69C223 47 241 37 258 35C256 67 244 79 231 85C230 135 209 157 160 166Z" fill="url(#fluke)"/>
      <path fill="#174b99" opacity=".24" stroke="none" d="M176 52Q190 79 216 83Q208 94 185 78ZM164 148Q219 143 228 87Q230 147 168 162Z"/>
      <path stroke="white" stroke-width="4" fill="none" d="M182 52Q192 51 202 60M230 63Q235 52 247 46"/>
      <path d="M232 74L240 68" stroke="#dafff8" stroke-width="3"/>
      """##
    let body = #"""
      <path d="M65 149Q52 181 33 184Q20 182 38 155Z" fill="url(#fluke)"/>
      <path d="M183 117C167 68 137 39 87 42C36 44 10 82 10 123C10 167 53 193 111 189C154 186 184 166 197 142Q202 125 183 117Z" fill="url(#sea)" stroke="none"/>
      <path d="M187 122C168 70 139 39 87 42C36 44 10 82 10 123C10 167 53 193 111 189Q164 186 195 151" fill="none" stroke-width="5"/>
      <path d="M152 72Q161 128 106 148L65 168L122 179Q177 166 194 136Q186 124 181 117Q169 86 152 72Z" fill="#14509b" opacity=".18" stroke="none"/>
      <path d="M13 132C31 133 42 124 61 126C102 128 110 171 184 158Q153 189 97 187C46 187 17 161 13 132" fill="url(#milk)" stroke="none"/>
      <path d="M28 139Q44 134 56 135M29 148Q45 142 56 143" fill="none" stroke="#b1d6ec" stroke-width="2.5"/>
      <path d="M18 97Q46 44 112 51Q39 38 18 97Z" fill="#e4ffff" stroke="none"/>
      <g fill="white" stroke="none">
        <ellipse cx="51" cy="66" rx="14" ry="5.5" transform="rotate(-29 51 66)" />
        <circle cx="70" cy="58" r="3.3"/>
        <path d="M141 76Q144 88 153 89Q144 90 141 101Q139 91 130 89Q139 86 141 76"/>
        <circle cx="158" cy="100" r="4"/><circle cx="131" cy="74" r="2.5"/>
      </g>
      <path d="M112 135Q134 121 144 143Q155 153 163 156Q142 165 117 152Z" fill="#3177ab" opacity=".28" stroke="none"/>
      \#(cheek(30,130))\#(cheek(111,131))
      <path d="M51 130Q62 136 73 129Q68 145 60 143Q54 142 51 130Z" stroke="#462e50" fill="#c84a73" stroke-width="3.5"/>
      <path d="M56 138Q61 134 67 138Q61 145 56 138" fill="#ffadb0" stroke="none"/>
      <path d="M32 87Q37 82 42 84M92 82Q98 79 105 83" fill="none" stroke-width="2.6" stroke-opacity=".63"/>
      \#(ornament(look.top))
      """#
    let fin = ##"""
      <path d="M121 130C141 118 151 134 162 141C173 150 168 159 158 158C142 157 130 151 123 142" fill="url(#fluke)" stroke-width="4.3"/>
      <path d="M129 131Q137 127 146 135" fill="none" stroke="white" stroke-width="3"/>
      """##
    return Illustration(
      [
        ("tail", tail), ("body", body), ("eyes", eyes(38, 109, spacing: 57, scale: 0.8)),
        ("blink", eyes(38, 109, spacing: 57, scale: 0.8, closed: true)), ("fin", fin),
      ], definitions: gradients)
  }
}
