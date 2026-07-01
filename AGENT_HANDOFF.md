# Agent handoff

## Current state

Initial greenfield shell completed on 2026-06-20. During the build, the official
public Sched source became available and was captured through the new reproducible
adapter. The runtime now contains 56 agenda items, 48 presenter profiles, and 6
published categories. The normalized dataset is now `verified` against the live
public Sched surface and tied to the exact raw-capture timestamp in
`scraped/review.json`.

Working assumptions:

- one-day attendee guide
- official event name: `AI in Education Summit 2026`
- date: Thursday, July 9, 2026
- venue: Hilton Hawaiian Village (Waikiki), Honolulu
- timezone: `Pacific/Honolulu`
- static hosting, local-first attendee state, no accounts/backend

The official public Sched banner, square icon, and six category colors now anchor
the visual system. Asset provenance is recorded in `assets/brand/README.md`.

## What changed from the lineage

This app was informed by KSEDTECH-2026 and PCATT-Summit-26 without copying either
monolithic `index.html`. The reference findings and evidence live in
`docs/reference-audit.md`.

The new foundation separates:

- semantic shell (`index.html`)
- working visual system (`styles.css`)
- UI/controller logic (`app.js`)
- versioned attendee storage (`storage.js`)
- event facts (`data/event.js`)
- generated sessions and presenters (`data/generated/conference-data.js`)
- raw/normalized source captures (`scraped/`)
- source-independent validation and generation (`scripts/`)

## Implemented behavior

- Agenda / People / My day tabs with click, arrow, Home, and End navigation
- Explicit pending-data and zero-result states
- Session search and multi-track filters
- Presenter search including mapped session titles
- Session details, shareable session hashes, favorites, and private notes
- Quick notes with local autosave
- Versioned JSON export/import round trip
- Offline shell and install manifest
- Reduced-motion behavior, touch sizing, visible focus, and safe-area spacing
- Read-only validation and smoke checks

## 2026-06-21 content verification pass

- Added a read-only live drift check for routes, calendar IDs, and event facts, plus
  a `--deep` mode that compares all 56 event pages and 48 presenter profiles.
- Added a permanent content audit covering raw manifest files, counts, event facts,
  time ranges, category alignment, two-way presenter/session relationships, repeat
  offerings, and encoded-entity residue.
- Expanded Sched entity decoding and converted two name-only biography fragments to
  `null`; five presenters now correctly show no biography rather than weak source
  fragments.
- Added `scraped/review.json`. Verified status applies only while its capture time
  matches the raw manifest; a future fetch automatically returns to `draft`.
- Added `docs/content-audit.md` with the exact checks and remaining source gaps.

## 2026-06-23 release preparation

- Rechecked the current public source in deep mode: all 56 event pages, 48
  presenter profiles, and 56 calendar entries still match the verified capture.
- Integrated official public summit artwork and generated 128px, 180px, 192px,
  and 512px PNG install assets.
- Applied the six published Sched category colors to filters and session chips.
- Set the intended Pages URL, bumped the offline shell to v6, and added a minimal
  `dist/` build that excludes captures, scripts, and internal documentation.
- Added a SHA-pinned GitHub Pages workflow and deployment runbook.
- Initialized a local Git repository after user approval.

## Next pass

1. Re-run `npm run data:check-live -- --deep` before deciding whether a new source
   capture is necessary.
2. After a new capture, update `scraped/review.json` only after the deep check and
   `npm test` pass; the extractor otherwise returns the dataset to `draft`.
3. Re-run `npm run data:extract`, `npm run data:build`, and
   `npm test` whenever the public source changes.

## 2026-06-23 fresh capture pass

- Read the original scraper thread; it contained no source updates beyond the
  initial capture handoff.
- Archived the earlier verified raw capture, then fetched all public Sched pages
  again at `2026-06-23T21:51:16.954Z`.
- Confirmed the same 56 events, 48 speakers, 56 calendar entries, and 6 categories.
- Compared normalized output with the prior verified dataset. Only capture/review
  metadata changed; attendee-facing content is identical.
- Repeated the deep live comparison across every event and presenter page and
  renewed `verified` for this exact capture.
- Made repeat fetches stage a complete snapshot before replacing `scraped/sched/`,
  preventing stale files or a partially written capture after failure.
- Regenerated runtime data and bumped the offline cache to v7.
- Published the public repository at
  `https://github.com/lpcode808/HIDOE-AI-26-app`, enabled Pages with GitHub Actions,
  and verified the live app, banner, manifest, generated data, People route, and a
  session deep link at `https://lpcode808.github.io/HIDOE-AI-26-app/`.

## 2026-06-30 room-assignment refresh

- Captured the current public Sched source at `2026-07-01T08:17:33.014Z`.
- Confirmed the same 56 events, 48 speakers, 56 calendar entries, and 6 categories.
- Integrated newly published room assignments for breakout sessions; only the
  three passing blocks remain without explicit rooms.
- Renewed `verified` after a deep live comparison across all event and presenter
  pages, regenerated runtime data, and bumped the offline cache to v8.

## Risks and gotchas

- `npm run data:build` is supposed to rewrite generated data; `npm test` is not.
- Event and session IDs become persistence keys. Changing them after attendees use
  the app orphans saved items and notes.
- Google Fonts are optional and not available offline until locally hosted.
- The service-worker cache revision is manual.
- The official capture has 49 session descriptions, 53 explicit room labels, 43
  usable presenter bios, and 47 presenter avatars; missing fields remain `null`.
- Nine session titles are deliberate repeat offerings at different times; the audit
  confirms their descriptions, presenters, and categories match.
