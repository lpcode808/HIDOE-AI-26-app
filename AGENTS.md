# HIDOE AI 26 conference guide

Read the portfolio-level `/Users/justinlai/Coding/AGENTS.md` and
`/Users/justinlai/Coding/CLAUDE.md` before changing this project.

## Product boundary

- This is a one-day, mobile-first, static conference guide.
- The official public Sched source is captured under `scraped/sched/` and promoted
  as a capture-bound `verified` runtime dataset. Keep missing fields `null` or visibly pending.
  Never invent times, rooms, presenters, tracks, bios, URLs, or event logistics.
- `data/event.js` is the hand-maintained event configuration.
- `data/generated/conference-data.js` is generated content. Do not edit it by
  hand after an official source adapter exists.
- Raw official snapshots belong in `scraped/`; transformed source data belongs
  in `scraped/official.normalized.json`.
- Source-specific extraction belongs in a new `scripts/extract-*.mjs` adapter.

## App rules

- Keep the runtime dependency-free unless a real requirement justifies a change.
- Preserve keyboard tab behavior, 44px touch targets, reduced-motion handling,
  explicit empty states, local-only storage disclosure, and offline shell support.
- Keep event facts in data files rather than scattering them through HTML/CSS/JS.
- Run `npm test` after UI or data changes. Browser-check both mobile and desktop
  for substantive visual work.
- Do not make `npm test` rewrite generated data. Data generation is the separate
  `npm run data:build` step.
- `scraped/review.json` applies only while its `sourceCapturedAt` matches the raw
  manifest. A fresh capture must fall back to `draft` until the live deep check and
  content audit pass again.

## Deployment

Run `npm run build` to create the allowlisted static artifact in `dist/`. The Pages
workflow publishes that directory so raw captures, adapters, and internal docs are
not public. Update the service-worker cache version whenever a deploy changes cached
assets.
