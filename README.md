# Tiny Wabbies

Private, two-person messaging web application for Brown Wabby and White Wabby. Created because one friend lost her phone and needed laptop-based messaging. Free tools only. GitHub Pages frontend, Supabase authentication, database and private storage. Production: https://gemini1993iu-cmyk.github.io/tiny-wabbies/

## Mandatory handover instructions

Read this README, the actual source and SQL before editing. Preserve approved features. Commit directly to this repository, not ZIPs. Do not claim visual or authenticated testing without doing it. Never expose credentials, service-role keys or private messages. Do not replace the app with a mockup. Keep the bunny identity, official logo and user-uploaded avatars. APK work is on hold. Update this README with every release, including actual changes, migrations, tests and unresolved bugs.

## Product requirements

- Exactly two intended members; identity follows authenticated user ID, not hardcoded account ordering. Brown Wabby and White Wabby must never be swapped.
- WhatsApp-inspired messaging structure, compact bubbles and tails, reactions, reply, edit, delete, selection, search, unread divider, reliable receipts (one grey bunny sent, two grey delivered, two blue seen, red unsent), 2.5-second undo without countdown prose.
- Purple liquid glass / Iris Expressive identity; individually designed bunny icons, not repeated generic frames. Desktop permanently collapsed navigation rail, contextual details, independent Notes window, mobile no bottom menu. Settings contain Design Studio, sign out and storage. Avoid clutter.
- Attachments: multiple files, drag/drop, pasted screenshots, review, rename, image editing, previews, album grouping. Seven-day media retention. All attachments in immersive masonry gallery. GIFs/stickers/link previews standalone, no raw URL when preview replaces it. Shared links organized into music/videos; verify current categories before changing.
- Voice notes distinct from music, clear recording, waveform, speed, lock/cancel; calls bunny-themed. Status full-screen with profile rings, notifications, delete, text/media; no chapters/collections or custom Wabbies sticker pack.
- Wallpaper account-synced, desktop entire 9:16 artwork visible, mobile full cover. Fast loading, stable skeletons, no grey bars or profile flicker. Last active: hour/minute, same day no date, weekday within week, older date; active when online.
- Music: Apple Music-inspired immersive artwork, seamless blur, lyrics, queue, favourites, playlists, sleep timer, metadata correction, shared listening. One audio engine across chat, gallery and Listening Island. Metadata should automatically update titles and cover art everywhere. Accurate lyrics matching, no fabricated timing. Bunny chase seek bar across all three surfaces, proportional playhead, hopping followers, wave and dust. Mobile Island has no X; swipe any direction with deliberate threshold, drag feedback, snapback and animated dismissal; desktop X stops playback.

## Architecture

Static HTML/CSS/JavaScript, no build required for web deployment. index.html loads layered scripts and styles. app.js holds db, currentUser, messageMap, selectedFiles, authentication, loading/rendering, media URL retrieval and send pipeline. Service worker sw.js uses network-first shell cache and versioned asset URLs. Bump both relevant query versions and shell cache on releases. Inspect script order and CSS specificity; later overrides can conflict. Supabase RLS is essential; never rely on UI hiding for security.

Current assets referenced by index.html (source-derived):
- `style.css`
- `design.css`
- `v9.css`
- `redesign.css`
- `complete.css`
- `fix93.css`
- `motion.css`
- `studio.css`
- `social97.css`
- `polish98.css`
- `extras99.css`
- `picker100.css`
- `iris-expressive.css`
- `workspace111.css`
- `messaging112.css`
- `gallery113.css`
- `expression114.css`
- `motion115.css`
- `status116.css`
- `music117.css`
- `reliability118.css`
- `correction119.css`
- `settings120.css`
- `refinements121.css`
- `refinements122.css`
- `refinements123.css`
- `mobile124.css`
- `messaging125.css`
- `bunny126.css`
- `interaction127.css`
- `gestures128.css`
- `corrections129.css`
- `voice134.css`
- `conversation136.css`
- `media138.css`
- `links139.css`
- `navigation141.css`
- `flat142.css`
- `motion144.css`
- `reliability145.css`
- `voice151.css`
- `music154.css`
- `notes159.css`
- `send161.css`
- `media170.css`
- `context173.css`
- `conversation182.css`
- `status186.css`
- `receipts188.css`
- `attachment189.css`
- `calls190.css`
- `music198.css`
- `fix93.js`
- `app.js`
- `v9.js`
- `redesign.js`
- `complete.js`
- `motion.js`
- `studio.js`
- `social97.js`
- `polish98.js`
- `extras99.js`
- `picker100.js`
- `polish101.js`
- `workspace111.js`
- `messaging112.js`
- `expression114.js`
- `motion115.js`
- `status116.js`
- `music117.js`
- `reliability118.js`
- `correction119.js`
- `settings120.js`
- `refinements122.js`
- `gallery113.js`
- `refinements123.js`
- `mobile124.js`
- `messaging125.js`
- `bunny126.js`
- `interaction127.js`
- `gestures128.js`
- `voice134.js`
- `conversation136.js`
- `media138.js`
- `links139.js`
- `navigation141.js`
- `flat142.js`
- `motion144.js`
- `reliability145.js`
- `preferences146.js`
- `music154.js`
- `island156.js`
- `notes159.js`
- `context173.js`
- `conversation182.js`
- `receipts188.js`
- `calls190.js`
- `music-bunny214.js`
- `bunny-trail216.js`

### Key modules

- app.js: auth, membership, messages, signed URLs, polling/realtime, rendering, uploads.
- workspace111 / messaging112 / gallery113 / expression114 / status116 / music117 / reliability118: major feature layers.
- interaction127: wallpaper and quick reactions; gestures128: mobile contextual actions; voice134: recording; media138: attachment studio; links139: links; navigation141: workspace navigation; preferences146: account preferences.
- music154.js: chat music cards, metadata extraction and playback bridge. island156.js: central audio engine, player, lyrics, metadata, queue, shared listening. music198.css: current immersive player styles. music-bunny214.js: semantic icon overrides. bunny-trail216.js: animated seek component and Island dismissal. window.tw171Music is the playback API. window.twMusicMetadata is the metadata bridge.
- calls190.js: WebRTC voice calls; requires SQL, both pages open, connectivity limitations.
- android/ and Android workflow: paused, do not resume without request.

## Database and deployment

Supabase public.members references auth.users; public.messages stores sender, content, media path/type, timestamps. Private buckets wabbie-media, wabbie-avatars, wabbie-wallpapers and status storage. is_wabbie() membership guard. Historical migrations added reactions, read/delivery state, editing/deletion, reply, stars, pin, album, typing, status, preferences, wallpaper, calls and music. Inspect actual SQL files and deployed schema before applying migrations; some historical policies are not idempotent. Never run destructive SQL blindly. Media cleanup requires deployed cleanup-media Edge Function and scheduled job; verify rather than assume. wabbie-api Edge Function provides previews/GIFs with configured secrets. No secrets belong in this README.

voice-calls.sql and music-sharing.sql require manual application in Supabase SQL editor if not already applied. Music sharing tables wabbie_music_playlist and wabbie_listening use membership RLS. No new SQL for V21.3–21.8. GitHub Pages serves main branch. Existing browser smoke workflow tests public login and viewport, not authenticated two-user flows.

## Historical development (reconstructed from prior project history)

- V1–V4: initial private chat, login identity fixes, avatars, seven-day media expiry, presence, reactions, receipts, attachments.
- V5–V8: edit/delete, reply, search, stars, pin, drafts, history, workspace and media.
- V9–V10: Material Expressive design, adaptive workspace, albums, link previews, emoji/GIF/stickers, themes, notes, status, polls/checklists, offline, API integration.
- V11: Iris Expressive, workspace111, messaging112, gallery113, expression114, motion, status116, music117, reliability118; status rings/notifications, remove unwanted sticker pack.
- V12: settings cleanup, collapsed rail, independent Notes, mobile layout, bubble tails, 2.5s undo, bunny icons, wallpaper sync, long press/swipe/triple-tap reactions.
- V13: voice recording, waveform, lock/cancel, attachment studio, link classification.
- V14: standalone GIF/sticker/link cards, unified masonry gallery, motion, reliability, preference sync, smoke tests, message loading and unread fixes.
- V15: composer animation, voice quality, separate music cards, metadata/artwork, initial Listening Island and Apple Music controls, Notes.
- V16: compact undo and standalone media.
- V17: upload reliability, recent attachments, contextual bunny menus.
- V18: remove unwanted timeline/navigator, spoiler, status improvements, bunny receipts, attachment review.
- V19: voice calls, immersive music redesign, universal filename parsing, artwork blur, persistent Island improvements.
- V20: metadata bridge, chat cover/title fixes, lyrics matching and timing, dissolving timing bar.
- V21.0: music metadata cache, correction, favourites, queue, sleep timer, timing memory, artwork layout.
- V21.1: music library, session recovery, palette extraction, lyrics cache.
- V21.2: shared playlists/listening SQL, enhanced LRC word timing where provided, decorative artwork animation.
- V21.3: integrated music feature dock, queue header, session indicator.
- V21.4: bunny music icons and slider thumb.
- V21.5: replace repeated bunny frames with individually drawn icons.
- V21.6: custom bunny playhead, wave, hopping followers, dust.
- V21.7: proportional SVG, shared chat seek component, repeat icon, four-way swipe and desktop X.
- V21.8: hide mobile X, deliberate release-to-dismiss threshold (vertical 100px, horizontal max 105px or 32% width), pointer tracking, drag fade/rotation, snapback, animated exit. JS syntax checked; no live authenticated/browser validation.

## Outstanding work and verification

This is a reconstructed handover, not a verified exhaustive commit audit. Consult git history for exact changes and inspect actual source for current behavior. Advanced lyrics translation/romanization and genuine audio-reactive visualization remain unfinished; decorative animation is not audio analysis. Embedded artwork synchronization and metadata race conditions need verification. Shared listening needs two authenticated users, SQL applied and autoplay testing. Voice calls need real network testing; no guaranteed TURN service. Notes may be local-only. Status notifications are not guaranteed when site closed. Verify wallpaper sync, unread/receipts, media expiration, upload retries, mobile keyboard, reaction clipping and login. Verify all three bunny seek bars preserve proportions, actual progress, pause/reduced-motion behavior and touch/keyboard seeking. Test mobile swipe on real touch devices, short swipes snap back, long swipes stop audio only after release, controls remain tappable, desktop X works. Test player expansion and lyrics layout at narrow and wide viewports. Never mark these passed based solely on syntax checks.

## Release checklist

1. Read relevant files and identify existing behavior and user constraints.
2. Implement actual feature, avoid duplicating competing handlers or styles.
3. Validate syntax, test public and authenticated flows when possible, test mobile and desktop.
4. Update asset versions and service-worker cache; commit directly.
5. Update this README with changes, migration requirements, tests actually run and remaining issues. Report limitations to the user.

## V21.9 gesture correction
Whole compact Island is a touch drag surface, including artwork, title and buttons. Capture after 10px movement; ordinary taps retain their actions. Track both axes, suppress post-drag clicks, use independent translate property and Web Animations for snapback/exit. Dismiss on release beyond 100px vertical or max(100px,30% width) horizontal. Mobile X remains hidden. JS syntax checked; real touch testing outstanding. No SQL changes.

## V22.0 Island interaction correction
Replaced V21.9 pointer-capture and child-only animation with native touch identifier tracking and a single transform on the entire fixed Island shell, preserving its centering. Frame-coalesced drag, release thresholds 105px vertical / max(110px,33% width) horizontal, snapback, exit, cancellation and post-drag click suppression. Mobile X remains hidden. Syntax checked; real-device testing outstanding. No SQL changes.

## V22.1 history scrolling
Prefetch 60 older messages when within three viewports (minimum 1600px) of top; session-scoped request guard and end detection; remove duplicate height-based scroll correction; capture anchor immediately before DOM commit; skip rebuilding unchanged non-album messages. Floating date uses local calendar days: Today, Yesterday, weekdays for 2–7 days, full date thereafter. JS syntax checked, authenticated scroll testing outstanding. No SQL changes.

## V22.2 attachment composer
Research: https://faq.whatsapp.com/453914586839706/ and https://faq.whatsapp.com/657157755756612/ plus photo preview manual https://manuals.coolblue.nl/97/emporia-senior-tablet-101-inches-32-gb-wifi-4g-black.pdf (see WhatsApp help for official behavior). Automatic immersive attachment review with selected media stage, thumbnail strip, add/remove, photo editor, shared caption and direct send. Voice notes and immediate stickers/GIFs bypass review. Removed global attachment pending bar and redundant sending banner; retained durable IndexedDB queue and inline status. Existing file limits and caption-on-first-item semantics unchanged. Syntax checked; live browser/authenticated testing outstanding. No SQL changes.

## V22.3 attachment icon identity
Custom individual bunny SVG paths for attachment review back, remove, edit, add, send, media types and attachment studio actions. Marked bunny126 to prevent generic icon wrapping. Preserve purpose-designed bunny icon identity in future releases. Native browser media controls remain native. Syntax checked; live visual testing outstanding.

## V22.4 attachment responsiveness
Use nonmodal review to avoid native dialog inert/focus lock, defer automatic review one frame, avoid duplicate tray decoding, release thumbnail URLs on each review. Bunny icons and no pending bar retained. Syntax checked; authenticated browser reproduction unavailable, root cause not confirmed.

## V22.5 attachment review rebuild
Dedicated non-dialog screen; independent close lifecycle; no shared dialog replacement or Island reparenting during review; controls render before media; sequential 96px image thumbnails with epoch cancellation; video/audio preload none; photo editor retains separate dialog. Bunny icons and inline sending retained. Syntax checked only; device freeze not reproduced. No SQL changes.

## V22.6 freeze audit
Guard header profile observer against same-value DOM writes; guard Island reset observer against self-triggered class mutations; remove obsolete hidden attachment-name image decoding wrapper; use lightweight icons in fallback tray. Research: https://issues.chromium.org/issues/417674990 and https://developer.mozilla.org/en-US/docs/Web/API/MutationObserver/observe. Syntax checked, live authenticated regression not verified. No SQL changes.

## V22.7 realtime typing
Replace 3-second polling and 4.5-second database typing lease with Supabase broadcast on pair-specific channel, immediate first key/input, 100ms coalescing with trailing update, 3-second inactivity stop and receiver expiry, submit/blur/visibility stop. Personal status polling retained separately. Both clients must update; no SQL changes. Syntax checked, two-client latency and broadcast configuration not verified.

## V22.7 typing synchronization
Realtime broadcast starts on first keystroke; 1500ms idle deadline renewed by keyboard/input events; 60ms pulse coalescing; explicit stop on timeout, blur, submit and page hide. Reject stale sequence events using page epoch; cancel trailing pulses on stop. Receiver expiry capped at 1500ms. Network latency still applies. Syntax checked, two-device testing outstanding. No SQL changes.

## V22.8 expression picker
Retain existing emoji catalogue and local sticker library; GIF and sticker selection sends directly through durable message form, without attachment preview; protect existing draft, reject stale GIF results, 250ms search debounce, remember active tab in session, GIPHY attribution. Existing edge function required. Syntax checked only; live sending and catalogue not verified. No SQL changes.

## V22.9 performance, accessibility and reliability
Music card renderer respects custom transport icons and avoids unchanged time text writes; detached card listeners self-remove on next event. Bunny trail updates capped near 30fps, scans every 500ms, skips hidden tabs and unchanged paused frames, respects motion off. Network banner clears on logout, improves connected-state matching and status semantics. Keyboard focus, reduced motion, forced-colors and coarse-pointer composer target CSS. Service worker cache-write failure no longer discards successful network response. Syntax checked; no measured benchmark, accessibility audit or authenticated regression test. No SQL changes.

## V23.0 music recognition
Shared filename parser removes promotional suffixes and decorative symbols, extracts featured credits, preserves language and live versions. Catalogue matching compares normalized base titles and primary artist credits, duration tolerance 12s, ranks duration, retries lyric query when duration fails. Old artwork cache revalidated. Parser examples and syntax tested; live provider results not verified. No SQL changes.

## V23.1 artwork retrieval
Shared resolver searches iTunes with alternate terms and US catalogue, then MusicBrainz and verified Cover Art Archive image fallback. Artwork-only matches with known artist/title no longer reject video duration differences; lyric duration rules unchanged. Chat embedded artwork resized to 500px JPEG data URL and published for Island and full player. Syntax checked; live CORS/provider availability and exact track retrieval unverified. No SQL changes.

## V23.2 voice call reliability
Default public Google STUN servers (no TURN credentials included); prefer Opus, mono 48kHz ideal, echo cancellation/noise suppression/AGC. Surface pre-session errors and missing call schema, guard missing identity DOM, initialize owner before outgoing call, poll 750ms, gather up to 12s, accepted connection timeout. Existing voice-calls.sql must be installed. TURN required for restrictive NAT/firewalls; no provisioned relay or live two-device test. Syntax checked.

## V23.3 call negotiation
ICE candidate pool, longer gathering, reject empty candidate SDP, observe ICE and peer state, visible failure diagnostics and timeout. STUN-only default remains; TURN service not provisioned. No authenticated two-device test; syntax checked. No SQL changes.

## V23.4 Cloudflare TURN
Deploy supabase/functions/wabbie-turn/index.ts as wabbie-turn in existing Supabase project. Secrets TURN_KEY_ID and TURN_KEY_API_TOKEN. Function validates authenticated member and issues 24h credentials; both peers fetch before constructing RTCPeerConnection. Direct routes preferred, relay available. No SQL changes. JS syntax checked; backend deployment and live calls not verified.


## Build 307 — Wr Wabby mentions and voice

Type `@` in chat or a photo caption. Tap Wr Wabby or press Tab to complete the name. Add your question and send. The app recognizes `@Wr Wabby`, `@ Wr Wabby` and `@WrWabby` anywhere in a message, regardless of capitalization. Autocomplete runs locally. Sending a question starts the request. Both members must allow shared AI context in Wr Wabby settings.

For the updated voice and request logs, copy the complete [index.ts](supabase/functions/wr-wabby/index.ts) into the existing **wr-wabby** Supabase Edge Function and deploy it. Keep the existing secrets and settings. No SQL changes are needed. The function logs when it receives the request, contacts Gemini, receives a status and saves the reply. A separate log entry identifies missing shared consent. These entries omit chat text, images, account IDs and credentials.

## Build 306 — Sender photos in device notifications

Device notifications use the sender's name, circular profile photo and message preview. Shared Wr Wabby replies have their own portrait. Browsers that support a separate badge can also show the Tiny Wabbies bunny. Reload once per signed-in device to sync the photo. Existing build 305 installations need no Supabase changes.

## Build 305 — Device notifications

Web Push replaces open-tab polling notifications. The existing service worker handles encrypted Web Push and notification clicks; each browser profile or installed PWA opts in from Settings → Device notifications. Messages, statuses, incoming calls, and shared Wr Wabby replies use database-triggered jobs, independent of the sender/recipient page. Private AI turns and the sender's own devices are excluded. Incoming notifications show message previews. A focused chat clears the matching alert on read, and other open sessions sync read receipts. A Realtime fallback covers incoming messages when Web Push misses an open desktop browser. See [DEVICE-PUSH-SETUP.md](DEVICE-PUSH-SETUP.md) for the one-time Supabase deployment and real-device test.



## Build 334 — view-once lifecycle repair (29 December 2026)

**Deployment requires Supabase changes before using view once.** Ordinary chat remains available. See [VIEW-ONCE-SETUP.md](VIEW-ONCE-SETUP.md) for exact SQL, Edge Function, cleanup scheduling and two-device verification steps.

- Standalone photo/video tile in pending and sent states (no bubble or tail). Full-screen viewer shows the caption only after a successful recipient claim; no download button or shared-gallery entry.
- Validate the selected file and preserve view-once mode through editing; protect failed sends from inadvertently falling back to ordinary uploads. Durable upload queue keeps unsent deletion and uses browser queue locks where available.
- Separate captions into a service-only RLS table; migrate unopened legacy captions; remove consumed, deleted and expired captions. Generic previews, copy/edit, search, shared links and push no longer disclose captions.
- Authenticate and verify membership, restrict storage, and atomically claim a single view via SQL before returning multipart media/caption. Storage errors before claim are retryable. Opened state is updated immediately and reconciled for older loaded items on polling/reconnect. Opened/deleted objects are removed via Storage API; scheduled cleanup removes expired and orphaned files.
- Protocol preflight blocks old deployments from consuming a message without its private caption. Shell/assets versioned to 334.
- Verification: all root JavaScript syntax checked; five mocked view-once tests and existing push-worker tests pass. Actual Supabase migrations/constraints, browser layout, real devices and live delivery are **not** verified. A connection loss after the server commits a claim can still consume a message; browser screenshot/recording prevention is not guaranteed.

## Build 335 — 31 December 2026

[View-once deployment and verification](VIEW-ONCE-SETUP.md) supersedes the build 334 setup. The production message constraint now accepts a private media path with no public text. Captions and cleanup tickets use a private schema. The claim respects hidden messages and cleared chats. Scheduled cleanup uses short-lived tickets. Review captions are kept separate from text drafts, cancellation clears the preview, failed view-once uploads no longer block later uploads, and the standalone control has no enclosing outline. Added synthetic browser and session-change tests. Local Node tests and isolated SQL checks passed. Live real-user playback and multi-device delivery remain untested.

## Build 336 — Wabby Theatre · 31 December 2026

Open Theatre from the desktop or mobile dock. Either member can select or drop a playable video, supply a direct HTTPS video URL or use an embeddable YouTube link. Invite posts the cinema URL and optional local showtime to the existing chat. One shared screening and one upcoming showtime are supported. A new source replaces the previous screening. Both seats must be ready before either viewer presses play in the theatre dock. Handover pauses playback and moves the active seat. Use the dock for shared controls, including on YouTube.

The Iris player includes a detachable conversation panel, timestamped comments, replies, emoji reactions, pause requests, voice, countdown and individual star ratings. Local files use WebRTC with independent microphone, picture and film audio tracks. A device sharing a file must remain online and reselect the file after a reload. No film upload. Direct links, including query parameters, are visible to both members. The room stores the current source, position and ratings. Conversation rows remain in the database under the screening ID. Playback requires a compatible browser and codecs. Try desktop Chrome or Edge to host. Network and TURN availability, browser autoplay, fullscreen/PiP support and individual YouTube restrictions or ads may affect playback.

Production Supabase migration `wabby_theatre` applied from `sql/theatre.sql`. Do not rerun on production. Private Realtime signaling, member-only Postgres changes, an authenticated command RPC, and the existing wabbie-turn function are used. For a fresh install apply once after the base members, messages and is_wabbie() setup. Permit the deployment origin in wabbie-turn.

Verification includes rollback-only SQL scenarios, access checks, syntax checks and `node --test tests/*.test.cjs`. Browser test `node tests/theatre.cjs` needs Playwright Chromium, FFmpeg and optionally CHROMIUM pointing to a browser binary. Local browser launch was unavailable. Live two-device playback, voice, mobile layout and YouTube remain unverified.

## Build 337 — intelligent Theatre subtitles, 8D audio and previews · 31 December 2026

Open Wabby Theatre as before. The **CC** button opens automatic identification, manual title or IMDb-ID search, season/episode fields, language and release selection, subtitle on/off, a timing offset (positive delays captions), and local SRT/WebVTT/ASS import. New local screenings compute the OpenSubtitles-compatible 64-bit fingerprint over the first/last 64 KiB plus file size in the browser. The existing screening source JSON carries only the additional hash; the film is not uploaded. The catalogue matches parsed title/year and episode, refuses ambiguous automatic title matches, and ranks tracks against the local release name and provider order. Both Wabbies independently choose subtitle language/timing; no caption files are stored in the database. Auto lookup starts enabled (turn it off in CC). The public services receive the lookup title/episode and, if available, the fingerprint/size; no account credentials, private conversation, or full film URL are sent. They can see the requesting device's network address. A renamed file with no identifiable title needs manual search: the public addon requires an IMDb ID before it can use hash hints. No API key, paid service, new dependency, migration or Edge Function is required.

**8D** opens Original, Cinema (wide, static virtual stereo speakers) and Orbit 8D (moving binaural sound). A Web Audio HRTF graph spatializes just the film, with adjustable intensity and orbit speed, a preserved dry signal for dialogue, mono upmix, wet signal headroom, and a compressor. Host file playback and guest WebRTC use the already separate film audio track; a direct video uses a media-element audio source only after a CORS-enabled load succeeds. Original restores native stream playback or the dry direct-video path. The shared playback, remote film track, microphone and voice call are not altered by these personal settings. Headphones recommended. This spatializes the mix, not isolated cinematic objects or Dolby Atmos; YouTube iframe audio is inaccessible and non-CORS direct links retain original audio.

**Film preview** shows matched poster, title, year, synopsis and IMDb rating when returned by Cinemeta, before playback where possible. Manual correction is available from the details panel. Seek-bar previews use a lazy, independent muted video decoder and small cached JPEG frames, not the shared playback element. For a local-file guest, the active host can return a bounded, rate-limited thumbnail on the existing member-only signaling channel, scoped to the screening and request. Non-CORS direct links and YouTube retain timestamp previews, not invented frames. YouTube may expose its title via the embed and has its own caption control; if unavailable, manually search. Custom caption overlays follow the synchronized screening clock for guests and actual media time for local/direct/YouTube; native video PiP/fullscreen on some mobile browsers cannot display the external overlay. WebRTC latency, release-specific edits and timing differences can require manual offset. Availability, artwork, exact release matches and service quotas remain provider-dependent.

Research: [Stremio's open HTTP add-on protocol](https://stremio.github.io/stremio-addon-sdk/protocol.html), [Cinemeta manifest](https://v3-cinemeta.strem.io/manifest.json), [OpenSubtitles v3 manifest](https://opensubtitles-v3.strem.io/manifest.json), [subtitle request protocol](https://stremio.github.io/stremio-addon-sdk/api/requests/defineSubtitlesHandler.html), [OpenSubtitles file hash](https://blog.opensubtitles.com/opensubtitles/how-to-build-a-movie-subtitle-finder-cli-with-python-and-the-opensubtitles-api), [WebVTT](https://developer.mozilla.org/en-US/docs/Web/API/WebVTT_API), [Web Audio specification](https://www.w3.org/TR/webaudio/), [HRTF PannerNode](https://developer.mozilla.org/en-US/docs/Web/API/PannerNode), [media capture from DOM](https://www.w3.org/TR/mediacapture-fromelement/), [YouTube iframe API](https://developers.google.com/youtube/iframe_api_reference), and [seek completion](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/seeked_event).

Verification: provider manifests, real catalogue query, subtitle listing with 240 tracks for a catalogue title, hash-extra request, subtitle file CORS headers, and actual English subtitle retrieval and parsing for the open film *Sintel* (26 cues) succeeded. Supabase production Theatre columns checked read-only; no SQL/schema changes. All Theatre JS and test files syntax checked and all 22 Node tests passed, including synthetic subtitle formats, fingerprint, ranking, mocked graph routing and guest thumbnail message validation, plus pre-existing screening state, push and view-once tests. Local Chromium is absent and its download was blocked (403), so the synthetic browser suite also runs remotely in GitHub Actions. The first remote run reached and passed shared decoding, synthetic subtitles, both audio graph modes, host and guest scrub previews, and the conversation/ratings flow. It failed at a pre-existing test-harness check that assumed the welcome screen stays visible when a third device joins an active screening; corrected it to check that the entry control is enabled, even when the stage is hidden. No audible/headphone assessment, real-member two-device WebRTC, or manual mobile visual test is claimed. Please verify both seats with the same real film, adjust CC timing if needed, try Orbit with headphones, and hover/scrub each seat's timeline. Shell and changed assets versioned to 337.

CI: Browser regression checks now also run the Node suite and synthetic two-seat Theatre script on GitHub's Chromium runner. This uses generated test media and mocked backend/catalogue requests; it is not a real-member/live Supabase test.

**Final CI verification:** [GitHub Actions run 53033515695](https://github.com/gemini1993iu-cmyk/tiny-wabbies/actions/runs/53033515695) passed: 22 Node tests, five public browser smoke checks, and complete Chromium two-seat synthetic Theatre regression (captions, audio graph mode switching, both preview paths, WebRTC decode, invites/schedule, playback/seek, voice, replies/reactions, ratings, and device handover). Production Theatre HTML and all five updated JS/CSS files were retrieved and matched Build 337. Real authenticated devices, subjective headphone listening and unavailable/provider-protected sources remain unverified.

## Build 338 — adaptive spatial cinema audio · 31 December 2026

Replaces Build 337's two virtual stereo speakers with a local, adaptive multiband binaural renderer. Open **8D → Orbit 8D** for continuous moving surround or **Cinema 3D** for a stationary cinema field. Original is an independent unprocessed bypass. Headphones are strongly recommended. Defaults: 88% immersion, 70% ambient detail, 60% bass impact, 48% room depth, 1× orbit speed, centered-dialogue lock on. Each Wabbie can adjust these controls independently. The dialogue lock anchors the estimated coherent center, not a separately identified speech stem; unlock it to orbit the center as well.

- The AudioWorklet analyzes overlapping 1024-sample square-root Hann windows (512-sample hop; approximately 21 ms algorithmic delay at 48 kHz). Smoothed, per-frequency interchannel coherence, balance and transient estimates steer seven complementary signals: center, left/right direct, left/right diffuse and left/right bass. There is no amplitude gate, so quiet diffuse content can survive beside louder direct content if distinguishable in the mix. Packed real FFTs reduce processing to five transforms per hop; overlap-add reconstruction is tested sample-wise. The original stereo reference is time-aligned to the processed path.
- Native HRTF panners provide ear-dependent filtering and timing for front, rear, low and elevated virtual speakers. Only ambient paths use decorrelation; asymmetric early reflections and a short, controlled synthetic room response provide depth. Two audio-rate quadrature oscillators drive continuous orbit without UI timers; centered direct sound remains anchored by default. A dedicated 65–165 Hz bass transition retains stereo sub-bass pressure and adds a directional copy without high-passing away the low end. A compressor and soft peak limiter guard the processed sum; the user's volume follows the renderer. This is not a hearing-safety guarantee.
- Local file/direct CORS media uses its decoded media element, preserving discrete 5.1 when the browser exposes standard six-channel audio (FL, FR, center, LFE, SL, SR). Mono and stereo use adaptive upmix; unusual layouts are conservatively folded. Guest film playback uses a distinct WebRTC audio stream. Only the dedicated film audio SDP requests full-band stereo Opus (up to 192 kbps); voice negotiation is unchanged. Actual channel count, source content, codec negotiation and network adaptation determine what the receiver gets. The renderer reports its observed layout and whether spectral or native compatibility-matrix processing is active. No mic processing, film upload, external audio service, paid API, additional libraries, or Supabase changes.
- Limitations: an ordinary two-channel mix cannot yield reliably isolated individual movie objects, speech or hidden/masked sounds; the adaptive field is an estimate. Generic browser HRTFs and a synthetic room are not individualized measured BRIRs, head tracking, Dolby Atmos, MPEG-I or a certified immersive renderer. YouTube iframe and non-CORS URLs retain original playback. If AudioWorklet loading fails, the native frequency-split mid/side compatibility renderer is available; if the processor stops, original audio is restored. The spectral path adds modest processing and buffering latency, plus hardware/browser latency; guests may receive only mono depending on source and negotiation.

Research and rationale: [AES primary/ambient decomposition](https://aes.org/publications/elibrary/elibrary-page/?id=16496), [DAFx 2023 Fraunhofer decorrelation and transient handling](https://www.dafx.de/paper-archive/2023/DAFx23_paper_3.pdf), [JASA binaural reverberation/externalization](https://pubmed.ncbi.nlm.nih.gov/26328729/), [head movement, HRTF and externalization](https://pmc.ncbi.nlm.nih.gov/articles/PMC3846779/), [Web Audio specification](https://www.w3.org/TR/webaudio/), [AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet), [PannerNode](https://developer.mozilla.org/en-US/docs/Web/API/PannerNode), [RFC 7587 Opus stereo and rate parameters](https://www.rfc-editor.org/rfc/rfc7587), [capture from media elements](https://www.w3.org/TR/mediacapture-fromelement/). These motivate the design, not a claim of implementing the cited proprietary or standardized renderers.

Verification: all 27 Node tests passed, including complementary spectral reconstruction, quiet ambience, center/directional/bass routing, true six-channel mapping, and film-only SDP. Real Chromium tests added to the existing GitHub Actions checks: offline native audio graph signal measurements and a two-seat synthetic stereo WebRTC test with the host immersive renderer active, guest channel-difference telemetry, original bypass, and existing Theatre features. Local Chromium binary is unavailable. Real authenticated devices and perceptual headphone listening are not yet verified. Shell and changed assets versioned to 338.

**Final CI verification:** [GitHub Actions run 53036245094](https://github.com/gemini1993iu-cmyk/tiny-wabbies/actions/runs/53036245094) passed all 27 Node tests, five browser smoke checks, native Chromium offline audio renders, and the full two-seat Theatre browser regression. In the 100%-wet stationary mixed-signal test, 55 Hz bass amplitude was 0.181 versus original 0.160, and 2250 Hz quiet opposed ambience was 0.000183 versus 0.000200 (about 91% retained for this particular synthetic mix). Discrete six-channel LFE, continuous orbit changes in ear balance, the fallback matrix and finite bounded output passed. A synthetic stereo film reached the guest as two distinct channels with the host renderer active; restored Original, decoded video, subtitles, both preview paths, voice, chat/replies, ratings and seat handover also passed. [Pages deployment](https://github.com/gemini1993iu-cmyk/tiny-wabbies/actions/runs/53036243210) succeeded; all nine changed Theatre/audio/shell assets matched production byte-for-byte. These are objective synthetic signal and integration tests, not subjective listener preference, real-account, film-by-film, or mobile performance tests.

## Build 339 — automatic Orbit 8D and shared audio control · 31 December 2026

Every new supported screening starts in Orbit 8D for both Wabbies. Ready or Play resumes the audio context on browsers requiring a gesture. Both viewers can see the current mode. Brown Wabby alone can change modes, adjust the shared sound or restore defaults, even when White Wabby shares the file. The room retains changes for reconnects and resets them on load or clear. Personal volume, mute, voice, captions and playback permissions are unchanged.

Build 338's 1.5 kHz directional component measured about 4.5 dB below the original in one synthetic Chromium render. The new first arrival preserves the near ear's full bandwidth and uses fractional interaural delays and frequency-dependent shadow at the far ear. Dialogue stays centered by default. Separate HRTF paths render early, rear and elevated reflections. Stereo bass has gentle timing cues. The renderer preserves opposed ambient energy as the virtual speakers cross. Default immersion is 100%, orbit speed 0.8×, ambient detail 80%, bass 60%, room 48%.

A second AudioWorklet compares the original and rendered stereo using rolling K-weighted energy, bounded and smoothed gain correction, and a linked 3 ms look-ahead sample peak limiter. The listener's volume is applied last. The measurement uses the weighting stages of [ITU-R BS.1770](https://www.itu.int/rec/R-REC-BS.1770), with a custom rolling comparison for real-time matching. It does not measure integrated LUFS or guarantee identical perceived loudness in every scene. See also [binaural time alignment and diffuseness](https://pubmed.ncbi.nlm.nih.gov/29960468/) and [browser audio activation](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices).

Production Supabase migration theatre_shared_immersive_audio was applied once from sql/theatre-audio.sql after inspecting the existing command. For fresh installs use sql/theatre.sql first and ensure the unique Brown Wabby member exists. The migration pins that account's UUID once, and the existing room RPC checks authenticated ID, device seat, screening and bounded settings. The room remains read-only for direct authenticated access. The existing Realtime subscription and revision checks deliver changes. Rollback-only SQL checks passed with White hosting, a denied White edit, an accepted Brown edit, invalid settings and stale seat rejection, shared reads and reset on new film. No additional API keys or audio uploads.

Local verification passed 29 Node tests including linked peak protection, gain matching at 44.1/48/96 kHz, movement of bass and preservation of opposed ambience during a full orbit. Chromium browser tests cover default activation without opening the panel, shared changes and independent volume, level and treble comparisons, and shared playback. Browser and device limitations remain. YouTube embeds and non-CORS videos use original sound. Without AudioWorklet, the lighter compatibility path lacks adaptive matching. Generic headphone cues and available source quality limit realism. No missing audio is invented. No subjective listening or real authenticated two-device session has been verified.

**Build 339 verification.** [Chromium and Node run 53038660990](https://github.com/gemini1993iu-cmyk/tiny-wabbies/actions/runs/53038660990) passed all 29 Node tests, five browser smoke tests, offline spatial renders and the full synthetic two-seat regression. Both seats activated Orbit before opening the audio panel. Brown's mode, bass and reset changes reached White's player. White's shared controls were disabled and personal volume remained independent. The original run exposed a wall-clock dependency in a playback unit test. Its simulated clock is now fixed and its time tolerance is unchanged.

At 48 kHz the default moving mix measured 0.13753 RMS against 0.13285 for Original (+0.30 dB), and the separate moving directional test measured +0.10 dB relative to its input. Centered treble components at 6.5 and 12 kHz measured −0.22 and +0.09 dB respectively in the Orbit clarity test. The stationary 1.5 kHz component measured 0.03130 against 0.02828 for Original, up from 0.01683 in Build 338. These are synthetic signal measurements, not listening scores or a guarantee across all material. The authenticated database role also passed the rollback-only access checks with direct room updates denied. [Pages deployment](https://github.com/gemini1993iu-cmyk/tiny-wabbies/actions/runs/53038488704) succeeded and all nine changed runtime files matched the live site byte for byte.

## Build 340 — Automatic Cinema 8D · 1 January 2027

New screenings and Restore automatic 8D now select **Cinema 8D**. Playback starts it without opening the panel. The first arrival follows the soundtrack. Orbit remains an optional moving reflection effect. Only Brown Wabby controls the two seats' shared mix, including Original and reset. Existing explicit room choices survive until reset or the next film. Volume, mute and conversation stay personal. No new keys, schema changes or migrations. This uses the existing Build 339 room command.

**What changed**

- Stereo films use a 1024-sample overlapping filter bank. Each band estimates coherent center, directional residual, diffuse energy and sudden attacks. A measured near/far ear ratio supplies interaural timing and level differences for front, rear and elevated directions. The renderer limits destructive interference in common and difference signals separately and matches energy within each band. The first arrival no longer rotates through a fixed cycle. Quiet sounds have no level gate.
- Sub-bass keeps its original left/right phase. A soft 65–165 Hz crossover blends it with directional mids and highs. Native six-channel input gets separate front and surround rendering, with time-aligned center and LFE. Mono and stereo inputs cannot supply missing surround tracks.
- A coherent center in the speech band, sharp attacks and diffuse content reduce added reflections. This is an acoustic estimate. It does not recognize actors or isolate dialogue. K-weighted matching compares the render and its reference including discrete LFE. A linked 3 ms limiter now estimates peaks between samples using four phases. This is a playback guard, not certified loudness or true-peak metering.
- For supported shared files the host sends the complete stereo film mix to the other seat before personal gain. A screening-specific capability and mix flag let the guest bypass a second spatial pass. Older peers and unsupported senders retain raw track sharing and local processing. Direct URLs still render locally on each device. The film pipeline never connects to the voice track.
- The shell and affected module URLs advance to 340. No changes to subtitles, poster lookup or timeline previews.

**Measurement attribution** — Bill Gardner and Keith Martin, [HRTF Measurements of a KEMAR Dummy-Head Microphone](https://sound.media.mit.edu/resources/KEMAR.html), MIT Media Lab, 1994. Copyright 1994 by the MIT Media Laboratory. Free use with author attribution. theatre-kemar.js contains three Q15 ear pairs from MIT_KEMAR_normal_pinna.sofa via libmysofa at 44.1 kHz and 1.4 m. The browser derives relative transfer functions at the playback sample rate. No runtime audio service or external HRTF download is required.

**Verification and limitations** — 32 local Node tests passed. Across 99 consecutive 200 ms windows after startup in a 20-second synthetic scene, the previously vulnerable 2.25 kHz opposed signal measured +0.267 to +0.283 dB relative to the source in the direct render plus matcher, before browser room effects. Tests also cover transients, mirrored cues, center stability, 5.1, intersample peaks and gain matching. Chromium checks exercise the complete graph and synthetic two-seat playback. No listening evaluation or real authenticated two-device session has been performed. Headphones are recommended. Generic measurements cannot reproduce individual ears, head motion or lost audio. Codec quality, device load and the browser's decoded channel layout affect results. YouTube and servers blocking audio access retain original audio. Compatibility mode lacks spectral rendering and adaptive matching.

**Build 340 browser results** — [Run 53108217280](https://github.com/gemini1993iu-cmyk/tiny-wabbies/actions/runs/53108217280) passed 32 Node checks, five browser smoke tests, offline Chromium audio renders and synthetic two-seat playback. In the 48 kHz Chromium test the default full mix measured +0.21 dB RMS against Original over seconds 1–4. The quiet opposed 2.25 kHz component stayed between +0.175 and +0.195 dB in 95 consecutive 200 ms windows from second 1 to second 20. Centered 6.5 and 12 kHz signals in the separate brightness test measured +0.095 and +0.071 dB. These figures describe synthetic inputs and cannot predict subjective realism for an individual listener.

Both seats automatically activated Cinema 8D. The guest received distinct stereo channels and reported shared playback. Muting the host left the guest signal active. Brown's Orbit, bass, Original and reset controls reached White, whose shared controls stayed disabled. The test used actual Chromium WebRTC and simulated Supabase calls. Subtitles, previews, voice chat and handover also passed. [Pages deployment 53108216204](https://github.com/gemini1993iu-cmyk/tiny-wabbies/actions/runs/53108216204) succeeded. All ten changed runtime files matched the deployed site byte for byte.

## Build 341 — Solo playback and a private 8D headphone test · 1 January 2027

**Watching alone.** Choose a film and press Play. Either Wabbie can watch alone with no Ready step. A local file needs to be on the device playing it. A scheduled screening still respects its start time. The screening, position, chat and ratings remain shared. When the other seat joins, the player pauses at the current position and both viewers can mark themselves ready. Losing a viewer during shared playback still pauses the film. The remaining viewer can press Play to continue alone once the departure is detected. A sudden disconnect can take about 12 seconds to expire. A browser without captureStream can play a supported file locally but cannot stream it to a second device.

**Test 8D audio.** Wear headphones and select Test 8D audio in the lobby or open 8D on a paused film. The 22-second test includes a jet moving from the left overhead to the right, layered rain above the listener and a near-ear whisper on each side. Each cue has its own replay button. Stop, close, switch tabs or start a film to end the test. Its volume is independent and it never publishes a track or changes room settings. Either seat can listen. Brown Wabby still controls the shared film mix. The bundled audio contains original generated sound effects and speech, edited into a mono source reel. Web Audio positions the sources in three dimensions before the default Cinema 8D renderer. The test illustrates deliberately placed sounds. Perceived height varies with headphones and listener anatomy, and inferred movie positions will differ.

**Database.** Applied theatre_solo_playback to production from sql/theatre-solo.sql. For a fresh install run it once after sql/theatre.sql and sql/theatre-audio.sql. The current device refreshes a private presence timestamp every five seconds. The existing command checks the active device, screening, other seat, showtime and file ownership under the room lock. Routine refreshes do not increment room revisions. The presence table has row-level security enabled and no client grants or policies, intentionally denying direct access. A best-effort leave request releases the seat immediately. The old two-seat Play command retains its readiness check. No new keys or paid services.

Local verification passed all 33 Node tests. Rollback-only SQL checks covered both users, solo playback, joining, two-seat readiness, showtime, file ownership, stale seats, direct write denial and Brown-only settings. Browser tests include a real decoded headphone scene and a solo-to-shared transition with simulated Supabase. No authenticated live two-person session or subjective headphone evaluation has been performed.

**Build 341 verification.** [Browser run 53113555863](https://github.com/gemini1993iu-cmyk/tiny-wabbies/actions/runs/53113555863) passed all 33 Node checks, five smoke tests, the full Chromium audio render and the synthetic Theatre session. A real decoded file played with one viewer and no Ready votes. Joining paused playback and restored the two-seat gate. Both the lobby and paused-player test buttons worked. The full render showed the jet crossing from left to right, distinct rain channels and left then right whisper advantages of 5.89 and 3.57 dB. Peak amplitude was 0.499 at the default test volume. These checks establish channel direction and signal presence. They cannot establish perceived height for any individual. [Pages deployment 53113554496](https://github.com/gemini1993iu-cmyk/tiny-wabbies/actions/runs/53113554496) succeeded. All seven changed runtime files including the MP3 matched the live site byte for byte. The production command body matched the rollback-tested version and the presence table denied direct authenticated reads and writes.

## Build 342 — Recovery during playback · 1 January 2027

For local films and direct HTTPS video links, a browser media error after playback starts now triggers up to three retries. The player uses the room's buffering command to hold the screening clock, keeps the File in memory by reference, opens a fresh decoder, seeks to the screening position and reconnects audio and sharing. The same screening, readiness, chat, subtitle selection and audio settings remain in place. Changing the film or moving to another device cancels the old recovery. Normal playback for another 12 seconds resets the retry count.

A stalled media element gets time to refill. The player checks for playable frames after 12 seconds and can reopen a stuck decoder. It no longer clears an HTML video stall unconditionally after seven seconds. The preview decoder releases resources after four idle seconds. A solo viewer does not run an unused capture stream. File capture starts when a second viewer is present.

After repeated failures, Retry here reloads the film at the saved time. Hosts can reselect the same file. A decode failure also offers Skip 5 seconds when enough video remains. This changes the position for both viewers only if selected. The fallback on the final direct-link retry uses native playback without Web Audio. Permanently unreadable files, unsupported codecs, expired video links and YouTube restrictions may still require another source. YouTube retains its embedded playback path. No change to database schema or authorization.

40 Node checks passed locally, including the stalled clock, late callbacks, a screening change, a pause and seek during recovery, and the retry limit. The browser regression uses a 96-second generated film, an invalid media source after a seek past one minute and an injected decoder error during WebRTC sharing. The originally reported file and device were unavailable for reproduction.

## Build 343 — Long-film recovery · 1 January 2027

Wabby Theatre now checks playback progress and displayed video frames independently. A stuck clock, frozen picture with moving audio, hung seek or premature end can trigger recovery without an HTML media error. The checks ignore background tabs, a blocked Play gesture and deliberate pauses. The player can rewind the held room to the missed interval. A new seek or pause takes priority. A seek alone no longer resets the three-retry limit. Buffering requests have a timeout and a missed release can be retried for the affected seat.

On the second retry of an eligible local MP4 or M4V, a worker reads the index and repackages short ranges from a preceding keyframe for MediaSource. Playback still uses the original compressed audio and video. The worker reads at most 8 MiB per track per fragment, limits the movie index to 20 MiB and one million samples, and trims old buffered data. It closes on a source change. No file upload, account change, key, new service or database migration is required. The worker uses a local copy of [MP4Box.js](https://github.com/gpac/mp4box.js) 2.6.0 with the BSD-3-Clause notice included in theatre-mp4box.js. To rebuild, export createFile from mp4box using esbuild 0.28.2 with --bundle --minify --format=esm and prepend the package license.

After repeated failures you can retry here, reselect the file or pick a time on the recovery slider. Skipping is always a choice. A local bookmark stores just the screening ID and position under the current member's key every few seconds. If the room has moved by at least five seconds after reopening, a Return to button offers the saved position while paused. Local files still require reselection. The room's position changes only when the button is used. Replacing or ending a screening clears the bookmark.

Local checks passed all 48 Node tests and the Chromium spatial audio render. With simulated Supabase and a generated 24-minute H.264/AAC MP4 in Chromium 158, two injected decoder failures around 20:20 switched to the worker. Playback advanced through 22:04 at normal speed with decoded video frames and a nonzero 8D signal, then sought back and forward. A separate accelerated test exercised the worker from start to end at 8×. Another test froze the clock at 21:58, recovered, reloaded the page, restored the local bookmark and tested the repair slider. The automated browser suite now includes a 24-minute MP4 fixture with two faults near minute 22. The local environment could not establish the two-seat WebRTC connection. No authenticated production screening was used.

The original problem file was unavailable, so the specific cause remains unconfirmed. Fragmented input, multiple audio tracks, unsupported codecs, blocked workers or unusual indexes fall back to native playback. This cannot reconstruct missing bytes, prevent every browser process failure or restore a file the device can no longer read. YouTube continues to use its own embedded player.
