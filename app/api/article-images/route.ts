import {NextRequest,NextResponse} from "next/server"
import {adminRequest} from "@/lib/supabase-admin"
import {uploadImage} from "@/lib/treksor-articles"
const uuid=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const error=(message:string,status=400)=>NextResponse.json({error:message},{status})
export async function GET(){
 const a=await adminRequest("");if(!a)return error("Unauthorized",401)
 const r=await a.request("article_image_candidates?select=*&order=created_at.desc")
 if(!r.ok)return error("Unable to load proposals",502)
 return NextResponse.json({data:(await r.json()).map((c:any)=>({...c,image_url:a.url+"/storage/v1/object/public/article-images/"+encodeURIComponent(c.image_path)}))})
}
export async function POST(req:NextRequest){
 const a=await adminRequest("");if(!a)return error("Unauthorized",401)
 const f=await req.formData().catch(()=>null);if(!f)return error("Invalid form")
 const article_id=f.get("article_id"),source_url=f.get("source_url"),photographer=f.get("photographer"),license_url=f.get("license_url")
 const https=(s:unknown)=>{try{return typeof s==="string"&&s.length<2048&&new URL(s).protocol==="https:"}catch{return false}}
 if(!uuid(article_id)||!https(source_url)||!https(license_url)||typeof photographer!=="string"||!photographer.trim()||photographer.length>200||f.get("verified")!=="yes")return error("Source, license, photographer and visual verification required")
 const img=await uploadImage(a,f.get("image"));if(img.error||!img.path)return error(img.error||"Image required")
 const r=await a.request("article_image_candidates",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({article_id,source_url,photographer,license_url,image_path:img.path})})
 return r.ok?NextResponse.json({success:true}):error("Unable to save proposal; check for duplicate source")
}
export async function PATCH(req:NextRequest){
 const a=await adminRequest("");if(!a)return error("Unauthorized",401)
 const b=await req.json().catch(()=>null);if(!b||!uuid(b.id)||!["approved","rejected","published"].includes(b.status))return error("Invalid review")
 if(b.status==="published"){
 const r=await a.request("rpc/publish_article_image_candidate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({candidate_id:b.id})})
 return r.ok?NextResponse.json({success:true}):error("Publication failed; check approval and file")
 }
 const r=await a.request("article_image_candidates?id=eq."+b.id+"&status=eq.pending",{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({status:b.status,reviewed_at:new Date().toISOString()})})
 return r.ok&&(await r.json()).length?NextResponse.json({success:true}):error("Proposal is no longer pending",409)
}
