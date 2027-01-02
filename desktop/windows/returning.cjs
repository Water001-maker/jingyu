// Activity is a short-lived category, never a window title, document or screenshot.
function returning(deliver,now=Date.now){
 let since,visible=false,tag="",match,alarm,last=-Infinity,elapsed=0
 function pause(activity){
  clearTimeout(alarm)
  if(visible&&since!==undefined)since=now()-elapsed
  visible=false
  since??=now()
  if(activity&&!match)tag=activity
 }
 function flush(){
  if(!visible||since===undefined)return
  const duration=elapsed
  since=undefined
  const payload=match?{match}:{reunion:tag||"unknown"}
  tag=""
  match=undefined
  if(!payload.match&&(duration<30000||now()-last<180000))return
  last=now()
  deliver(payload)
 }
 function resume(){
  if(visible)return
  visible=true
  elapsed=since===undefined?0:now()-since
  if(since!==undefined)alarm=setTimeout(flush,4500)
 }
 function result(value){
  match=value
  since??=now()
  if(visible){clearTimeout(alarm);alarm=setTimeout(flush,1500)}
 }
 function reset(){
  clearTimeout(alarm);since=undefined;match=undefined;tag="";last=-Infinity;visible=false
 }
 return {pause,resume,result,reset}
}
module.exports={returning}
