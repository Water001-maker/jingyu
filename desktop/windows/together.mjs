import {clamp} from "./games.mjs"

const feelings=new Set(["怕","惊","喜","美","羞","哄","逗","奇","静","倔","笑","暖"])
export function stateFor(p,playing){
  if(p.asleep||p.pet?.status==="在家睡觉")return "困倦"
  if(playing)return "玩耍中"
  if(p.trip||p.route||p.slide)return "兴奋"
  return {lively:"兴奋",curious:"好奇",calm:"安静"}[p.pet?.temperament]||"放松"
}

// One bad role must never turn into the primary pet speaking somebody else's line.
export function stageLines(data,team,after){
  if(!data?.ensemble||!Array.isArray(data.lines)||data.lines.length>16)return null
  if(after&&!data.live)return null
  if(data.live){
    if(!data.lines.length){
      return !data.cue&&["quiet","spent","unfounded","invalid"].includes(data.stop)?[]:null
    }
    if(data.lines.length!==1||data.stop||typeof data.cue!=="string"||!data.cue||data.cue===after||data.cue.length>80)return null
  }
  const speakers=new Set()
  const result=[]
  for(const beat of data.lines){
    if(!beat||!team.includes(beat.id)||!feelings.has(beat.mood)||typeof beat.text!=="string"||
       !beat.text.trim()||Array.from(beat.text).length>48||
       (beat.to!==undefined&&(!team.includes(beat.to)||beat.to===beat.id)))return null
    speakers.add(beat.id)
    result.push([beat.id,beat.text,{mood:beat.mood,to:beat.to,origin:result.length||after?undefined:data.origin}])
  }
  return !data.live&&result.length&&speakers.size<2?null:result
}

// Let short interjections and a second thought land closer together than
// full sentences. Keep a readable minimum even for a single character.
export function beatDuration(text,opening=false,continues=false){
  const words=text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{Script=Latin}\p{N}]+|\p{L}/gu)||[]
  const pauses=text.match(/(?:…+|[，。？；！,.!?]+)/gu)?.length||0
  const duration=1450+words.length*129+Math.min(3,pauses)*135+(opening?430:0)-(continues?240:0)
  return clamp(duration,opening?2550:1950,8500)
}

// Work in local portrait coordinates so each form keeps its atlas, baseline and stride.
export function feelingPose(form,mood,listener,age,duration){
  const delay=listener?260:0
  const t=clamp((age-delay)/Math.max(1,duration-delay),0,1)
  if(!t||t===1)return
  const cat=form==="cat",fish=form==="whale"
  const amp=Math.sin(Math.PI*t)**2*(listener ? 0.46 : 1)
  const cycle=Math.sin(2*Math.PI*t)
  let tilt=0,lift=0,sway=0,act
  if(listener){
    tilt=(mood==="怕"||mood==="惊"?-.14:.095)*amp
    lift=amp*cycle*2
  }else switch(mood){
    case "怕": sway=amp*(4+1.7*Math.sin(20*Math.PI*t));tilt=-.09*amp;lift=-2*amp;break
    case "惊": lift=amp*(fish?7:10);tilt=-.1*amp;act=cat?"startle":undefined;break
    case "喜": case "笑": lift=amp*(2+Math.abs(cycle)*(mood==="喜"?8:5));tilt=.06*amp*cycle;act=cat?"purr":"hum";break
    case "羞": sway=amp*5;tilt=-.14*amp;lift=-3*amp;act=cat?"purr":undefined;break
    case "哄": case "暖": tilt=.11*amp;lift=amp*cycle*2;act=cat?"purr":fish?"bubbles":"hello";break
    case "逗": tilt=.11*amp*cycle;lift=2*amp;act="hello";break
    case "奇": tilt=.135*amp;sway=-4*amp;break
    case "美": lift=amp*4;tilt=-.09*amp;act=fish?"bubbles":undefined;break
    case "倔": tilt=-.12*amp;sway=3*amp;lift=3*amp;break
    default: tilt=.05*amp*cycle
  }
  return {tilt,lift,sway,act,progress:t}
}

export function comfortPath(source,friend,others,area){
  const dx=source.x-friend.x,dy=source.y-friend.y
  const gap=source.style.form==="whale"?118:100
  const dist=Math.hypot(dx,dy)
  if(dist<gap+18)return
  const sign=dx<0?-1:1
  for(const side of [sign,-sign]){
    const x=friend.x+side*gap
    if(x<68||x>area.width-68)continue
    const y=clamp(friend.y,85,area.height-58)
    const len=Math.hypot(x-source.x,y-source.y)
    if(len>=dist||len<18)continue
    const fraction=Math.min(1,380/len)
    const dest={x:source.x+(x-source.x)*fraction,y:source.y+(y-source.y)*fraction}
    if(others.some(p=>p!==source&&Math.abs(dest.x-p.x)<gap-4&&Math.abs(dest.y-p.y)<82))continue
    return {dest,ms:clamp(len*fraction*6,550,2300)}
  }
}
