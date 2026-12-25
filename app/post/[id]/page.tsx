import Community from "../../Community"

export default async function ThreadPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params
 return <Community threadId={id}/>
}
