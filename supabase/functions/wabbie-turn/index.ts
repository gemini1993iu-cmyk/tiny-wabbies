import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const origin = "https://gemini1993iu-cmyk.github.io";
const headers = {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply = (body: unknown,status=200) => new Response(JSON.stringify(body),{status,headers});
Deno.serve(async req => {
  if(req.method==="OPTIONS") return new Response(null,{status:204,headers});
  if(req.method!=="POST") return reply({error:"Method not allowed"},405);
  try {
    const auth=req.headers.get("Authorization")||"";
    if(!auth.startsWith("Bearer ")) return reply({error:"Unauthorized"},401);
    const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:auth}},auth:{persistSession:false}});
    const {data:{user},error}=await db.auth.getUser(auth.slice(7));
    if(error||!user) return reply({error:"Unauthorized"},401);
    const member=await db.from("members").select("id").eq("id",user.id).maybeSingle();
    if(member.error||!member.data) return reply({error:"Forbidden"},403);
    const key=Deno.env.get("TURN_KEY_ID"),token=Deno.env.get("TURN_KEY_API_TOKEN");
    if(!key||!token) return reply({error:"TURN secrets missing"},503);
    const r=await fetch("https://rtc.live.cloudflare.com/v1/turn/keys/"+encodeURIComponent(key)+"/credentials/generate-ice-servers",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({ttl:86400}),signal:AbortSignal.timeout(10000)});
    if(!r.ok) return reply({error:"TURN provider rejected request",providerStatus:r.status},502);
    const data=await r.json();
    if(!Array.isArray(data.iceServers)||!data.iceServers.some((s:{urls:string|string[]})=>[s.urls].flat().some(u=>/^turns?:/.test(u)))) return reply({error:"No relay servers returned"},502);
    return reply({iceServers:data.iceServers});
  } catch {return reply({error:"TURN service unavailable"},502);}
});