import {advanceStride} from "./stride.mjs"

const mix=(a,b,t)=>a+(b-a)*t
const ramp=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
export function trioMotion(t,i,width){
  // Keep the group in the same order, even on small secondary monitors.
  const side=[0,-1,1][i]
  const centre=width/2, reach=Math.min(660,centre-84)
  const gap=Math.min(146,reach*.45)
  const travel=reach-gap
  const inward=ramp((t-400-i*110)/4250)
  const meet=ramp((t-5200-i*100)/2050)
  const out=ramp((t-10000)/620)
  const split=ramp((t-10400-[350,0,180][i])/2650)
  const row=mix(travel,-travel*.55,inward)+gap*side
  const end=side?side*reach:reach*.27
  const huddle=mix(82,136,out)*side
  const x=centre+mix(mix(row,huddle,meet),end,split)
  const cuddle=ramp((t-7500)/520)*(1-ramp((t-9650)/500))
  const phase=t<5300?"run":t<7480?"gather":t<10400?"hug":t<13500?"split":"done"
  return {phase,x,side,cuddle,split}
}

export class Trio {
  constructor(school,report){
    this.school=school
    this.group=[school.ui,...school.members]
    this.report=report
    this.clock=0
    this.poses=new Map()
    this.y=Math.max(115,Math.min(school.ui.area.height-86,school.ui.y))
    this.group[0].stop()
    for(const p of this.group)p.clip=p.route=p.slide=null
    school.toy.className="shared-heart"
  }
  tick(dt,time){
    const school=this.school,s=school.ui
    if(!school.localVisit||school.members.length!==2||this.group.some(p=>p.style.form!=="sailor")||s.drag||school.drag||s.playing){
      this.finish("cancelled")
      return
    }
    if(!school.free||s.reduced||s.hidden||s.mode.blocked||s.asleep){
      this.poses.clear()
      this.heart=null
      return
    }
    const t=this.clock
    this.clock+=Math.min(50,dt*1000)
    let stage
    this.heart=null
    school.holdUntil=time+2500
    for(const [i,p] of this.group.entries()){
      const a=trioMotion(t,i,s.area.width)
      stage=a.phase
      const dx=a.x-p.x
      const moving=t>0&&Math.abs(dx)>.05
      const stride=moving?advanceStride(this.poses.get(p)?.stride,Math.abs(dx),dt):undefined
      p.x=a.x
      p.y=this.y
      p.next=p.nextAct=p.nextRoam=time+4500+i*1200
      const pose={running:moving,effort:moving?1:0,phase:stride?.phase||0,stride,dx:0,dy:0,angle:0,
        right:moving?dx>0:a.split?i!==1:i===1||(!i&&t>8500),act:"",touch:null}
      if(a.cuddle){
        if(i)pose.cuddle=a.cuddle
        else{
          pose.touch={kind:"head"}
          this.heart={x:p.x+Math.sin(t/360)*11,y:p.y-81+Math.sin(t/134)*3,cuddle:a.cuddle,spin:0}
        }
      }
      this.poses.set(p,pose)
    }
    if(stage!==this.stage){
      this.stage=stage
      this.report({stage,players:this.group.map(p=>[p.pet.name,!!p.style.design.atlas,Math.round(p.x)])})
    }
    if(stage==="done")this.finish()
  }
  finish(reason){
    this.school.trio=null
    this.school.toy.hidden=true
    if(reason)this.report(reason)
  }
}

// A small comic anger mark in the transparent margin over each head.
export function flare(c,amount){
  if(!amount)return
  c.save()
  c.translate(34,-62)
  c.scale(amount,amount)
  c.beginPath()
  for(let i=0;i<4;i++){
    c.rotate(Math.PI/2)
    c.moveTo(2,-10)
    c.quadraticCurveTo(2,-2,10,-2)
  }
  c.lineCap="round"
  c.strokeStyle="#fff7eb"
  c.lineWidth=6
  c.stroke()
  c.strokeStyle="#db3933"
  c.lineWidth=3.5
  c.stroke()
  c.restore()
}
