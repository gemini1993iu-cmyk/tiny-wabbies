import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const cors = {
  "Access-Control-Allow-Origin": "https://gemini1993iu-cmyk.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
function checked<T>(r: { data: T; error: unknown }) {
  if (r.error) throw r.error;
  return r.data;
}
type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
function endpoint(value: unknown): string {
  if (typeof value !== "string" || value.length > 2048) throw new Error("Invalid push endpoint");
  const u = new URL(value);
  // Prevent requests to arbitrary member-supplied hosts or internal services.
  const host = u.hostname.toLowerCase();
  const allowed = host === "fcm.googleapis.com" || host === "android.googleapis.com" ||
    host === "updates.push.services.mozilla.com" || host === "push.services.mozilla.com" ||
    host === "web.push.apple.com" || host.endsWith(".push.apple.com") ||
    host === "notify.windows.com" || host.endsWith(".notify.windows.com") ||
    host === "wns.windows.com" || host.endsWith(".wns.windows.com");
  if (!allowed || u.protocol !== "https:" || u.username || u.password || u.port || u.hash) {
    throw new Error("Unsupported browser push service");
  }
  return value;
}
function subscription(raw: any): Subscription {
  const e = endpoint(raw?.endpoint);
  if (!/^[A-Za-z0-9_-]{87}$/.test(raw?.keys?.p256dh || "") ||
      !/^[A-Za-z0-9_-]{22}$/.test(raw?.keys?.auth || "")) throw new Error("Invalid push encryption keys");
  return { endpoint: e, keys: { p256dh: raw.keys.p256dh, auth: raw.keys.auth } };
}
let vapidPromise: Promise<{publicKey: string;privateKey: string}> | undefined;
function keys() {
  if (!vapidPromise) {
    const pair = webpush.generateVAPIDKeys();
    vapidPromise = (async () => checked(await db.rpc("tw_push_vapid", {
      p_public: pair.publicKey, p_private: pair.privateKey,
    })))().catch(e => { vapidPromise = undefined; throw e; });
  }
  return vapidPromise;
}
type Preview = { title: string; body: string; sender?: string; recipient?: string; ids?: string[] };
function snippet(value: string | null, limit=360) {
  const chars = Array.from((value || "").trim().replace(/\s+/gu," "));
  return chars.length > limit ? chars.slice(0,limit-1).join("") + "…" : chars.join("");
}
function messagePreview(m: {content?:string;file_name?:string;media_type?:string;view_once_path?:string}) {
  if(m.view_once_path)return m.media_type==="video"?"View-once video":"View-once photo";
  const text=snippet(m.content || "");
  if (text) return text;
  const name=snippet(m.file_name || "",120);
  if (/^TW-Sticker-/i.test(name)) return "Sticker";
  if (/^TW-GIF-/i.test(name) || /\.gif$/i.test(name)) return "GIF";
  if (m.media_type==="image") return "Photo";
  if (m.media_type==="video") return "Video";
  if (m.media_type==="audio") return /voice|^TW-VN/i.test(name) ? "Voice message" : name || "Audio";
  return name || "Attachment";
}
async function send(sub: Subscription, kind: string, id: string, expiry: number, preview: Preview) {
  const pair = await keys();
  const ttl = Math.min(86400, Math.floor((expiry - Date.now()) / 1000));
  if (ttl <= 0) return;
  const payload = JSON.stringify({ ...preview, kind, id, expiresAt:expiry });
  const details = webpush.generateRequestDetails(subscription(sub),payload,{
    vapidDetails: { subject: "https://gemini1993iu-cmyk.github.io/tiny-wabbies/", ...pair },
    TTL: ttl, urgency: kind==="status" ? "normal" : "high",
    topic: id.replace(/-/g,"").slice(0,32),
  });
  // Use the Edge runtime's HTTP client with the encrypted payload produced by web-push.
  const headers=new Headers(details.headers as Record<string,string>);
  headers.delete("content-length");
  const response=await fetch(details.endpoint,{
    method:"POST", headers, body:new Uint8Array(details.body), redirect:"error",
    signal:AbortSignal.timeout(10000),
  });
  await response.body?.cancel().catch(()=>{});
  if (!response.ok) throw Object.assign(new Error("Push service rejected delivery"),{statusCode:response.status});
}
type Job = {
  job_id: string; lease_id: string; device_id: string; recipient: string;
  kind: string; source_id: string; expires_at: string; attempts: number; subscription: Subscription;
};
async function finish(job: Job) {
  checked(await db.from("tw_push_jobs").delete().eq("id",job.job_id).eq("lease",job.lease_id));
}
async function deliver(job: Job) {
  try {
    // Recheck ownership after claiming, so account switches and disabling cancel pending work.
    const device = checked(await db.from("tw_push_devices").select("subscription,user_id")
      .eq("id",job.device_id).eq("user_id",job.recipient).maybeSingle());
    if (!device || Date.parse(job.expires_at) <= Date.now()) return await finish(job);
    let preview: Preview;
    if (job.kind === "call") {
      const call = checked(await db.from("wabbie_calls").select("caller,state,expires_at")
        .eq("id",job.source_id).eq("callee",job.recipient).maybeSingle());
      if (!call?.caller || call.caller===job.recipient || call.state!=="ringing" ||
        Date.parse(call.expires_at)<=Date.now()) return await finish(job);
      preview={title:"Tiny Wabbies",body:"You have an incoming Wabby call.",sender:call.caller};
    } else if (job.kind === "message") {
      const message = checked(await db.from("messages")
        .select("sender_id,content,media_type,file_name,deleted_at,seen_at,view_once_path")
        .eq("id",job.source_id).maybeSingle());
      if (!message?.sender_id || message.sender_id===job.recipient ||
        message.deleted_at || message.seen_at) return await finish(job);
      const member=checked(await db.from("members").select("display_name").eq("id",message.sender_id).maybeSingle());
      preview={title:snippet(member?.display_name,64)||"Tiny Wabbies",body:messagePreview(message),sender:message.sender_id};
    } else if (job.kind === "status") {
      const status = checked(await db.from("wabbie_status").select("user_id,expires_at")
        .eq("id",job.source_id).maybeSingle());
      if (!status?.user_id || status.user_id===job.recipient ||
        Date.parse(status.expires_at)<=Date.now()) return await finish(job);
      preview={title:"Tiny Wabbies",body:"A Wabby posted a new status.",sender:status.user_id};
    } else if (job.kind === "ai") {
      const turn = checked(await db.from("wr_turns").select("uid,answer")
        .eq("id",job.source_id).eq("scope","shared").maybeSingle());
      if (!turn?.uid || turn.uid===job.recipient) return await finish(job);
      const read=checked(await db.from("tw_push_wr_seen").select("turn_id")
        .eq("user_id",job.recipient).eq("turn_id",job.source_id).maybeSingle());
      if(read) return await finish(job);
      preview={title:"Wr Wabby",body:snippet(turn.answer)||"New shared reply",sender:turn.uid};
    } else return await finish(job);
    await send(device.subscription,job.kind,job.source_id,Date.parse(job.expires_at),{...preview,recipient:job.recipient});
    await finish(job);
  } catch (e) {
    const code = Number((e as {statusCode?: number})?.statusCode);
    if (code === 404 || code === 410) {
      // Expired browser subscription; don't remove a replacement belonging to another account.
      checked(await db.from("tw_push_devices").delete().eq("id",job.device_id)
        .eq("user_id",job.recipient).eq("endpoint",job.subscription.endpoint));
      return;
    }
    const next = new Date(Date.now()+Math.min(3600,15*2**job.attempts)*1000).toISOString();
    checked(await db.from("tw_push_jobs").update({ next_attempt: next, lease: null })
      .eq("id",job.job_id).eq("lease",job.lease_id));
    console.warn("Push delivery deferred",job.kind,code || "network/database error");
  }
}
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null,{headers:cors});
  if (req.method !== "POST") return json({error:"Method not allowed"},405);
  try {
    const body = await req.json();
    if (body.action === "dispatch") {
      const token = req.headers.get("X-Wabbie-Dispatch");
      if (!token || !checked(await db.rpc("tw_push_authorize",{p_token:token}))) return json({error:"Unauthorized"},401);
      const jobs = checked(await db.rpc("tw_push_claim")) as Job[];
      await Promise.allSettled(jobs.map(deliver));
      return json({processed:jobs.length});
    }
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i,"");
    if (!token) return json({error:"Sign in first"},401);
    const {data:auth,error} = await db.auth.getUser(token);
    if (error || !auth.user) return json({error:"Sign in first"},401);
    const uid = auth.user.id;
    if (!checked(await db.from("members").select("id").eq("id",uid).maybeSingle())) return json({error:"Members only"},403);
    if (body.action === "config") return json({publicKey:(await keys()).publicKey});
    if (body.action === "register") {
      const sub = subscription(body.subscription);
      // Endpoint is unique per browser profile. Delete old queued work on an account switch.
      const old = checked(await db.from("tw_push_devices").select("id,user_id").eq("endpoint",sub.endpoint).maybeSingle());
      if (old && old.user_id!==uid) checked(await db.from("tw_push_devices").delete().eq("id",old.id).eq("user_id",old.user_id));
      checked(await db.from("tw_push_devices").upsert({
        user_id:uid,endpoint:sub.endpoint,subscription:sub,updated_at:new Date().toISOString(),
      },{onConflict:"endpoint"}));
      return json({enabled:true});
    }
    if (body.action === "dismiss-read") {
      if (!Array.isArray(body.ids) || body.ids.length > 80 || body.ids.some((id: unknown) => typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))) return json({error:"Invalid message IDs"},400);
      const rows = checked(await db.from("messages").select("id,sender_id,seen_at").in("id",body.ids).neq("sender_id",uid).not("seen_at","is",null));
      const ids = rows.map(m=>m.id);
      if (!ids.length) return json({accepted:true});
      const devices = checked(await db.from("tw_push_devices").select("id,subscription").eq("user_id",uid));
      const results = await Promise.allSettled(devices.map(d=>send(d.subscription,"dismiss-read",crypto.randomUUID(),Date.now()+86400000,{title:"",body:"",recipient:uid,ids})));
      if(results.some(r=>r.status==="rejected")) return json({error:"Some devices could not be reached"},503);
      return json({accepted:true});
    }
    const e = endpoint(body.endpoint);
    const device = checked(await db.from("tw_push_devices").select("id,subscription")
      .eq("endpoint",e).eq("user_id",uid).maybeSingle());
    if (body.action === "status") {
      const k=body.subscription?.keys;
      return json({enabled:!!device,renew:!!device && !!k &&
        (device.subscription.keys.auth!==k.auth || device.subscription.keys.p256dh!==k.p256dh)});
    }
    if (body.action === "disable") {
      if (device) checked(await db.from("tw_push_devices").delete().eq("id",device.id).eq("user_id",uid));
      return json({enabled:false});
    }
    if (body.action === "test") {
      if (!device) return json({error:"Enable notifications first"},409);
      await send(device.subscription,"test",crypto.randomUUID(),Date.now()+60000,
        {title:"Tiny Wabbies",body:"Device notifications are working.",recipient:uid});
      return json({accepted:true});
    }
    return json({error:"Unknown action"},400);
  } catch (e) {
    // Never log endpoints, encryption material, message content or auth tokens.
    console.error("Push request failed",e instanceof Error ? e.name : "database error");
    return json({error:"Notification service could not complete the request. Check deployment and try again."},503);
  }
});

