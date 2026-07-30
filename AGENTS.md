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

## Questions for Justin — `ASK.md`

<!-- ask-convention:v1 · propagated by ~/Coding/_scripts/propagate-ask-convention.sh.
     Edit the script, not this block — a re-run won't overwrite local edits, it just skips. -->

When you hit a decision that is genuinely Justin's to make, and you can't resolve it from this repo,
the request, or a sensible default: append it to `ASK.md` at this repo's root (create the file if it
doesn't exist), then keep going on everything that doesn't depend on the answer.

    - [ ] YYYY-MM-DD · **The question, one sentence, in bold.**
          Context: why it came up. One or two lines.
          Options: (a) the one you'd pick and why (b) the real alternative
          Blocks: what's stalled — or "nothing, I proceeded with (a)"
          Asked-by: <harness>

Append at the bottom. Never delete, reorder, or check your own box. Always draft the options — a
question with no options is homework; a question with two named options and a recommendation is a
fifteen-second decision.

Justin's laptop sweeps every repo's `ASK.md` on a schedule and he answers them in one sitting. The
answer comes back into this same file as a checked item with an `**Answer (date):**` line, so a
later session reads it as settled rather than re-asking.

Ask sparingly — one or two real asks per session is a lot. Routine judgment calls, file moves,
cleanups, and merge conflicts are inside the assignment, not asks. If you could proceed under an
assumption, proceed under it and say which one you took.
