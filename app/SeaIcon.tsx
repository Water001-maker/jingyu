// Tiny seascapes drawn on a shared 28 x 20 pixel grid.
function Waves({surface="#51c7ff",deep="#2885ea"}:{surface?:string,deep?:string}){
 return <>
  <path fill={surface} d="M0 13h28v7H0z"/>
  <path fill={deep} d="M0 16h5v1h5v-1h8v1h6v-1h4v4H0z"/>
  <path fill="#fff" opacity=".8" d="M1 14h4v1H1zM6 18h5v1H6zM22 15h5v1h-5zM18 17h4v1h-4z"/>
 </>
}

const scenes=[
 // A sail on the open sea.
 <>
  <path fill="#86caff" d="M0 0h28v14H0z"/>
  <path fill="#c8eeff" d="M0 8h28v6H0z"/>
  <path fill="#fff" d="M0 5h2V4h4v1h2v1H0zM22 9h2V8h4v2h-6z"/>
  <path fill="#fff196" d="M19 3h3v1h1v3h-1v1h-3V7h-1V4h1z"/>
  <Waves/>
  <path fill="#20579b" d="M13 2h1v11h8v1h-2v1h-1v1H9v-1H8v-1H7v-1h6z"/>
  <path fill="#fff" d="M12 4h1v8H5v-1h1v-1h1V9h1V8h1V7h1V6h1V5h1z"/>
  <path fill="#e3f5ff" d="M15 5h1v1h1v2h1v1h1v2h1v1h-5z"/>
  <path fill="#ff604c" d="M14 2h4v1h-2v1h-2z"/>
 </>,
 // Bubbles and coral.
 <>
  <path fill="#55dcdc" d="M0 0h28v20H0z"/>
  <path fill="#21aecb" d="M0 7h8v1h14V7h6v13H0z"/>
  <path fill="#187daa" d="M0 14h7v1h11v-1h10v6H0z"/>
  <path fill="#ff8096" d="M4 10h2v4h2v-2h2v3H9v1H6v3H4v-3H2v-1H1v-3h2v2h1z"/>
  <path fill="#17e5ba" d="M23 12h2v2h-1v4h-2v-2h-1v-2h1v1h1z"/>
  <path fill="#3d528c" d="M0 17h3v1h6v1h8v-1h4v-1h5v-2h2v5H0z"/>
  <path fill="#d1ffff" d="M12 6h5v1h1v1h1v5h-1v1h-1v1h-5v-1h-1v-1h-1V8h1V7h1zM20 2h3v1h1v3h-1v1h-3V6h-1V3h1zM5 2h2v1h1v2H7v1H5V5H4V3h1z"/>
  <path fill="#5ddcfa" d="M12 7h5v1h1v5h-1v1h-5v-1h-1V8h1zM21 3h2v3h-3V4h1zM5 3h2v2H5z"/>
  <path fill="#fff" d="M12 8h3v1h-2v2h-1zM7 2h1v1H7zM21 3h1v1h-1zM3 9h1v1H3zM21 10h1v1h-1z"/>
 </>,
 // Lighthouse at sunset.
 <>
  <path fill="#ffac87" d="M0 0h28v14H0z"/>
  <path fill="#ffe1a7" d="M0 8h28v6H0z"/>
  <path fill="#fffaba" d="M6 5h4v1h1v1h1v4h-1v1h-1v1H6v-1H5v-1H4V7h1V6h1z"/>
  <path fill="#fff" d="M0 9h9v1H0zM23 5h3V4h2v2h-5z"/>
  <Waves surface="#ffb685" deep="#c57392"/>
  <path fill="#384773" d="M19 1h1v1h1v1h1v1h-1v2h2v1h-2v4h1v3h3v1h3v5h-6v-2h-5v-1h-5v-1h2v-2h2v-3h1V7h-2V6h2V4h-1V3h2V2h1z"/>
  <path fill="#fff478" d="M18 4h2v2h-2z"/>
  <path fill="#fff" d="M17 7h4v7h-4z"/>
  <path fill="#f54850" d="M17 9h4v2h-4zM17 13h4v1h-4zM17 3h4v1h-4z"/>
  <path fill="#966075" d="M3 3h2v1h2V3h2v1H7v1H5V4H3z"/>
 </>,
 // Shipyard and gantry crane.
 <>
  <path fill="#a2afff" d="M0 0h28v14H0z"/>
  <path fill="#ddd9ff" d="M0 8h28v6H0z"/>
  <path fill="#717bc9" d="M0 11h4V8h2v3h3V9h3v4h11V9h2v2h3v3H0z"/>
  <Waves surface="#8f9cff" deep="#5e65bc"/>
  <path fill="#343b77" d="M7 2h4v2h11v2h-2v3h-1V6h-8v8H8V6H4V4h3zM0 13h15v2H5v2H3v-2H0zM16 13h11v2h-2v1h-8v-1h-1z"/>
  <path fill="#ffe075" d="M8 3h2v1H8zM5 4h16v1H5zM9 6h1v7H9zM18 9h4v3h-4z"/>
  <path fill="#fc796d" d="M1 11h5v2H1zM22 11h3v2h-3z"/>
  <path fill="#fff" d="M0 6h3v1H0zM22 2h3V1h3v2h-6zM23 10h2v1h-2zM14 7h1v1h-1z"/>
 </>,
 // A glowing jellyfish in the midnight trench.
 <>
  <path fill="#333978" d="M0 0h28v20H0z"/>
  <path fill="#6252ae" d="M0 0h28v2h-7v1H3V2H0zM8 4h5v1H8z"/>
  <path fill="#1c2454" d="M0 4h2v3h2v4h3v6h2v3H0zM28 5h-3v4h-2v4h-2v4h-3v3h10z"/>
  <path fill="#9965ed" d="M0 4h2v1H0zM4 10h3v1H4zM25 5h3v1h-3zM21 12h2v1h-2zM20 17h2v1h-2z"/>
  <path fill="#ce9cff" d="M12 5h5v1h2v2h1v3h-2v2h1v2h-1v-1h-1v-3h-2v3h-1v2h-1v-3h1v-2h-2v2h-1v2h-1v-3h1v-1H9V8h1V6h2z"/>
  <path fill="#fbb9ff" d="M12 5h5v1h1v2h1v1H10V8h1V6h1z"/>
  <path fill="#fff" d="M12 6h3v1h-2v1h-1zM8 3h1v1H8zM21 6h1v1h-1zM16 16h1v1h-1z"/>
  <path fill="#64efff" d="M11 10h2v1h-2zM14 10h2v1h-2zM17 10h2v1h-2zM6 7h1v1H6zM21 3h1v1h-1zM8 14h1v1H8z"/>
 </>,
 // Volcano island.
 <>
  <path fill="#b6599c" d="M0 0h28v14H0z"/>
  <path fill="#ff9676" d="M0 7h28v7H0z"/>
  <path fill="#ffd58c" d="M0 10h9v1h13v-1h6v4H0z"/>
  <Waves surface="#f6756e" deep="#b9517e"/>
  <path fill="#492c62" d="M11 7h6v2h1v2h2v2h2v1h3v2H3v-1h2v-1h2v-2h2v-2h1V9h1z"/>
  <path fill="#e2474c" d="M9 11h2V7h6v2h1v2h1v1h-2v-1h-2v-1h-1v2h-1v2h-2v1H8v-1h2v-2H9zM12 4h2v3h-1V6h-1zM16 3h1v2h-1z"/>
  <path fill="#ffce52" d="M11 7h6v1h-2v1h-2V8h-2zM12 9h1v2h-1zM14 1h1v3h-1zM9 3h1v2H9zM19 2h1v1h-1zM6 6h1v1H6zM21 5h2v1h-2z"/>
  <path fill="#fffac2" d="M13 7h3v1h-3zM13 5h1v1h-1zM8 2h1v1H8zM18 4h1v1h-1z"/>
 </>,
 // Shallow lagoon and palm.
 <>
  <path fill="#72deee" d="M0 0h28v13H0z"/>
  <path fill="#d3f9ee" d="M0 9h28v5H0z"/>
  <path fill="#fff787" d="M19 4h4v1h1v4h-1v1h-4V9h-1V5h1z"/>
  <path fill="#fff" d="M0 4h2V3h3v1h2v1H0zM21 8h4V7h3v2h-7z"/>
  <Waves surface="#26d2c5" deep="#0dafa7"/>
  <path fill="#fff2a8" d="M2 15h4v-1h2v-1h8v1h4v1h3v1H2z"/>
  <path fill="#d1894b" d="M9 8h2v1h1v2h1v3h-2v-3h-1V9H9z"/>
  <path fill="#088870" d="M9 6h2V5h2V4h3v1h2v1h-4v1h2v1h1v2h-2V9h-2V8h-3v1H8v2H6V9h1V8H5v1H3V7h2V6h2V5H6V4h3z"/>
  <path fill="#69d94b" d="M6 4h3v1h1v2H8V5H6zM12 5h2V4h2v1h-2v1h-2zM5 6h3v1H5zM13 7h3v1h-3z"/>
 </>
]

export function SeaIcon({index}:{index:number}){
 return <svg className="sea-icon" aria-hidden="true" viewBox="0 0 28 20" shapeRendering="crispEdges">{scenes[index]}</svg>
}
