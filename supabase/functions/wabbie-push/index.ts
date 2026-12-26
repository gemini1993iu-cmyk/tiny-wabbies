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
const descriptions: Record<string, string> = {
  message: "You have a new message.",
  status: "A Wabby posted a new status.",
  call: "You have an incoming Wabby call.",
  ai: "Wr Wabby replied in the shared chat.",
  test: "Device-wide notifications are working.",
};
async function send(sub: Subscription, kind: string, id: string, expiry: number) {
  const pair = await keys();
  const ttl = Math.min(86400, Math.floor((expiry - Date.now()) / 1000));
  if (ttl <= 0) return;
  await webpush.sendNotification(subscription(sub), JSON.stringify({
    title: kind === "ai" ? "Wr Wabby" : "Tiny Wabbies",
    body: descriptions[kind], kind, id, expiresAt: expiry,
  }), {
    vapidDetails: { subject: "https://gemini1993iu-cmyk.github.io/tiny-wabbies/", ...pair },
    TTL: ttl, urgency: kind === "call" || kind === "message" ? "high" : "normal", timeout: 6000,
  });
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
    if (job.kind === "call") {
      const call = checked(await db.from("wabbie_calls").select("state,expires_at")
        .eq("id",job.source_id).eq("callee",job.recipient).maybeSingle());
      if (!call || call.state !== "ringing" || Date.parse(call.expires_at) <= Date.now()) return await finish(job);
    } else if (job.kind === "message") {
      const message = checked(await db.from("messages").select("id,deleted_at")
        .eq("id",job.source_id).maybeSingle());
      if (!message || message.deleted_at) return await finish(job);
    } else if (job.kind === "status") {
      const status = checked(await db.from("wabbie_status").select("id,expires_at")
        .eq("id",job.source_id).maybeSingle());
      if (!status || Date.parse(status.expires_at) <= Date.now()) return await finish(job);
    } else if (job.kind === "ai") {
      const turn = checked(await db.from("wr_turns").select("id,scope")
        .eq("id",job.source_id).maybeSingle());
      if (!turn || turn.scope !== "shared") return await finish(job);
    }
    await send(device.subscription,job.kind,job.source_id,Date.parse(job.expires_at));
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
    const e = endpoint(body.endpoint);
    const device = checked(await db.from("tw_push_devices").select("id,subscription")
      .eq("endpoint",e).eq("user_id",uid).maybeSingle());
    if (body.action === "status") return json({enabled:!!device});
    if (body.action === "disable") {
      if (device) checked(await db.from("tw_push_devices").delete().eq("id",device.id).eq("user_id",uid));
      return json({enabled:false});
    }
    if (body.action === "test") {
      if (!device) return json({error:"Enable notifications first"},409);
      await send(device.subscription,"test",crypto.randomUUID(),Date.now()+60000);
      return json({accepted:true});
    }
    return json({error:"Unknown action"},400);
  } catch (e) {
    // Never log endpoints, encryption material, message content or auth tokens.
    console.error("Push request failed",e instanceof Error ? e.name : "database error");
    return json({error:"Notification service could not complete the request. Check deployment and try again."},503);
  }
});
