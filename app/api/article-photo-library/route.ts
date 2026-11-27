import {NextRequest,NextResponse} from "next/server"
import {adminRequest} from "@/lib/supabase-admin"
import {uploadImage,categories} from "@/lib/treksor-articles"
const fail=(error:string,status=400)=>NextResponse.json({error},{status})
export async function GET(req:NextRequest){
 const a=await adminRequest("");if(!a)return fail("Unauthorized",401)
 const pillar=req.nextUrl.searchParams.get("pillar")
 if(!categories.includes(pillar as any))return fail("Invalid pillar")
 const r=await a.request("article_photo_library?pillar=eq."+pillar+"&used_at=is.null&order=created_at.desc&limit=4")
 if(!r.ok)return fail("Unable to load photographs",502)
 return NextResponse.json({data:(await r.json()).map((p:any)=>({...p,image_url:a.url+"/storage/v1/object/public/article-images/"+encodeURIComponent(p.image_path)}))})
}
export async function POST(req:NextRequest){
 const a=await adminRequest("");if(!a)return fail("Unauthorized",401)
 const f=await req.formData().catch(()=>null);if(!f)return fail("Invalid form")
 const pillar=f.get("pillar"),source_url=f.get("source_url"),license_url=f.get("license_url"),photographer=f.get("photographer")
 const https=(v:unknown)=>{try{return typeof v==="string"&&v.length<2048&&new URL(v).protocol==="https:"}catch{return false}}
 if(!categories.includes(pillar as any)||!https(source_url)||!https(license_url)||typeof photographer!=="string"||!photographer.trim()||photographer.length>200||f.get("verified")!=="yes")return fail("Verify real, faceless photography and commercial license first")
 const img=await uploadImage(a,f.get("image"));if(!img.path||img.error)return fail(img.error||"Image required")
 const r=await a.request("article_photo_library",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({pillar,source_url,license_url,photographer,image_path:img.path})})
 return r.ok?NextResponse.json({success:true}):fail("Unable to save; source may already exist")
}
