# Diff Edu PWA (অভিভাবক, শিক্ষার্থী, শিক্ষক, অ্যাডমিন)

Static site, no build step. Same Supabase backend as the Android app. The source of truth is `app/pwa-dev/next` in the diff-edu-main repo; this repo is the published copy.

## Local test
    python -m http.server 8099   # then open http://localhost:8099
    # demo without a server: http://localhost:8099/?fake=guardian|student|teacher|admin  (works on localhost only)

## Host (free, HTTPS needed for install + offline)
Cloudflare Pages / Netlify, `_headers` works on both. Update = push to main.

## Notes
- Publishable key in core/config.js is public by design; RLS protects data.
- Change `V` in sw.js (and regenerate FILES with audit/gen-sw.mjs in diff-edu-main) when any file changes, so phones refresh the cache.

## Speed on slow networks
- Saved copies (core/cache.js): last good answers per person on the phone, 3 days at most, hidden by this phone's own writes to the same table, cleared on sign-out and when another person signs in. Screens draw them at once and ask the server again straight away (ui/datapage.js `swr`, core/children.js `hydrate`, features/student/today.js); screens the person edits on (attendance, marks, ...) never use them.
- core/api.js shares identical reads that are asked together, and refreshes the access token before a call only when its own expiry says it is over (never at start-up).
- sw.js keeps every file of the app, and any file it did not list, after its first download.
- Measure: `node perf/bench.mjs <app folder>` (Playwright + the app's fake data behind a local HTTPS mock of the Supabase host, Chrome throttled to 400 ms / 1.5 Mbps). Unit test: `node core/cache.test.mjs`.
