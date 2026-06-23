# Official source captures

The official public source is now available at
`https://hidoeaisummit2026.sched.com`. Raw public snapshots live under
`scraped/sched/`; the canonical transformed result is
`scraped/official.normalized.json`.

Capture protocol:

1. Save the untouched HTML, JSON, or API response here with a dated filename such
   as `official-app-2026-07-01.html` or `official-api-2026-07-01.json`.
2. Record the exact source URL, capture time, request method, and any authentication
   boundary in this file.
3. Never overwrite the only raw copy during extraction.
4. Add a source-specific extractor under `scripts/`.
5. Write the canonical result to `official.normalized.json` according to
   `docs/data-contract.md`.
6. Compare extracted counts to the official surface and document discrepancies.

Do not store credentials, cookies, tokens, attendee exports, or private organizer
data here.

## Capture log

- 2026-06-20 HST (`2026-06-21T08:57:36.623Z`) — Captured the public Sched home
  page, expanded schedule, ICS calendar export, speaker directory, 56 event detail
  pages, and 48 speaker profile pages with `npm run data:fetch`. No login, cookie,
  attendee export, or organizer-only endpoint was used. `npm run data:extract`
  produced 56 sessions, 48 speakers, and 6 published categories in
  `official.normalized.json`. The normalized dataset remains `draft` until event
  configuration is updated and the source counts/content receive a review pass.
- 2026-06-21 07:58 HST — Ran the deep live-source comparison against all 56 event
  pages and 48 presenter profiles. Routes, calendar IDs, event facts, and semantic
  content matched the saved capture. Added `review.json`, decoded eight residual
  biography entities, suppressed two name-only biography fragments, and promoted
  this exact capture to `verified`.
