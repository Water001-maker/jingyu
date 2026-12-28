// All landmarks share a 48 x 36 grid with a waterline at y=28.
function Shore({sand="#ffdb87",land="#6bcf68"}:{sand?:string,land?:string}){
 return <>
  <path fill="#055389" opacity=".65" d="M7 24h33v2h5v5h-5v2h-9v2H16v-1H8v-2H3v-5h4z"/>
  <path fill="#52e0e8" d="M7 21h31v1h4v2h4v5h-5v2h-8v2H16v-1H8v-2H2v-5h5z"/>
  <path fill="#c4ffff" d="M2 26h6v1H4v2H2zm6 3h9v2H8zm18 2h7v1h-7zm13-5h7v2h-7z"/>
  <path fill="#a07659" d="M8 23h32v1h3v3h-5v2H25v1H12v-2H6v-3h2z"/>
  <path fill={sand} d="M11 21h5v-2h17v2h5v2h4v3h-5v1h-9v2H15v-2H9v-1H6v-2h5z"/>
  <path fill={land} d="M12 20h5v-3h14v2h4v2h3v2h-5v2H14v-2H9v-2h3z"/>
  <path fill="#fff" opacity=".72" d="M1 31h5v1H1zm35 1h7v1h-7zM12 27h7v1h-7z"/>
 </>
}
function Palm({x,y,flip=false}:{x:number,y:number,flip?:boolean}){
 return <g transform={`translate(${x} ${y}) scale(${flip?-1:1} 1)`}>
  <path fill="#693f42" d="M0 0h4v-7H3v-5H1v-3h-4v4h2v5h1z"/>
  <path fill="#f2984b" d="M0 -1h2v-5H1v-5h-2v4h1z"/>
  <path fill="#056256" d="M-2-15h2v-3h4v-1h5v2h3v3H8v-1H4v1h2v2h2v5H6v-2H3v-2H0v-2h-3v2h-2v4h-3v-6h2v-2h-4v2h-3v-4h3v-2h5v-2h-3v-3h5v2h2v3h1z"/>
  <path fill="#69dc54" d="M-12-17h3v-1h5v2h-6v1h-2zm6-6h3v2h2v4h-2v-3h-3zM0-16v-2h3v-2h6v2H5v2zm1 2h4v2h2v2H5v-1H2z"/>
  <path fill="#dbff73" d="M-10-18h5v1h-5zm14-2h4v1H4z"/>
 </g>
}
function Bubble({x,y,n=1}:{x:number,y:number,n?:number}){
 return <g transform={`translate(${x} ${y}) scale(${n})`}>
  <path fill="#caffff" d="M2 0h6v1h1v1h1v6H9v1H8v1H2V9H1V8H0V2h1V1h1z"/>
  <path fill="#28c5ee" d="M2 1h6v1h1v6H8v1H2V8H1V2h1z"/>
  <path fill="#fff" d="M3 1h3v1H4v1H3v2H2V2h1zM6 7h2v1H6z"/>
 </g>
}
const islands=[
 <>
  <Shore land="#29cbb3"/>
  <path fill="#0e779c" d="M9 23h30v2h-6v2H18v-1H9z"/>
  <path fill="#ad3865" d="M14 26V15h3v6h2v-5h3v7h-5v3zM9 22v-6h3v4h4v3z"/>
  <path fill="#ff8181" d="M13 24V12h3v7h3v-4h2v6h-5v3zm-5-4v-5h2v3h4v3h-4z"/>
  <path fill="#ffc2a5" d="M13 12h3v2h-3zm-5 3h2v2H8z"/>
  <path fill="#09916f" d="M30 26v-5h-3v-4h2v2h2v-5h3v8h2v-5h2v6h-4v3z"/>
  <path fill="#98ff80" d="M31 13h2v8h-2zm5 3h2v4h-2zM25 20h2v4h-2z"/>
  <Bubble x={17} y={3} n={1.25}/><Bubble x={32} y={3} n={.65}/><Bubble x={8} y={6} n={.45}/>
 </>,
 <>
  <Shore sand="#e9b484" land="#529965"/>
  <path fill="#fff08a" opacity=".5" d="M20 8L0 5v8l20-3zm8 0 19-3v8l-19-3z"/>
  <path fill="#393964" d="M23 1h2v2h2v2h2v2h-1v4h2v2h-2v5h1v5h2v3H17v-3h2v-6h1v-4h-2v-2h2V7h-1V5h2V3h2z"/>
  <path fill="#ff5552" d="M21 5h2V3h2v2h2v1h-6zm0 9h6v3h-6zm-1 6h8v3h-8z"/>
  <path fill="#fff5da" d="M21 12h6v2h-6zm-1 5h8v3h-8zm0 6h8v2h-8z"/>
  <path fill="#ffeb62" d="M21 7h6v4h-6z"/><path fill="white" d="M22 7h2v3h-2z"/>
  <path fill="#513943" d="M23 22h2v3h-2z"/>
  <path fill="#ff7246" d="M8 21h2v-2h2v-2h3v2h2v2h1v1H8z"/>
  <path fill="#fff4cf" d="M9 22h8v3H9z"/><path fill="#44516e" d="M12 22h2v3h-2zM33 22h2v-2h4v2h2v2h-8z"/>
 </>,
 <>
  <Shore sand="#8e7794" land="#705d78"/>
  <path fill="#303d65" d="M6 22h35v4H6zm3-9h8v9H9zm7-8h21v4H23v14h-7zm3-4h4v4h-4zm14 8h1v4h3v5h-7v-5h3z"/>
  <path fill="#ffb53c" d="M17 6h20v2H17zm1 2h3v13h-3zm13 6h5v3h-5z"/>
  <path fill="#fff093" d="M18 6h17v1H18zm1 3h1v10h-1zm0-7h3v3h-3z"/>
  <path fill="#f16958" d="M6 17h10v5H6zm3-4h6v3H9zm14 6h8v4h-8z"/>
  <path fill="#ffce74" d="M7 18h1v4H7zm3 0h1v4h-1zm14 2h5v1h-5z"/>
  <path fill="#24385b" d="M25 25h20v2h-2v2H28v-2h-3z"/><path fill="#fff" d="M32 22h8v3h-8zm-4 4h15v1H28z"/>
  <path fill="#508cce" d="M34 23h3v1h-3z"/>
 </>,
 <>
  <path fill="#03a0bc" d="M3 20h6v-3h30v2h5v3h3v6h-6v3h-6v2H13v-2H6v-3H2z"/>
  <path fill="#423984" d="M4 21h8v-3h24v3h6v2h3v4h-6v3H12v-2H6z"/>
  <path fill="#15275d" d="M10 23h6v-3h18v2h6v5h-7v2H16v-2h-6z"/>
  <path fill="#9e83f9" d="M4 20h6v2H4zm4 8h6v2H8zm25 1h5v2h-5zm7-8h5v2h-5z"/>
  <path fill="#be8cff" d="M14 16v-5h2V8h3V6h10v2h3v3h2v6h-2v2h-3v4h2v3h-2v-2h-2v-6h-2v5h-2v4h-2v-5h2v-4h-4v3h-2v4h-2v-5h2v-3h-3z"/>
  <path fill="#ffa6ff" d="M16 14v-3h2V8h3V6h7v2h3v3h1v3z"/><path fill="#fff" d="M19 9h3V8h4v2h-4v2h-3z"/>
  <path fill="#5340a8" d="M18 13h2v3h-2zm10 0h2v3h-2z"/>
  <path fill="#86ffff" d="M14 16h5v2h-5zm7 0h6v2h-6zm8 0h5v2h-5zM9 11h2v2H9zm26-7h2v2h-2zm4 10h2v2h-2z"/>
 </>,
 <>
  <Shore sand="#d28461" land="#703b56"/>
  <path fill="#482c58" d="M7 26v-3h4v-3h3v-3h3v-4h2V9h10v3h2v4h2v3h3v3h3v2h3v3z"/>
  <path fill="#994064" d="M10 24h3v-4h3v-3h3v-4h3v4h-2v3h-2v3h-4v2h-4zm18-9h2v3h2v3h3v2h-5v-3h-2z"/>
  <path fill="#fc5141" d="M19 9h10v4h-2v5h-3v4h-3v4h-6v-2h3v-4h3v-4h2v-4h-4zm10 4h2v4h2v2h-3v-2h-1zM15 4h2v3h-2zm15-1h2v4h-2zm-7-3h2v5h-2z"/>
  <path fill="#ffca38" d="M19 9h10v2H19zm4 2h2v4h-2zm-2 6h2v3h-2zm-3 5h2v2h-2zm-5-13h2v2h-2zm10-6h2v4h-2zm10 4h2v2h-2z"/>
  <path fill="#fff4a9" d="M21 9h5v1h-5zM9 13h2v2H9zm27 0h2v2h-2z"/>
 </>,
 <>
  <Shore land="#8bdd5a"/>
  <Palm x={20} y={25}/>
  <g transform="translate(29 23) scale(.66)"><Palm x={0} y={0} flip/></g>
  <path fill="#a76247" d="M29 23h12v2H29zm3 3h12v2H32zm4 2h2v3h-2zm5 0h2v3h-2z"/>
  <path fill="#ffed93" d="M29 23h11v1H29zm3 3h11v1H32z"/>
  <path fill="#f25a64" d="M10 21h3v2h-3zM24 23h2v2h-2z"/>
 </>
]
export function Island({id}:{id:number}){
 return <svg viewBox="0 0 48 36" aria-hidden="true" shapeRendering="crispEdges">{islands[id-1]}</svg>
}
