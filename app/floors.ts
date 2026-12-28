import type {Note} from "./data"

export const answerLabel=(count:number)=>count?count+" 个回答":"暂无回答"
export const answerCount=(replies:Note[])=>replies.filter(m=>!m.replyTo).length
export const pageOf=(answer:number)=>Math.max(0,Math.floor((answer-1)/20))
export type Turn={item:Note,n:number,parent?:Turn}
export type Answer={root:Turn,comments:Turn[]}

// Resolve by message ID in chronological order. Keep older numeric and UUID links valid.
export function groupAnswers(replies:Note[]){
 const answers:Answer[]=[]
 const byId=new Map<string,{turn:Turn,answer:Answer}>()
 for(const [i,item] of replies.entries()){
  const target=item.replyTo?byId.get(item.replyTo):undefined
  const turn:Turn={item,n:i+1,parent:target?.turn}
  const answer=target?.answer??{root:turn,comments:[]}
  if(target)answer.comments.push(turn)
  else answers.push(answer)
  byId.set(item.id,{turn,answer})
 }
 return {answers,byId}
}
export function locationFloor(hash:string,replies:Note[]){
 if(hash.startsWith("#reply-"))return replies.findIndex(item=>item.id===hash.slice(7))+1
 const n=Number(/^#floor-(\d+)$/.exec(hash)?.[1])
 return n>0&&n<=replies.length?n:0
}
