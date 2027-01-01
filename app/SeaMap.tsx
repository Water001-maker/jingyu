"use client"
import { whaleSrc } from "./whale-sprite"
import {Map as MapIcon,Waves} from "lucide-react"
import {boards,boardTopics} from "./data"
import {Island} from "./Islands"

type Props={board:number,counts:number[],ready:boolean,choose:(index:number)=>void,expand?:()=>void,journey?:{face:number,picture?:string,found:number[]}}

function Waters(){
 return <>
  <svg className="chart-water" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
   <g className="chart-depth">
    <path d="M-1 -1H57Q51 5 33 6T11 18L-1 21ZM101 38Q67 34 63 46T83 65L101 68ZM-1 55Q29 53 34 68T5 84L-1 87Z"/>
    <path d="M-1 33Q19 28 34 32T65 31Q54 44 29 44T-1 51ZM101 78Q75 73 59 82T55 101H101Z"/>
   </g>
   <g className="chart-banks">
    <path d="M-1 5L6 3 12 4 17 1 19-1H-1ZM101 40L97 41 94 45 97 48 96 52 101 54ZM-1 90L5 91 8 94 14 95 17 101H-1Z"/>
    <path d="M88 100L92 96 96 96 101 91V101Z"/>
   </g>
   <path className="course tall-course" d="M26 11C43 7 70 10 74 25C57 27 29 26 27 41C48 35 76 41 73 55C59 60 27 54 25 70C48 65 67 70 70 83"/>
   <path className="course wide-course" d="M17 22Q34 12 51 27T83 20C99 30 96 55 82 70Q67 54 50 67T17 72C4 65 2 36 17 22"/>
  </svg>
  <svg className="wind-rose" viewBox="0 0 48 56" aria-hidden="true">
   <circle cx="24" cy="32" r="15" fill="none" stroke="currentColor"/>
   <path fill="currentColor" d="M22 12l-3 15-15 5 15 4 5 17 5-17 15-4-15-5-5-16z"/>
   <path fill="#154576" d="M24 11v21l5-5zm0 21 20 0-15 4zm0 0v21l-5-17zm0 0H4l15-5z"/>
   <path fill="currentColor" d="M20 1h2l4 5V1h2v8h-2l-4-5v5h-2z"/>
  </svg>
  <svg className="chart-boat" viewBox="0 0 24 22" shapeRendering="crispEdges" aria-hidden="true">
   <path fill="#12325a" d="M11 1h2v15h10v2h-2v2h-3v1H6v-1H4v-2H2v-2h9z"/>
   <path fill="#fff9d8" d="M10 4v11H2v-2h2v-2h2V8h2V6h1V4zm4 3h1v2h2v3h2v3h-5z"/>
   <path fill="#ff714e" d="M12 0h7v2h-3v1h-4zM5 17h16v1H5z"/>
   <path fill="#b7fffe" d="M0 20h5v1H0zm16 1h8v1h-8z"/>
  </svg>
 </>
}
export function SeaMap({board,counts,ready,choose,expand,journey}:Props){
 const value=(i:number)=>ready?counts[i]:"–"
 if(expand)return <div className="board-strip" role="group" aria-label="选择海域">
  {boards.map((label,i)=><button key={label} aria-pressed={board===i} onClick={()=>choose(i)}
   aria-label={label+"，"+value(i)+" 个话题"} title={boardTopics[i]+" · "+value(i)+" 个话题"}>
   {i?<Island id={i}/>:<Waves size={21}/>}<span>{label}</span><small>{value(i)}</small>
  </button>)}
  <button onClick={expand} aria-label="展开海域地图" title="展开海域地图"><MapIcon size={19}/><span>地图</span></button>
 </div>
 return <section className="sea-map chart-expanded" aria-label="海域地图">
  <div className="chart" role="group" aria-label="选择海域">
   <Waters/>
   {boards.slice(1).map((label,j)=>{
    const i=j+1,selected=board===i
    const hint=journey?(selected?"正在这里":journey.found[j]?"收集 "+journey.found[j]+" / 3":"尚未到访"):boardTopics[i]
    return <button className="island" key={label} data-reef={i} aria-pressed={selected} onClick={()=>choose(i)}
     aria-label={label+" · "+hint+"，"+value(i)+" 个话题"} title={label+" · "+boardTopics[i]}>
     <Island id={i}/>
     {selected&&journey&&<img className="bay-marker" src={whaleSrc(journey.face,journey.picture)} alt=""/>}
     <span className="island-label"><span>{label}</span>{!journey&&<b>{value(i)}</b>}</span>
     <span className="island-topic">{journey&&selected?hint+" · "+journey.found[j]+"/3":hint}</span>
    </button>
   })}
  </div>
  <button className="chart-all" aria-pressed={board===0} onClick={()=>choose(0)}><Waves size={16}/>{journey?"去论坛广场":"全部海域"}<b>{value(0)}{journey&&" 个话题"}</b></button>
 </section>
}
