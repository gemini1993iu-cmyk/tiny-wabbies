# Tiny Wabbies — view-once build 334

## Deploy in this order

1. Pause view-once sending/opening on both accounts during deployment. Back up the database. Leave ordinary chat and other edge functions unchanged.
2. In Supabase **SQL Editor → New query**, copy the entire [sql/view-once.sql](sql/view-once.sql) and run it. It is transactional and intended to be rerunnable. It preserves existing message IDs and unopened media. Existing captions on unopened (under seven days) messages are moved to a service-only table; old consumed/expired/deleted captions are discarded. This assumes the existing Tiny Wabbies schema includes `members`, `messages` (including `album_id`, `checklist`, `deleted_at`) and `is_wabbie()`. If SQL errors, stop, copy the error, and do not skip statements. A successful migration revokes the old claim RPC so an out-of-date Edge Function cannot consume captions.
3. In Supabase **Edge Functions → wabbie-once → Code**, replace the full function with [supabase/functions/wabbie-once/index.ts](supabase/functions/wabbie-once/index.ts) and deploy. Turn off the legacy gateway **Verify JWT** setting for this function if it blocks modern Supabase access tokens; the code validates each user's bearer token through Supabase Auth, verifies membership, and allows cleanup only with the server service-role secret. Do not disable authentication on other functions. The built-in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` secrets are required; never expose the service role key in client code.
4. Replace and deploy [supabase/functions/wabbie-push/index.ts](supabase/functions/wabbie-push/index.ts) to retain generic view-once notification previews. Keep its existing secrets and settings. The SQL migration also removes captions from the message rows that other notification implementations read.
5. GitHub Pages serves the new frontend from `main`. Reload each browser/PWA on both accounts (close/reopen if needed). Build 334 updates the shell cache. A capability check blocks opening/sending view-once media if the migration and Edge Function are not both deployed.

## Seven-day storage cleanup (required)

The claim removes the media through the Storage API as soon as it is opened; the scheduled task handles failed deletes, deleted messages, unopened media older than seven days, and abandoned uploads. It processes up to 200 objects per run. Expiry is enforced on every claim regardless of scheduler availability.

Enable Supabase **Cron (pg_cron)** and **pg_net** extensions if not already enabled. In Supabase Vault create a secret named `wabbie_once_cleanup_service_role` containing the project's **legacy service_role JWT** (the same secret available to the function as `SUPABASE_SERVICE_ROLE_KEY`). Keep it in Vault only, not in GitHub, screenshots, or client JavaScript. Use the dashboard's Vault secret UI for the value. Run the following SQL after the secret exists:

```sql
select cron.schedule(
  'tw-once-cleanup',
  '*/15 * * * *',
  $job$
    select net.http_post(
      url := 'https://daepmmggoltendjwujti.supabase.co/functions/v1/wabbie-once',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'Authorization','Bearer ' || (
          select decrypted_secret from vault.decrypted_secrets
          where name='wabbie_once_cleanup_service_role' limit 1
        )
      ),
      body := '{"action":"cleanup"}'::jsonb
    );
  $job$
);
```

Check Cron run history and Edge Function logs for successful requests. A 200 response includes the number of candidate objects removed; 403 means the cleanup secret does not match the function's service-role secret. Never put the service-role value in SQL text or chat. Physical deletion can lag the seven-day deadline by the scheduling interval or retries; access is blocked at the deadline itself.

## Verify on your devices

- Send a photo and a video with multiline captions, including links or emoji. Sender and receiver see a standalone generic tile; the caption must not appear in the conversation, previews, search results, menu, notifications, or gallery.
- On the receiver, open a photo. Caption and photo appear together in the fullscreen viewer. Close it; refreshing or opening on a second device cannot replay it.
- On two devices signed into the receiver account, tap the same unopened item simultaneously; only one device can get the media. Both devices and the sender then show Opened.
- Turn the receiver offline before opening; reconnect and retry. An interrupted transfer after the server-side claim may still consume the view to avoid allowing a replay.
- Queue view-once media offline; delete the unsent row, reconnect, and verify no message arrives. Try a failed upload and retry. Sending ordinary media, replies, reactions, voice notes, GIFs and ordinary captions should still work.
- Delete an unopened view-once message for everyone; it must no longer be accessible. Confirm expired rows cannot open after seven days and the scheduled cleanup removes their private files.
- Non-members and the sender must not be able to call the claim endpoint successfully or read the private bucket. A browser cannot reliably prevent screenshots or screen recording; this system controls server-side delivery, not capture on the receiver's device.

## Local tests

Run `node --test tests/view-once.test.cjs`, `node tests/push-worker.test.cjs`, and `node --check app.js` (plus the other modified scripts). These test simulated frontend state, access gating, multipart captions and one-time local opening, not the live database race or physical storage deletion. The live two-account and SQL tests remain necessary.
