import {NextRequest,NextResponse} from "next/server"
import {adminRequest} from "@/lib/supabase-admin"
import {uploadImage,categories} from "@/lib/treksor-articles"
import {starter,discover,searchPhotos,resolvePhoto,downloadPhoto} from "@/lib/editorial-photos"
const fail=(error:string,status=400)=>NextResponse.json({error},{status})
export async function GET(req:NextRequest){
 const a=await adminRequest("");if(!a)return fail("Unauthorized",401)
 const search=(req.nextUrl.searchParams.get("search")||"").trim().slice(0,80)
 const all=req.nextUrl.searchParams.get("all")==="true"
 const pillar=req.nextUrl.searchParams.get("pillar")
 if(!categories.includes(pillar as any))return fail("Invalid pillar")
 const variant=Math.max(0,Math.min(9999,Math.floor(Number(req.nextUrl.searchParams.get("variant"))||0)))
 const excluded=new Set((req.nextUrl.searchParams.get("exclude")||"").split(",").slice(0,160))
 const [r,h,external]=await Promise.all([a.request("article_photo_library?select=*&order=created_at.desc"),a.request("article_image_candidates?select=source_url"),search?searchPhotos(search,variant):all?Promise.all(categories.map(p=>discover(p,variant))).then(x=>x.flat()):discover(pillar!,variant)])
 if(!r.ok||!h.ok)return fail("Unable to load photo history",502)
 const rows=await r.json(),history=await h.json()
 const known=new Set([...rows,...history].map((p:any)=>p.source_url))
 const local=rows.filter((p:any)=>((search||all)?true:p.pillar===pillar)&&!p.used_at).map((p:any)=>({...p,image_url:a.url+"/storage/v1/object/public/article-images/"+encodeURIComponent(p.image_path),remote:false}))
 const day=Math.floor(Date.now()/86400000),base=search?[]:all?categories.flatMap(p=>starter(p)):starter(pillar!),rotated=base.length?[...base.slice(day%base.length),...base.slice(0,day%base.length)]:[]
 const seen=new Set<string>()
 const fresh=[...rotated,...external].filter(p=>!known.has(p.source_url)&&!seen.has(p.source_url)&&!!seen.add(p.source_url))
 const pool=all?[...local,...fresh]:search?[...local.filter((p:any)=>(p.photographer||"").toLowerCase().includes(search.toLowerCase())),...fresh]:variant===0?[...local,...fresh]:[...external.filter(p=>!known.has(p.source_url)),...local,...fresh]
 const ids=new Set<string>()
 const data=pool.filter(p=>!excluded.has(p.id)&&!ids.has(p.id)&&!!ids.add(p.id)).slice(0,search||all?12:8)
 return NextResponse.json({data,notice:search?(data.length?null:"No matching licensed photographs found. Try another keyword."):all?null:data.length<8?"Fewer than eight new candidates available. Previously displayed photographs are not repeated.":null})
}
export async function POST(req:NextRequest){
 const a=await adminRequest("");if(!a)return fail("Unauthorized",401)
 const f=await req.formData().catch(()=>null);if(!f)return fail("Invalid form")
 const remote=f.get("remote_id")
 if(remote){
  const pillar=f.get("pillar")
  if(typeof pillar!=="string"||!categories.includes(pillar as any)||typeof remote!=="string"||f.get("verified")!=="yes")return fail("Review the original and confirm visual and license compliance")
  const p=await resolvePhoto(pillar,remote,Math.max(0,Math.min(9999,Math.floor(Number(f.get("variant"))||0))),(String(f.get("search")||"")).trim().slice(0,80));if(!p)return fail("Photo no longer available",409)
  const check=await a.request("article_photo_library?source_url=eq."+encodeURIComponent(p.source_url)+"&select=id,pillar,used_at")
  if(!check.ok)return fail("Unable to check photo history",502)
  const existing=(await check.json())[0]
  if(existing)return !existing.used_at?NextResponse.json({id:existing.id}):fail("Photo already used",409)
  const history=await a.request("article_image_candidates?source_url=eq."+encodeURIComponent(p.source_url)+"&select=id")
  if(!history.ok||(await history.json()).length)return fail("Photo already in review history",409)
  let file:File;try{file=await downloadPhoto(p)}catch{return fail("Original photograph unavailable; select another",502)}
  const img=await uploadImage(a,file);if(!img.path||img.error)return fail(img.error||"Image upload failed")
  const saved=await a.request("article_photo_library",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({pillar,source_url:p.source_url,license_url:p.license_url,photographer:p.photographer,image_path:img.path})})
  return saved.ok?NextResponse.json({id:(await saved.json())[0].id}):fail("Could not reserve photograph",409)
 }
 const pillar=f.get("pillar"),source_url=f.get("source_url"),license_url=f.get("license_url"),photographer=f.get("photographer")
 const https=(v:unknown)=>{try{return typeof v==="string"&&v.length<2048&&new URL(v).protocol==="https:"}catch{return false}}
 if(!categories.includes(pillar as any)||!https(source_url)||!https(license_url)||typeof photographer!=="string"||!photographer.trim()||photographer.length>200||f.get("verified")!=="yes")return fail("Verify real, faceless photography and commercial license first")
 const img=await uploadImage(a,f.get("image"));if(!img.path||img.error)return fail(img.error||"Image required")
 const r=await a.request("article_photo_library",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({pillar,source_url,license_url,photographer,image_path:img.path})})
 return r.ok?NextResponse.json({success:true}):fail("Unable to save; source may already exist")
}
