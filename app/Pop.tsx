"use client"
import {useEffect,useRef,type ReactNode} from "react"
import {X} from "lucide-react"

export function Pop({label,close,children,wide=false,customHeader=false}:{customHeader?:boolean,label:string,close:()=>void,children:ReactNode,wide?:boolean}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{let d=ref.current!;d.showModal();return ()=>d.close()},[])
 return <dialog ref={ref} aria-label={label} className={wide?"wide":""} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}><div>{!customHeader&&<div className="pophead"><strong>{label}</strong><button className="square" onClick={close} aria-label="关闭"><X/></button></div>}<div className="inside">{children}</div></div></dialog>
}
