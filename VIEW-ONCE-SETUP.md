# View once — Build 335

The Tiny Wabbies project uses protocol 2. The frontend and both functions are versioned together. No client needs a service key.

## Deployment and recovery

1. For a fresh installation with the Tiny Wabbies message schema enable pg_cron and pg_net. Review the project URL in [sql/view-once.sql](sql/view-once.sql) before using it in another project. Apply the entire file transactionally. The existing deployment uses the migration `tiny_wabbies_private_view_once_lifecycle`.
2. Deploy [wabbie-once](supabase/functions/wabbie-once/index.ts) and [wabbie-push](supabase/functions/wabbie-push/index.ts). Both validate requests in the handler and run with the gateway's legacy JWT check disabled. Preserve existing push secrets. The view-once handler uses Supabase's built-in environment variables. It validates the user with Auth, checks membership and reads messages under the caller's visibility policies. A service-only atomic update rechecks access before returning the media and caption.
3. Publish the root frontend from main. The v335 asset URLs and service worker cache refresh when the app reloads. Older clients need to reload if they receive an update-required response.

## Retention and access

Only a sender-owned private upload for one JPEG, PNG, WebP, MP4 or WebM file up to 10 MiB is eligible. Captions move into a private schema in the insert transaction. Existing unexpired, unopened captions migrate with their message IDs. Opened, expired and deleted messages lose their captions. The private tables have RLS enabled without client policies. Access is restricted to the internal trigger, scheduler and server operations.

The claim deadline is seven days after creation. The function requests deletion after claiming, and the tw-once-cleanup job runs every 15 minutes to retry deletion and remove expired and abandoned files in batches of 200. The scheduler creates a single-use two-minute cleanup ticket and sends it only to the project's view-once endpoint. No service-role key is embedded in the job. Keep the existing ordinary media job in place.

Check the job in Supabase Cron and the function's response in Edge logs. Successful cleanup returns HTTP 200. To run one cleanup manually as the database owner, use `select tw_once_private.enqueue_cleanup();` then look up that request ID in `net._http_response`. Do not export request headers.

## Verification

Run `node --test tests/view-once.test.cjs` and `node tests/push-worker.test.cjs`. The existing Playwright workflow includes synthetic phone and desktop tests in `tests/smoke.spec.cjs` with external requests blocked during view-once testing. The rollout was checked with isolated synthetic SQL fixtures and live authorization and cleanup probes. The tests do not use members' sessions or consume their messages.

For a real device check, send a disposable captioned image and an uncaptioned video. Open the same item on two recipient devices. One viewer should open. The other device and sender should show Opened. Verify offline cancellation and deletion, then confirm ordinary attachments still work.

The server marks a message opened before sending its bytes. A network interruption or unsupported video codec after that point can consume the view. The app cannot prevent screenshots or screen recording. An unsent attachment and caption stay in the sender's local IndexedDB queue until sent or deleted.
