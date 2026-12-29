import { whaleSrc } from "./whale-sprite"
import { useId } from "react"
import { BayIcon } from "./BayIcon"

// The same souvenir sprites appear on the doorstep, the shelf and in the album.
export function BayCabin({
  face,
  picture,
  sky,
  rain,
  shelf,
  packed,
}: {
  face: number
  picture?: string
  sky: string
  rain: boolean
  shelf: number[]
  packed: number
}) {
  const key = useId().replace(/[^a-zA-Z0-9]/g, "")
  const night = sky === "night",
    dusk = sky === "dusk"
  const ink = "#462e48",
    wood = night ? "#875048" : "#b56441",
    honey = night ? "#b66f53" : "#f7ad66"
  const light = night ? "#40538a" : rain ? "#7db1c5" : dusk ? "#f99783" : "#68cdff"
  return (
    <svg className="bay-room" viewBox="0 0 224 124" shapeRendering="crispEdges" aria-hidden="true">
      <defs>
        <pattern id={key + "wall"} width="15" height="90" patternUnits="userSpaceOnUse">
          <rect width="15" height="90" fill={night ? "#995855" : "#ffc685"} />
          <path fill={honey} d="M0 0h2v90H0zm7 14h1v24H7zm4 46h1v17h-1z" />
          <path fill={wood} d="M14 0h1v90h-1z" />
        </pattern>
        <pattern id={key + "floor"} width="48" height="16" patternUnits="userSpaceOnUse">
          <rect width="48" height="16" fill={wood} />
          <path fill={honey} d="M0 1h48v1H0zm0 8h48v1H0zM4 5h21v1H4zm14 8h23v1H18z" />
          <path fill={ink} d="M0 0h48v1H0zm0 8h48v1H0zM30 0h1v8h-1zM6 8h1v8H6z" />
        </pattern>
        <radialGradient id={key + "glow"}>
          <stop stopColor="#fff489" stopOpacity=".75" />
          <stop offset="1" stopColor="#ffe676" stopOpacity="0" />
        </radialGradient>
        <clipPath id={key + "window"}>
          <circle cx="50" cy="44" r="23" />
        </clipPath>
      </defs>
      <path fill={"url(#" + key + "wall)"} d="M0 0h224v90H0z" />
      <path fill={"url(#" + key + "floor)"} d="M0 90h224v34H0z" />
      <path fill={ink} d="M0 0h224v9H0zm0 81h224v11H0zM0 0h8v90H0zM216 0h8v90h-8z" />
      <path fill={wood} d="M0 1h224v6H0zm0 82h224v7H0zM0 8h6v74H0zM218 8h6v74h-6z" />
      <path fill={honey} d="M0 1h224v1H0zm0 82h224v2H0zM4 8h1v74H4zM218 8h1v74h-1z" />
      {/* A brass porthole looking out onto the bay. */}
      <circle cx="50" cy="45" r="31" fill={ink} />
      <circle cx="50" cy="44" r="29" fill={wood} />
      <circle cx="50" cy="44" r="28" fill="#ffc65b" />
      <circle cx="50" cy="44" r="25" fill={ink} />
      <g clipPath={"url(#" + key + "window)"}>
        <rect x="24" width="52" height="72" fill={light} />
        <circle cx="59" cy="33" r="6" fill="#fff5bc" />
        {night && <circle cx="61" cy="31" r="5" fill={light} />}
        <path fill={night ? "#9a9dd2" : "#fff9de"} d="M24 38h8v-3h4v-3h7v2h4v3h4v3H24zm25 5h20v1H49z" />
        <path fill={night ? "#1f457a" : "#1c97cb"} d="M24 46h52v24H24z" />
        <path fill="#a8f4f9" d="M24 46h52v1H24zm4 5h8v1h-8zm26 3h18v1H54zM40 59h12v1H40z" />
        <image href={whaleSrc(face, picture)} x="34" y="32" width="32" height="26" />
        <path fill="#fff8df" d="M34 55h11v1H34zm10 2h13v1H44z" />
      </g>
      <path fill="#9b563b" d="M49 16h2v2h-2zM22 43h2v2h-2zm54 0h2v2h-2zM49 70h2v2h-2z" />
      {/* Bunk, striped throw and reading pillow. */}
      <path fill={ink} d="M13 70h6v12h66v-9h6v31h-7v-7H20v7h-7z" />
      <path fill={wood} d="M15 72h2v30h-2zm72 3h2v27h-2zM18 90h69v5H18z" />
      <path fill="#fff0ca" d="M19 83h66v6H19zm1-6h3v-2h17v2h4v6H20z" />
      <path fill="#308ca6" d="M41 80h43v11H41zM46 91h20v7H46z" />
      <path fill="#6ddbc5" d="M42 80h41v3H42zm5 4h4v13h-4zm9 0h4v13h-4zm10 0h4v6h-4zm10 0h4v6h-4z" />
      <path fill={ink} d="M113 44h87v6h-6v5h-5v-5h-65v5h-5v-5h-6z" />
      <path fill={honey} d="M114 45h85v3h-85z" />
      <path fill={wood} d="M120 48h3v5h-3zm70 0h3v5h-3z" />
      {/* The shelf fills up naturally. */}
      {[0, 1, 2].map((i) => (
        <g key={i} transform={"translate(" + (119 + i * 27) + " 21)"}>
          {shelf[i] === undefined ? (
            <path fill={wood} d="M3 20h16v2H3z" />
          ) : (
            <BayIcon i={shelf[i] + 6} size={23} />
          )}
        </g>
      ))}
      {/* Writing desk, drawers, ink and letters. */}
      <path fill={ink} d="M107 78h90v6h-4v21h-6V84h-26v15h-43v6h-6V84h-5z" />
      <path fill={wood} d="M114 84h2v19h-2zm75 0h2v19h-2zM118 84h41v6h-41zm0 8h41v5h-41z" />
      <path fill={honey} d="M108 79h88v3h-88zM135 86h6v2h-6zm0 7h6v2h-6z" />
      <path fill="#fff2c9" d="M113 75h33v3h-33zm39-3h17v4h-17z" />
      <path fill="#bc413c" d="M151 70h19v2h-19zm0 6h19v2h-19z" />
      <g transform="translate(118 58)">
        <BayIcon i={0} size={20} />
      </g>
      <path fill={ink} d="M175 72h9v6h-9zm4-3h2v4h-2zm2-3h2v4h-2zm2-3h2v3h-2z" />
      <path fill="#fff5c6" d="M183 61h2v-3h3v-2h4v6h-3v2h-3v2h-3z" />
      {/* Cabin lamp, hanging plant and woven rug. */}
      <circle cx="97" cy="42" r="40" fill={"url(#" + key + "glow)"} />
      <path fill={ink} d="M96 0h2v25h-2zM92 24h10v4h3v4h2v12h-3v4H90v-4h-3V32h2v-4h3z" />
      <path fill="#28808a" d="M93 26h8v3h3v3H90v-3h3zM92 44h10v2H92z" />
      <path fill="#ffc044" d="M89 34h16v8H89z" />
      <path fill="#fff7b2" d="M93 34h8v8h-8z" />
      <path
        fill="#28685b"
        d="M205 83V68h3v15zm-7-13h4v3h4v6h-5v-3h-3zm8-3h-3v-6h4v2h3v6h-4zm2 3h4v-3h5v6h-3v3h-6z"
      />
      <path fill="#74b856" d="M199 71h3v3h-3zm5-9h2v3h-2zm8 7h4v3h-4z" />
      <path fill={ink} d="M197 80h19v6h-2v9h-14v-9h-3z" />
      <path fill="#f48c57" d="M199 81h15v3h-15zm3 5h10v7h-10z" />
      <path fill="#cf5149" d="M73 107h81v3h5v6h-5v3H73v-3h-5v-6h5z" />
      <path fill="#ffe198" d="M75 109h76v1H75zm0 7h76v1H75zm3-5h3v4h-3zm68 0h3v4h-3z" />
      <g transform="translate(96 95)">
        <BayIcon i={packed} gear size={19} />
      </g>
    </svg>
  )
}
