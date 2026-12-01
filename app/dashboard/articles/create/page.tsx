"use client"

import { PublicationFields } from "@/components/publication-fields"
import { publicationAction, publicationDay } from "@/lib/publication"
import type React from "react"

import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useToast } from "@/hooks/use-toast"
import { ArrowLeft } from "lucide-react"
import { RichTextEditor } from "@/components/rich-text-editor"

type Photo = {id:string;image_url:string;source_url:string;license_url:string;photographer:string;provider?:string;remote?:boolean}
export default function CreateArticlePage() {
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [category, setCategory] = useState("Body")
  const [photoCategory,setPhotoCategory]=useState("Body")
  const [searchInput,setSearchInput]=useState("")
  const [photoSearch,setPhotoSearch]=useState("")
  const [allImages,setAllImages]=useState(false)
  const [body, setBody] = useState("")
  const [photos,setPhotos]=useState<Photo[]>([])
  const [photo,setPhoto]=useState("")
  const [verified,setVerified]=useState(false)
  const [notice,setNotice]=useState("")
  const [photoError,setPhotoError]=useState("")
  const [photoLoading,setPhotoLoading]=useState(false)
  const [revision,setRevision]=useState(0)
  const seen=useRef<Record<string,string[]>>({})
  const variant=useRef<Record<string,number>>({})
  const [adding,setAdding]=useState(false)
  const [image, setImage] = useState<File | null>(null)
  const [date, setDate] = useState<string>(publicationDay());
  const [isLoading, setIsLoading] = useState(false)
  const [status, setStatus] = useState<"draft" | "published">("draft")
  const router = useRouter()
  const { toast } = useToast()

  const categories = ["Body", "Mind", "Balance", "Purpose"]

  useEffect(()=>{
    setPhoto("");setVerified(false);setPhotos([]);setPhotoError("");setNotice("")
    if(!photoCategory)return
    const controller=new AbortController()
    setPhotoLoading(true)
    fetch("/api/article-photo-library?"+new URLSearchParams({pillar:photoCategory,all:String(allImages),search:photoSearch,variant:String(variant.current[photoSearch||photoCategory]||0),exclude:(seen.current[photoSearch||photoCategory]||[]).slice(-160).join(",")}),{signal:controller.signal,cache:"no-store"})
      .then(async r=>{if(!r.ok)throw Error("Could not load suggestions");return r.json()})
      .then(d=>{if(!controller.signal.aborted){setPhotos(d.data||[]);setNotice(d.notice||"")}})
      .catch(()=>{if(!controller.signal.aborted)setPhotoError("Could not load suggestions. Try refreshing.")})
      .finally(()=>{if(!controller.signal.aborted)setPhotoLoading(false)})
    return()=>controller.abort()
  },[photoCategory,photoSearch,allImages,revision])

  const addPhoto=async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault()
    setAdding(true);setPhotoError("")
    const f=new FormData(e.currentTarget);f.set("pillar",photoCategory)
    try{
      const r=await fetch("/api/article-photo-library",{method:"POST",body:f})
      if(!r.ok)throw Error((await r.json()).error||"Upload failed")
      setRevision(v=>v+1)
      toast({title:"Photo added to suggestions"})
    }catch(e){setPhotoError(e instanceof Error?e.message:"Upload failed")}
    finally{setAdding(false)}
  }
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setImage(e.target.files[0]);setPhoto("")
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)

    try {
      const formData = new FormData()
      formData.append("title", title)
      formData.append("description", description)
      formData.append("category", category)
      if (date) {
        formData.append("date", date)
      } else {
        throw new Error("Date is required")
      }
      formData.append("body", body)
      formData.append("status", status)
      if(photo){
        const selected=photos.find(p=>p.id===photo)
        if(!selected)throw Error("Select a current photograph")
        let id=photo
        if(selected.remote){
          if(!verified)throw Error("Confirm the original photo is real, faceless and licensed before saving")
          const f=new FormData();f.set("remote_id",photo);f.set("pillar",photoCategory);f.set("search",photoSearch);f.set("verified","yes");f.set("variant",String(variant.current[photoSearch||photoCategory]||0))
          const imported=await fetch("/api/article-photo-library",{method:"POST",body:f})
          const d=await imported.json()
          if(!imported.ok)throw Error(d.error||"Photo import failed")
          id=d.id
        }
        formData.append("photo_id",id)
      }
      if (image && !photo) {
        formData.append("image", image)
      }

      
      const response = await fetch("/api/articles", {
        method: "POST",
        headers: {
          
        },
        body: formData,
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: "Article saved successfully",
        })
        router.push("/dashboard/articles")
      } else {
        toast({
          title: "Error",
          description: (await response.json().catch(()=>({}))).error || "Failed to create article",
          variant: "destructive",
        })
      }
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error?error.message:"Something went wrong",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-4">
        <Button variant="ghost" onClick={() => router.back()}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Create Article</h2>
          <p className="text-muted-foreground">Create a new article for your audience</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Image suggestions</CardTitle>
          <p className="text-sm text-muted-foreground">Pexels + Openverse · Faceless editorial photography · Free commercial licenses · Review original before use</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">Photo filters are independent from the article category below.</p>
          <div className="flex flex-wrap gap-2"><Button type="button" variant={allImages?"default":"outline"} onClick={()=>{setAllImages(true);setPhotoSearch("");setSearchInput("");setRevision(v=>v+1)}}>All Images</Button>{categories.map(p=><Button key={p} type="button" variant={!allImages&&photoCategory===p&&!photoSearch?"default":"outline"} onClick={()=>{setPhotoCategory(p);setPhotoSearch("");setSearchInput("");setAllImages(false)}}>{p}</Button>)}</div>
          <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setPhotoSearch(searchInput.trim());setAllImages(false);setRevision(v=>v+1)}}><Input aria-label="Search images" className="min-w-[180px] flex-1" placeholder="Search images — hydration, recovery, mountains…" value={searchInput} onChange={e=>setSearchInput(e.target.value)} /><Button type="submit" disabled={photoLoading||searchInput.trim().length<2}>Search Images</Button>{photoSearch&&<Button type="button" variant="outline" onClick={()=>{setPhotoSearch("");setSearchInput("")}}>Clear</Button>}</form>
          {photoLoading&&photoCategory&&<p>Loading photographs…</p>}
          {photoError&&<p role="alert">{photoError}</p>}
          {photoCategory&&!photoLoading&&!photos.length&&!photoError&&<p className="text-muted-foreground">No photographs available. Try a different search or refresh.</p>}
          {notice&&<p className="text-sm text-muted-foreground">{notice}</p>}
          <Button type="button" variant="outline" onClick={()=>{seen.current[photoSearch||photoCategory]=[...new Set([...(seen.current[photoSearch||photoCategory]||[]),...photos.map(p=>p.id)])];variant.current[photoSearch||photoCategory]=(variant.current[photoSearch||photoCategory]||0)+1;setRevision(v=>v+1)}} disabled={photoLoading||isLoading}>{photoLoading?"Searching…":"Refresh · New variations"}</Button>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map(p=><div key={p.id} className={"overflow-hidden rounded-lg border "+(photo===p.id?"border-[#D7B877] ring-2 ring-[#D7B877]":"border-white/10")}>
              <button type="button" className="block w-full text-left" aria-pressed={photo===p.id} onClick={()=>{setPhoto(p.id);setImage(null);setVerified(false)}}>
                <img src={p.image_url} alt={"Editorial photograph by "+p.photographer} className="aspect-video w-full object-cover" loading="lazy" referrerPolicy="no-referrer"/>
                <span className="block p-2 text-sm">{photo===p.id?"Selected":"Select image"} · {p.photographer} {p.provider&&" · "+p.provider}</span>
              </button>
              <div className="flex gap-3 px-2 pb-2 text-xs"><a href={p.source_url} target="_blank" rel="noreferrer">Source</a><a href={p.license_url} target="_blank" rel="noreferrer">License</a></div>
            </div>)}
          </div>
          {photos.find(p=>p.id===photo)?.remote&&<label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/>I reviewed the original: real photograph, no visible face or logos, dark editorial style, commercial use permitted.</label>}
          {photoCategory&&<details><summary className="cursor-pointer text-sm text-[#D7B877]">Add a verified photograph to {photoCategory}</summary>
          <form onSubmit={addPhoto} className="mt-3 grid gap-3">
            <Input name="image" type="file" accept="image/jpeg,image/png,image/webp" required aria-label="Photograph"/>
            <Input name="source_url" type="url" placeholder="Original source URL" required/>
            <Input name="photographer" placeholder="Photographer" required/>
            <Input name="license_url" type="url" placeholder="Commercial license URL" required/>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="verified" value="yes" required/>I verified this is real, dark, faceless photography with commercial use rights and no prior Treksor publication.</label>
            <Button type="submit" disabled={adding}>{adding?"Uploading…":"Add suggestion"}</Button>
          </form></details>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Article Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter article title"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Enter article description"
                rows={3}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="category">Article category</Label>
              <Select value={category} onValueChange={setCategory} required>
                <SelectTrigger>
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="image">Image (manual upload or select above)</Label>
              {photo&&<p className="text-sm text-[#D7B877]">Library image selected</p>}
              <Input id="image" type="file" accept="image/*" onChange={handleImageChange} required={!photo&&!image} />
            </div>

            <PublicationFields status={status} date={date} onStatus={setStatus} onDate={setDate} />

            <div className="space-y-2">
              <Label htmlFor="body">Body</Label>
              <RichTextEditor content={body} onChange={setBody} placeholder="Write your article content here..." />
            </div>

            <div className="flex space-x-4 pt-4">
              <Button type="submit" disabled={isLoading||!!photos.find(p=>p.id===photo)?.remote&&!verified}>
                {isLoading ? "Creating..." : publicationAction(status, date)}
              </Button>
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
