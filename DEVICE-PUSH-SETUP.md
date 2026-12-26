# Tiny Wabbies — device-wide notifications (build 306)

## Upgrading from build 305

**No SQL or Edge Function changes are needed.** Open or reload Tiny Wabbies once on each device with notifications enabled. While signed in, let the contact's photo load. **Settings → Device notifications → Send test notification** uses the same portrait and labels the preview as a test.

Messages use the sender's display name, circular photo and message preview. Calls and status updates also identify the contact. A shared Wr Wabby reply uses the wizard's own name and portrait. Missing photos use initials, with the app icon as a fallback before the first sync.

The device saves the contact name and a small PNG for the signed-in account. This lets the worker use the last synced portrait when the chat is closed, even after the private photo link expires. Changes sync as the chat refreshes its profile images. Disabling notifications in the app, signing out or switching accounts clears the saved notification profile. The worker does not store the private photo URL.

The [Android notification guidelines](https://developer.android.com/design/ui/mobile/guides/home-screen/notifications) recommend a sender avatar for personal messages. Tiny Wabbies supplies the 192 px portrait as the [notification icon](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification) and a separate 96 px monochrome bunny as the badge. [Platform support](https://notifications.spec.whatwg.org/#fetching-notification-resources) determines whether either appears. The browser and operating system control placement, branding and lock-screen visibility.

## First installation only — activate the backend once

GitHub Pages serves the web app but cannot itself send Web Push after the page is closed. Supabase supplies this backend. The following must be completed in the existing **daepmmggoltendjwujti** project — not a new project.

1. In Supabase SQL Editor, run the entire [device-push.sql](device-push.sql) migration. It creates private subscription/job tables, secure Vault-backed keys, insert triggers, and a retry job. It is idempotent. If another optional feature's table does not yet exist, rerun the migration after installing that feature.
2. In Supabase Edge Functions, deploy [supabase/functions/wabbie-push/index.ts](supabase/functions/wabbie-push/index.ts) with slug **wabbie-push**. Disable the gateway's legacy JWT verification for this one function: it checks authenticated members in its own code and separately validates the database's Vault-backed dispatch token. Never disable auth checks in the function itself. Alternatively, from a local clone with the Supabase CLI installed and signed in:
   ```sh
   supabase functions deploy wabbie-push --project-ref daepmmggoltendjwujti --no-verify-jwt
   ```
   No third-party account, extra secret or VAPID key generation step is required. The Edge Function creates a stable VAPID pair in Supabase Vault on first configuration request. Keep those keys; deleting the Vault entry invalidates existing device subscriptions.
3. In Tiny Wabbies, reload, sign in, open **Settings → Device notifications**, and select **Enable notifications**. Grant the notification permission when prompted. Repeat on each browser/device that should receive alerts. On iOS/iPadOS 16.4+ use the installed Home Screen web app (Safari → Share → Add to Home Screen).
4. Select **Send test notification**, then verify it appears in the OS notification center. A push-service acceptance response means it was submitted, not that the OS displayed it.

## End-to-end test

- Enable notifications on two devices (each account can have multiple registered devices).
- Close the chat/tab on one recipient device, keep it online, then send a new message from the other account. Confirm delivery without reopening the recipient app.
- Verify a status, shared Wr Wabby reply and incoming call. Calls expire with their existing ringing window; a late call notification is not sent.
- Tap a notification: the installed app/browser opens or focuses the conversation. Message clicks jump to the corresponding message; status/call clicks open the appropriate view.
- Disable notifications in Settings on one device and confirm the other continues receiving them. Sign out and confirm that device no longer receives alerts for that account.

## Behavior and limitations

Notifications include the sender and an encrypted preview of up to 360 characters. The OS can show the preview on the lock screen. Attachments use the caption, file name or media type. Only shared Wr Wabby answers are eligible. Devices belonging to the sender or the person who requested the shared reply are excluded.

The alert for a message closes when its bubble becomes visible in a focused chat. The app also closes matching alerts when another connected client marks a message seen. A suspended or closed client can catch up on its next sync. The service worker keeps short-lived identifiers for read and displayed alerts to avoid replaying them. It does not cache the text of previews.

Desktop browsers with an open page have a Supabase Realtime fallback for incoming messages. This uses the same notification identifiers as the push path. If an existing registration is stale, select **Settings → Device notifications → Reconnect this device** to replace just that browser's subscription. Check that the OS allows browser notifications and banners.

Database triggers enqueue notifications on insert. A retry sweep processes pending jobs when a push provider or Edge Function is briefly unavailable. Stale subscriptions are removed after provider 404/410 responses. Browser/OS permission, supported push service, internet, battery/background settings and Supabase availability still apply. Android Chrome/Edge, Firefox and supported desktop browsers use Web Push; iOS/iPadOS requires a Home Screen installation. A fully stopped browser/background service or powered-off device cannot be guaranteed to deliver immediately; delivery timing is controlled by the OS/push provider. Web Push is not an always-running native telephone service.

If the page reports that the push service is unavailable, first check that the SQL migration completed and the Edge Function is deployed with the exact slug above. If calls do not alert, check the ringing expiry and that the optional call table was present when the migration was run.

Do not publish subscription endpoints, Vault keys, or service-role credentials. The VAPID private key stays on the server.
