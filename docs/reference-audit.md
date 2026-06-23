# Reference app audit

Reviewed on 2026-06-20:

- `/Users/justinlai/Coding/KSEDTECH-2026`
- `/Users/justinlai/Coding/PCATT-Summit-26`

Both descend from the same East Meets West conference-guide shell. They validate
the static, local-first product model, but they also show where repeated forking
stopped scaling.

## What the new app keeps

- Framework-free static deployment
- Mobile-first sticky navigation and safe-area handling
- Searchable agenda and presenter directory
- Multi-track session filtering
- Session favorites collected into a personal view
- Private device-local notes with clear storage disclosure
- Backup export/import
- Speaker ↔ session navigation
- Same-origin offline app shell
- Raw source capture, normalized data, and count checks
- Placeholder suppression and explicit empty results
- 44px controls, visible focus, roving tab keyboard behavior, and reduced motion

## What it removes or changes

- No 5,900–6,600-line single-file app. Shell, styles, behavior, storage, event
  config, and generated data are separate.
- No global conference-name search/replace in generator scripts.
- No embedded session or speaker arrays inside `index.html`.
- No duplicate skeleton export or orphaned marketing-site assets.
- No source-specific parser in the app runtime.
- No speaker-string splitting to create presenter records.
- No `"TBD"` strings inside canonical optional fields.
- No remote QR-image dependency.
- No empty research or `subItems` feature scaffolds.
- No test command that rewrites app data as a side effect.
- Session favorites take precedence over speaker stars in the initial product.

## Evidence from KSEDTECH

The current root app is roughly 6,642 lines / 256 KB with 72 schedule rows and 62
speakers. Its evolved strengths include multi-strand records, session picks, reduced
motion, local notes, and a strict 55-row source count. Its root `styles.css` and
`script.js` are dead marketing remnants; `conference-skeleton-export/` is a
divergent duplicate; its update script still targets that duplicate; and its old
smoke test fails 17 assertions against the promoted app. The README also describes
the prior surface.

The useful donors are the interaction model, `scripts/extract-sessions.mjs` count
check, `scrape-notes.md` provenance habit, usability assessment, and service-worker
strategy—not the root repo layout.

## Evidence from PCATT

PCATT cleaned the deploy surface and has a passing extraction → generation → smoke
pipeline over 36 agenda blocks. Its 5,924-line / 208 KB `index.html` includes strong
empty results, placeholder suppression, dialog focus behavior, manifest support,
and complete notes backup features. Its extractor is tightly coupled to Elementor
markup and hand overrides, and its updater still rewrites inherited KSEDTECH strings.
Its test command mutates production data.

PCATT also claims session starring in the README while its interface stars speakers.
Speaker affiliations are split across extracted strings and a hand-authored map.

## Shared bug fixed here

Both predecessors export normalized note records without an `id` field, then require
an `id` during import validation. Their own JSON backup can therefore be rejected.
This project exports one event-scoped envelope and imports it through the same
storage normalizer. `scripts/storage-roundtrip.mjs` guards that contract.

## Architecture decision

PCATT is the cleaner behavioral reference; KSEDTECH contributes multi-track/session
favorite/reduced-motion lessons. The new implementation keeps vanilla static hosting
but starts from a canonical data schema and a modular source boundary.
