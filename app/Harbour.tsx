import {useId} from "react"
// The cape sits at the right edge of the whale's profile in both themes.
export function Harbour(){
 const uid=useId()
 return <svg className="harbour" viewBox="0 0 160 64" aria-hidden="true" shapeRendering="crispEdges">
  <defs>
   <linearGradient id={uid+"-bay-sky"} x2="0" y2="1">
    <stop stopColor="var(--zenith)"/><stop offset="1" stopColor="var(--horizon)"/>
   </linearGradient>
   <path id={uid+"-bank"} d="M0 0v-2h4v-3h5v-4h4v-3h4v-2h8v3h3v5h3v-2h6v3h4v3h6V0Z"/>
   <path id={uid+"-gull"} d="M0 0h3v1h2v1h1V1h2V0h3v1H9v1H7v2H4V2H2V1H0Z"/>
   <path id={uid+"-glint"} d="M0-3h1v2h1v1h2v1H2v1H1v2H0V2h-1V1h-2V0h2v-1h1Z"/>
  </defs>
  <path fill={"url(#"+uid+"-bay-sky)"} d="M0 0h160v45H0z"/>
  <path fill="#ffefa7" d="M77 10h8v2h2v2h2v8h-2v2h-2v2h-8v-2h-2v-2h-2v-8h2v-2h2z"/>
  <path className="mooncut" fill="var(--zenith)" d="M81 7h9v2h3v10h-3v2h-9v-2h-3V9h3z"/>
  <g fill="var(--cloud)">
   <use href={"#"+uid+"-bank"} x="4" y="26"/><use href={"#"+uid+"-bank"} x="128" y="19"/>
   <use href={"#"+uid+"-bank"} transform="translate(65 29) scale(.62)"/>
   <path d="M18 28h25v1H18zM123 18h13v1h-13zM51 24h9v1h-9zM73 31h13v1H73z"/>
  </g>
  <g fill="var(--bird)"><use href={"#"+uid+"-gull"} x="44" y="10"/><use href={"#"+uid+"-gull"} transform="translate(55 15) scale(.7)"/><use href={"#"+uid+"-gull"} transform="translate(98 8) scale(.8)"/></g>
  <path fill="var(--far)" d="M0 39h9v-2h9v3h5v1h11v-2h9v-2h7v-2h8v3h4v2h10v2h16v-2h9v-3h8v-2h9v6h24v-4h9v-4h6v-2h7v15H0Z"/>
  <path fill="var(--surf)" d="M0 44h160v20H0z"/>
  <path fill="var(--deep)" d="M0 51h22v2h30v-2h26v2h47v-2h35v13H0Z"/>
  <path fill="var(--swell)" d="M13 60h38v-2h15v3h21v-2h26v-2h37v2h10v5H13Z"/>
  <path fill="#f6feff" d="M0 43h160v1H0zM26 47h13v1H26zM59 50h9v1h-9zM70 46h18v1H70zM81 49h10v1H81zM74 53h11v1H74zM68 57h12v1H68zM96 60h14v1H96zM122 55h22v1h-22zM150 58h8v1h-8zM24 56h11v1H24z"/>
  <path fill="#b4f3ff" opacity=".75" d="M8 50h23v1H8zM46 55h14v1H46zM51 61h14v1H51zM77 48h4v1h-4zM85 55h12v1H85zM92 51h11v1H92zM125 61h7v1h-7zM137 53h20v1h-20zM104 56h9v1h-9z"/>
  <g transform="translate(43 32)">
   <path fill="#345183" d="M0 14h22v2h-2v2H3v-2H0ZM11 0h1v15h-1Z"/>
   <path fill="white" d="M2 13v-2h2V9h2V7h2V5h2v8ZM13 13V6h2v2h2v2h2v3Z"/>
   <path fill="#ff765e" d="M12 0h5v2h-5zM4 15h11v1H4z"/>
  </g>
  <path fill="#375991" d="M101 49v-3h5v-3h5v-4h7v-2h17v4h8v3h4v3h5v3h-51Z"/>
  <path fill="#5d8acc" d="M105 48v-2h6v-4h6v2h4v4ZM132 48v-4h4v-2h4v3h4v3Z"/>
  <path fill="#66c398" d="M108 43v-3h4v-3h5v2h14v-3h5v3h4v2h-9v2Z"/>
  <g transform="translate(116 9)">
   <path fill="#233f77" d="M7 0h2v3h3v2h2v2h2v2h-2v5h2v2h-2v7h1v7h1v2H0v-2h1v-7h1v-7H0v-2h2V9H0V7h2V5h2V3h3Z"/>
   <path fill="#fffefa" d="M4 16h8v7h1v7H3v-7h1Z"/>
   <path fill="#b1d3fa" d="M10 16h2v7h1v7h-3Z"/>
   <path fill="#ff6359" d="M3 7V6h2V5h6v1h2v1ZM4 19h8v4H4zM3 26h10v3H3z"/>
   <path fill="#b73649" d="M10 19h2v4h-2zM10 26h3v3h-3z"/>
   <path fill="#ffeb76" d="M4 9h8v5H4z"/><path fill="#fff" d="M5 10h3v3H5z"/>
   <path fill="#243e76" d="M6 17h2v3H6zM6 24h2v2H6zM6 28h3v3H6z"/>
  </g>
  <g fill="#fff"><use href={"#"+uid+"-glint"} x="94" y="36"/><use href={"#"+uid+"-glint"} x="142" y="27"/><use href={"#"+uid+"-glint"} x="115" y="58"/><use href={"#"+uid+"-glint"} x="38" y="53"/><use href={"#"+uid+"-glint"} x="66" y="7"/></g>
 </svg>
}
