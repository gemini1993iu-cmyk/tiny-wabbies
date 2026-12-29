import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "private, no-store, max-age=0",
  "Pragma": "no-cache",
  "X-Content-Type-Options": "nosniff",
};
const json = (code: string, status: number) =>
  new Response(JSON.stringify({ code }), { status, headers: { ...headers, "Content-Type": "application/json" } });
const day7 = 7 * 86400000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mimeByExt: Record<string, string> = { jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",mp4:"video/mp4",webm:"video/webm" };
const allowed = new Set(Object.values(mimeByExt));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return json("method_not_allowed", 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const auth = req.headers.get("Authorization") || "";
    const token = auth.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return json("unauthorized", 401);
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return json("invalid_request", 400);
    if (body.action === "cleanup") {
      if (token !== service) return json("forbidden", 403);
      const { data, error } = await admin.rpc("tw_once_cleanup_candidates");
      if (error) return json("cleanup_failed", 503);
      const paths = (data || []).map((x: {path:string}) => x.path);
      if (paths.length) {
        const result = await admin.storage.from("wabbie-once").remove(paths);
        if (result.error) return json("cleanup_failed", 503);
      }
      return new Response(JSON.stringify({ removed: paths.length }), {headers:{...headers,"Content-Type":"application/json"}});
    }
    const { data: { user }, error: authError } = await admin.auth.getUser(token);
    if (authError || !user) return json("unauthorized", 401);
    const membership = await admin.from("members").select("id").eq("id", user.id).maybeSingle();
    if (membership.error) return json("temporarily_unavailable", 503);
    if (!membership.data) return json("forbidden", 403);
    if (body.action === "capabilities") {
      const protocol = await admin.rpc("tw_once_protocol");
      if (protocol.error || protocol.data !== 2) return json("deployment_required", 503);
      return new Response(JSON.stringify({version:2}), {headers:{...headers,"Content-Type":"application/json"}});
    }
    if (body.version !== 2) return json("update_required", 426);
    if (typeof body.id !== "string" || !uuid.test(body.id)) return json("invalid_request", 400);
    const { data: m, error } = await admin.from("messages")
      .select("id,sender_id,view_once_path,view_once_opened_at,deleted_at,created_at,media_type,file_name")
      .eq("id", body.id).maybeSingle();
    if (error) return json("temporarily_unavailable", 503);
    if (!m || m.sender_id === user.id || m.view_once_path !== m.sender_id + "/" + m.id)
      return json("forbidden", 403);
    if (m.deleted_at || m.view_once_opened_at || Date.parse(m.created_at)+day7 <= Date.now())
      return json("already_opened_or_expired", 410);
    // Download first: transient storage errors do not consume an unopened message.
    const downloaded = await admin.storage.from("wabbie-once").download(m.view_once_path);
    if (downloaded.error || !downloaded.data) return json("media_unavailable_retry", 503);
    const blob = downloaded.data;
    const mime = allowed.has(blob.type) ? blob.type : mimeByExt[String(m.file_name || "").split(".").pop()!.toLowerCase()];
    if (!mime || !mime.startsWith(m.media_type + "/") || !blob.size || blob.size > 10485760)
      return json("invalid_media", 422);
    // A competing device can download internally but only the winning claim returns bytes.
    const claimed = await admin.rpc("claim_wabbie_once_v2", { mid: m.id, recipient: user.id });
    if (claimed.error) return json("temporarily_unavailable", 503);
    const claim = claimed.data?.[0];
    if (!claim || claim.path !== m.view_once_path) return json("already_opened_or_expired", 410);
    // Failure to delete cannot resurrect the message; scheduled cleanup retries it.
    try { await admin.storage.from("wabbie-once").remove([claim.path]); } catch { /* cleanup retries */ }
    const form = new FormData();
    form.append("media", new Blob([blob], {type:mime}), "view-once");
    form.append("caption", claim.caption || "");
    return new Response(form, { headers });
  } catch {
    return json("temporarily_unavailable", 503);
  }
});
