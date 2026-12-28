import Community from "../../Community"

export default async function NewsPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params
 return <Community newsId={id}/>
}
