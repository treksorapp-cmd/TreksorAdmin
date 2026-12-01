const seed:Record<string,[number,string][]>={"Body":[[16513600,"Anete Lusina"],[16513602,"Anete Lusina"],[35651163,"Shammah Njomo"],[4793233,"Anete Lusina"],[4451119,"Brett Jordan"],[5580060,"Pexels contributor"],[7187878,"Pexels contributor"],[7209145,"Pexels contributor"]],"Mind":[[6143811,"cottonbro studio"],[9032497,"Kevin Malik"],[8518730,"Artem Podrez"],[28426413,"night of the light"],[30696770,"Luca Photo"],[5017013,"ArtHouse Studio"],[8123014,"Faruk Tokluoğlu"],[8091232,"PNW Production"]],"Balance":[[11588930,"Tuğçe Açıkyürek"],[26646658,"Mete Kaan Özdilek"],[33659266,"Francesco Ungaro"],[7919366,"iam hogir"],[154246,"Pexels contributor"],[17241524,"Pexels contributor"],[5207993,"Pexels contributor"],[14014265,"Pexels contributor"]],"Purpose":[[13531519,"Melanie Brumble"],[3604898,"Maël BALLAND"],[26794811,"ANA TINCA"],[29546718,"Cedé Joey"],[29352717,"Pexels contributor"],[8747723,"Pexels contributor"],[10593075,"Pexels contributor"],[5033737,"Pexels contributor"]]}
const queries:Record<string,string[]>={Body:["dark dumbbell gym","running shoes track","boxing gloves dark","bicycle detail","swimming pool lanes","sports recovery towel"],Mind:["dark open book","notebook pen desk","candle book","window shadows","minimal study desk","quiet library"],Balance:["misty forest","rain window","quiet architectural shadows","water reflection","empty swimming pool","dark mountain clouds"],Purpose:["fog mountain trail","empty misty road","hiking boots","concrete staircase","mountain ridge","forest pathway"]}
export type EditorialPhoto={id:string;image_url:string;source_url:string;license_url:string;photographer:string;provider:string;remote:boolean}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const https=(s:unknown):s is string=>{try{return typeof s==="string"&&new URL(s).protocol==="https:"}catch{return false}}
function seedPhoto(n:number,photographer:string):EditorialPhoto{return{id:"pexels-"+n,image_url:"https://images.pexels.com/photos/"+n+"/pexels-photo-"+n+".jpeg?auto=compress&cs=tinysrgb&w=1200",source_url:"https://www.pexels.com/photo/"+n+"/",license_url:"https://www.pexels.com/license/",photographer,provider:"Pexels",remote:true}}
export function starter(pillar:string){return(seed[pillar]||[]).map(([n,p])=>seedPhoto(n,p))}
function normalize(x:any):EditorialPhoto|null{
 if(!uuid.test(x.id)||x.category!=="photograph"||!["cc0","pdm"].includes(x.license)||x.mature||!https(x.foreign_landing_url)||!https(x.license_url)||!x.creator)return null
 if(!["stocksnap","flickr","wikimedia","rawpixel"].includes(x.source))return null
 const words=[x.title,...(x.tags||[]).map((t:any)=>t.name)].join(" ").toLowerCase()
 if(/\b(face|portrait|selfie|woman|women|man|men|person|people|child|children|girl|boy|model|ai|generated|illustration|render|drawing|logo)\b/.test(words))return null
 if(x.width<900||x.height<500)return null
 return{id:"ov-"+x.id,image_url:"https://api.openverse.org/v1/images/"+x.id+"/thumb/",source_url:x.foreign_landing_url,license_url:x.license_url,photographer:x.creator,provider:x.source,remote:true}
}
export async function discover(pillar:string,variant=0):Promise<EditorialPhoto[]>{
 const all=queries[pillar]||[];const offset=(variant*3)%Math.max(1,all.length);const terms=[...all.slice(offset),...all.slice(0,offset)].slice(0,3);const day=Math.floor(Date.now()/86400000)
 const results=await Promise.allSettled(terms.map(async q=>{
 const params=new URLSearchParams({q,license:"cc0,pdm",category:"photograph",source:"stocksnap,flickr,wikimedia,rawpixel",page_size:"20",page:String(1+(day+Math.floor(variant/2))%5),mature:"false"})
 const r=await fetch("https://api.openverse.org/v1/images/?"+params,{signal:AbortSignal.timeout(6500),next:{revalidate:3600}})
 if(!r.ok)return [];return ((await r.json()).results||[]).map(normalize).filter(Boolean) as EditorialPhoto[]
 }))
 return results.flatMap(r=>r.status==="fulfilled"?r.value:[])
}
export async function searchPhotos(term:string,variant=0):Promise<EditorialPhoto[]>{
 const q=term.trim().slice(0,80)
 if(q.length<2)return []
 const params=new URLSearchParams({q,license:"cc0,pdm",category:"photograph",source:"stocksnap,flickr,wikimedia,rawpixel",page_size:"40",page:String(1+Math.max(0,Math.floor(variant))),mature:"false"})
 try{
  const r=await fetch("https://api.openverse.org/v1/images/?"+params,{signal:AbortSignal.timeout(8500),cache:"no-store"})
  if(!r.ok)return []
  return ((await r.json()).results||[]).map(normalize).filter(Boolean) as EditorialPhoto[]
 }catch{return []}
}
export async function resolvePhoto(pillar:string,id:string,variant=0,search=""):Promise<EditorialPhoto|null>{
 const fixed=Object.keys(seed).flatMap(p=>starter(p)).find(p=>p.id===id);if(fixed)return fixed
 if(!id.startsWith("ov-")||!uuid.test(id.slice(3)))return null
 // Require membership in current pillar search, not arbitrary external URLs.
 return (search ? await searchPhotos(search,variant) : await Promise.all(Object.keys(seed).map(p=>discover(p,variant))).then(x=>x.flat())).find(p=>p.id===id)||null
}
export async function downloadPhoto(p:EditorialPhoto):Promise<File>{
 // Only fixed Pexels CDN or Openverse thumbnail endpoint, never arbitrary user URLs.
 const r=await fetch(p.image_url,{signal:AbortSignal.timeout(10000),redirect:"error"})
 if(!r.ok||!r.body)throw Error("Photo source unavailable")
 const type=(r.headers.get("content-type")||"").split(";")[0]
 if(!["image/jpeg","image/png","image/webp"].includes(type))throw Error("Invalid photo type")
 const reader=r.body.getReader();let size=0;const chunks:Uint8Array<ArrayBuffer>[]=[]
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>5*1024*1024)throw Error("Photo too large");chunks.push(new Uint8Array(value))}}finally{await reader.cancel().catch(()=>{})}
 return new File(chunks,"editorial-photo",{type})
}
