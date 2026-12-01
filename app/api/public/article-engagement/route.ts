import { NextRequest, NextResponse } from "next/server"
import { config } from "@/lib/supabase-admin"

export const dynamic = "force-dynamic"
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const headers = () => { const {key}=config();return {apikey:key,Authorization:`Bearer ${key}`,"Content-Type":"application/json"} }

export async function GET() {
  const {url}=config()
  const response=await fetch(`${url}/rest/v1/rpc/article_popularity`,{method:"POST",headers:headers(),body:"{}",cache:"no-store"})
  if(!response.ok)return NextResponse.json({error:"Popularity unavailable"},{status:502})
  return NextResponse.json({data:await response.json()},{headers:{"Cache-Control":"no-store"}})
}
export async function POST(request:NextRequest) {
  const payload=await request.json().catch(()=>null)
  const id=payload?.article_id,session=payload?.session_id,event=payload?.event
  if(typeof id!=="string"||id.length<1||id.length>120||!/^[\w-]+$/.test(id)||!uuid.test(session||"")||!["open","read"].includes(event))return NextResponse.json({error:"Invalid event"},{status:400})
  const {url}=config()
  const response=await fetch(`${url}/rest/v1/article_engagement?on_conflict=article_id,session_id,event`,{method:"POST",headers:{...headers(),Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify({article_id:id,session_id:session,event}),cache:"no-store"})
  if(!response.ok)return NextResponse.json({error:"Unable to record event"},{status:502})
  return NextResponse.json({success:true})
}
