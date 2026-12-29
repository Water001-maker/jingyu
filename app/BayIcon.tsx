// Hand-drawn inventory sprites. One grid, shared outline and lighting.
const shapes = [
  <>
    <path fill="#fff8dc" d="M1 5h18v12H1z" />
    <path fill="#eab980" d="M1 14h3v-2h2v-2h8v2h2v2h3v3H1z" />
    <path fill="#fff3d4" d="M2 15h3v-2h3v-2h4v2h3v2h3v1H2z" />
    <path fill="#a47056" d="M2 6h2v2h3v2h6V8h3V6h2v2h-2v2h-2v2H6v-2H4V8H2z" />
    <path fill="#ff625d" d="M7 9h2v1h2V9h2v3h-1v1h-1v1H9v-1H8v-1H7z" />
  </>,
  <>
    <path fill="#754635" d="M7 1h6v5H7z" />
    <path fill="#ffeca0" d="M8 2h4v3H8z" />
    <path fill="#b65c30" d="M4 5h12v5h3v7H1v-7h3z" />
    <path fill="#ffa342" d="M4 6h12v12H4z" />
    <path fill="#ffcf60" d="M5 4h10v1h2v4h-2v2H5V9H3V5h2z" />
    <path fill="#fff4a5" d="M6 5h7v1H6z" />
    <path fill="#b35631" d="M5 12h10v1H5zm1 2h8v3H6z" />
    <path fill="#4a7467" d="M8 9h4v4H8z" />
    <path fill="#fff9b1" d="M9 10h2v2H9z" />
  </>,
  <>
    <path fill="#ffe3a4" d="M1 4h3V3h3v1h3v1h3V4h3V3h3v13h-3v1h-3v1h-3v-1H7v-1H4v1H1z" />
    <path fill="#e7a76a" d="M7 4h2v12H7zm6 0h1v13h-1z" />
    <path fill="#5bb9e2" d="M1 12h4v2h2v2H3v1H1zm8-6h3v2h-2v2H9z" />
    <path fill="#42af70" d="M2 7h1V6h2v2h1v2H2zm13 5h3v3h-3z" />
    <path fill="#f35a44" d="M11 11h2v2h-2zm3-2h2v2h-2z" />
  </>,
  <>
    <path fill="#ed827b" d="M3 8V5h3V3h8v2h3v3h2v5h-2v2h-3v2H6v-2H3v-2H1V8z" />
    <path fill="#ffbac0" d="M4 7h2V5h3V4h4v2h3v2h1v5h-2v1H5v-2H3V8h1z" />
    <path fill="#fff1cc" d="M5 8h2v3H5zm4-3h2v7H9zm4 2h2v3h-2z" />
    <path fill="#b35a70" d="M7 12h1v2H7zm5-1h1v3h-1zM9 14h2v1H9z" />
  </>,
  <>
    <path fill="#47af9e" d="M4 2h12v1h2v14H5v-1H3V3h1z" />
    <path fill="#fff1ce" d="M4 14h12v3H4z" />
    <path fill="#83e3bd" d="M6 3h10v10H6z" />
    <path fill="#fff7d1" d="M8 5h6v5H8z" />
    <path fill="#3889a6" d="M9 7h4v1H9z" />
    <path fill="#eb694c" d="M11 15h3v4h-1v-1h-1v1h-1z" />
  </>,
  <>
    <path fill="#a488eb" d="M9 7h2V4h6v2h2v5h-2v2H9z" />
    <path fill="#ffe4df" d="M11 10h7v2h-7z" />
    <path fill="#32325c" d="M15 7h1v2h-1z" />
    <path fill="#49a2f6" d="M1 9h2V7h2V6h4v1h2v2h2v3h2v-2h2v4h-2v2h-3v1H4v-1H2v-2H1z" />
    <path fill="#e4faff" d="M2 13h5v1h3v2H4v-1H2zM4 8h3v1H4z" />
    <path fill="#193456" d="M4 10h1v2H4z" />
    <path fill="#ff8498" d="M5 12h2v1H5z" />
  </>,
]
// Each silhouette corresponds to the same entry in namesOfFinds.
const glint = <path fill="#fff9de" d="M6 6h2V5h3v2H8v2H6z" />
const scope = (
  <>
    <path fill="#b46739" d="M2 12h3v-2h3V8h3V6h3V4h3v8h-3v1h-3v2H8v1H5v1H2z" />
    <path fill="#ffd370" d="M2 12h3v-2h3V8h3V6h3V4h3v5h-3v1h-3v2H8v1H5v1H2z" />
    <path fill="#715468" d="M1 12h2v5H1zm7-4h2v7H8zm5-5h4v1h2v8h-2v1h-3V9h-1z" />
    <path fill="#68daf6" d="M15 5h2v2h1v4h-2V9h-1z" />
    <path fill="#fffdd5" d="M15 5h2v2h-2z" />
  </>
)
const pearl = (
  <>
    <path fill="#a58bdb" d="M6 3h8v2h2v2h2v7h-2v2h-2v2H6v-2H4v-2H2V7h2V5h2z" />
    <path fill="#f3d9ff" d="M6 3h7v2h2v8h-2v2H6v-2H4V6h2z" />
    {glint}
    <path fill="#fff" d="M15 1h2v2h2v1h-2v2h-2V4h-2V3h2z" />
  </>
)
const treasures = [
  <>
    <path fill="#ff929e" d="M4 5h3V3h6v2h3v2h2v6h-3v2h-2v3H7v-3H5v-2H2V7h2z" />
    <path fill="#ffe298" d="M4 6h2v4h2v4H6v-2H4zm10 0h2v6h-2v2h-2v-4h2z" />
    <path fill="#8df2e2" d="M9 3h2v10H9zM7 15h6v2H7z" />
  </>,
  <>
    <path fill="#88e4df" d="M7 2h6v2h-1v4h2v2h2v7h-2v1H6v-1H4v-7h2V8h2V4H7z" />
    <path fill="#238fc3" d="M5 12h5v-1h5v5h-2v1H7v-1H5z" />
    <path fill="#fcb95e" d="M7 1h6v3H7z" />
    <path fill="#fff" d="M6 10h2v4H6zm5 3h2v2h-2z" />
  </>,
  pearl,
  scope,
  <>
    <path fill="#99523a" d="M2 11h3V9h4V5h2v2h3V5h3v7h-3v2h-4v2H6v1H2z" />
    <path fill="#dd9859" d="M2 11h3V9h4V5h2v2h3V5h2v4h-3v2h-3v2H6v2H2z" />
    <path fill="#ffdb9b" d="M2 12h3v4H2zm5-2h3v1H7zm6-2h2v1h-2z" />
  </>,
  <>
    <path fill="#d29451" d="M3 2h2v16H3z" />
    <path fill="#fb5456" d="M5 3h7v2h6v8h-6v-2H5z" />
    <path fill="#fff4ca" d="M5 5h3v2h3v2h3v2h4v2h-6v-2H9V9H6V7H5z" />
  </>,
  <>
    <path fill="#f9a13b" d="M8 1h4v3h2V3h3v3h-1v2h3v4h-3v2h1v3h-3v-1h-2v3H8v-3H6v1H3v-3h1v-2H1V8h3V6H3V3h3v1h2z" />
    <path fill="#ffdf67" d="M7 5h6v2h2v6h-2v2H7v-2H5V7h2z" />
    <path fill="#985436" d="M8 8h4v4H8z" />
  </>,
  <>
    <path fill="#a87951" d="M7 2h6v3h-2v3H9V5H7z" />
    <path fill="#fb9b43" d="M1 9h2V7h9v2h2v1h2V8h3v8h-3v-2h-3v2H4v-2H1z" />
    <path fill="#ffdb6d" d="M3 8h7v2H3zm2 5h6v2H5z" />
    <path fill="#42285f" d="M4 10h2v2H4zm5 0h1v3H9z" />
  </>,
  <>
    <path fill="#d99546" d="M8 1h4v3h3v2h2v2h1v6h-2v2h-2v2H6v-2H4v-2H2V8h1V6h2V4h3z" />
    <path fill="#fff5c4" d="M7 6h6v2h2v6h-2v2H7v-2H5V8h2z" />
    <path fill="#623951" d="M9 7h2v4h3v2H9z" />
  </>,
  <>
    <path fill="#4994df" d="M9 1h3v2h2v2h2v7h-2v2h-2v3H9v2H7v-3H5v-3H3V7h2V5h2V3h2z" />
    <path fill="#77f5fa" d="M9 1h3v3h-2v4H8v8H6V8H5V5h2V3h2z" />
    <path fill="#4658c6" d="M9 9h5V7h2v5h-2v2h-2v3H9z" />
  </>,
  <>
    <path fill="#916be0" d="M7 3h6v2h3v2h2v5H2V7h2V5h3zm-3 9h2v5H3v-2h1zm5 0h2v6H9zm5 0h2v3h1v2h-3z" />
    <path fill="#68edec" d="M7 3h6v2h2v2h1v2H4V7h1V5h2zM3 10h14v1H3z" />
    {glint}
  </>,
  <>
    <path fill="#8278d5" d="M6 3h8v2h2v2h2v7h-2v2h-2v2H6v-2H4v-2H2V7h2V5h2z" />
    <path fill="#b5cdff" d="M6 4h7v2h2v6h-2v2H6v-2H4V7h2z" />
    {glint}
    <path fill="#e0ffff" d="M12 12h2v2h-2z" />
  </>,
  <>
    <path fill="#453d69" d="M3 10h2V6h3V3h5v2h3v4h2v6h-3v2H4v-2H2z" />
    <path fill="#8275bd" d="M5 6h3V3h5v2h-2v3H8v4H4v-2h1zm8 2h2v3h-2z" />
    <path fill="#c7c6fc" d="M7 6h3v2H7z" />
  </>,
  <>
    <path fill="#784059" d="M2 9h2V5h3V3h6v2h3v3h2v7h-3v2H5v-2H2z" />
    <path fill="#fa6240" d="M7 3h3v4h3v3h5v3h-6v-2h-2v3H8v3H6v-4h2V9H4V6h3z" />
    <path fill="#ffe567" d="M8 5h2v3H8zm3 4h2v2h-2zM6 13h2v2H6z" />
  </>,
  <>
    <path fill="#794555" d="M7 7h6v3h2v3h2v2h2v2H1v-2h2v-2h2v-3h2z" />
    <path fill="#f95439" d="M7 7h6v3h2v3h-2v-2h-3v4H8v-4H5v-1h2zm1-6h2v4H8zm5 2h2v2h-2zM4 3h2v2H4z" />
    <path fill="#ffda55" d="M7 7h6v2H7z" />
  </>,
  <>
    <path fill="#ff9041" d="M9 1h2v3h2v3h6v2h-2v2h-2v4h1v3h-3v-2h-2v-1H9v1H7v2H4v-4h1v-3H3V9H1V7h6V5h2z" />
    <path fill="#ffed84" d="M9 5h2v4h4v1h-4v3H9v-3H5V9h4z" />
  </>,
  <>
    <path fill="#f56781" d="M2 6h3v5h3V3h3v5h2V5h2v6h-4v3h4v-2h3v4h-7v2H8v-4H4v-1H2z" />
    <path fill="#ffb7a9" d="M2 6h2v5H2zm6-3h2v9H8zm5 2h2v3h-2zm2 7h3v2h-3z" />
  </>,
  <>
    <path fill="#8dcff1" d="M3 9h2V6h3V4h6V2h3v8h-2v4h-3v3H4v-2H2V9z" />
    <path fill="#cbeaff" d="M5 8h3V6h5v2h-3v2h2v4h-2v2H5v-2H4v-4h1z" />
    <path fill="#5c75b6" d="M6 10h4v2H8v2H6z" />
    <path fill="#fff8b7" d="M13 4h3v4h-2V6h-1z" />
  </>,
]
const gearSprites = [
  shapes[1],
  <>
    <path fill="#527597" d="M2 6h4V4h6v2h6v11H2z" />
    <path fill="#b2d6ed" d="M2 6h16v3H2zM8 8h5v1h1v5h-1v1H8v-1H7V9h1z" />
    <path fill="#1a416d" d="M9 9h3v1h1v3h-1v1H9v-1H8v-3h1z" />
    <path fill="#95faff" d="M9 10h2v2H9z" />
    <path fill="#ff7961" d="M3 7h2v2H3z" />
  </>,
  scope,
  <>
    <path fill="#d79053" d="M6 3h8v2h2v2h2v7h-2v2h-2v2H6v-2H4v-2H2V7h2V5h2z" />
    <path fill="#ffd987" d="M6 3h7v2h2v2h1v6h-2v2H6v-2H4V6h2z" />
    <path fill="#965043" d="M6 6h3v2H6zm5 3h3v2h-3zm-4 3h2v2H7zm5-7h2v2h-2z" />
  </>,
  shapes[4],
  <>
    <path fill="#ef5a67" d="M3 7h14v11H3zM5 3h4v2h2V3h4v4H5z" />
    <path fill="#ff9394" d="M2 7h16v3H2z" />
    <path fill="#ffe67a" d="M9 6h3v12H9zM3 11h14v2H3zM6 4h2v2H6zm6 0h2v2h-2z" />
  </>,
]
export function BayIcon({ i, size = 36, gear = false }: { i: number; size?: number; gear?: boolean }) {
  const sprite = gear ? gearSprites[i] : i < 6 ? shapes[i] : treasures[i - 6]
  return (
    <svg
      width={size}
      height={size}
      aria-hidden="true"
      viewBox="-1 -1 22 22"
      shapeRendering="crispEdges"
      style={{ filter: "drop-shadow(0 2px 0 #23497915)" }}
    >
      <g
        style={{
          filter:
            "drop-shadow(1px 0 #343c58) drop-shadow(-1px 0 #343c58) drop-shadow(0 1px #343c58) drop-shadow(0 -1px #343c58)",
        }}
      >
        {sprite}
      </g>
    </svg>
  )
}
