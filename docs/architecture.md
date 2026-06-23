# Architecture

## Product boundary

This project is a small attendee tool, not a conference marketing site or a CMS.
It needs to work on a phone, tolerate weak venue Wi-Fi, and make saved sessions and
notes useful without an account. A static PWA remains the right size for that job.

The app is one day by design. Multi-day grouping and untimed catalog/timed agenda
merging from the predecessor apps are intentionally absent until a verified source
requires them.

## Runtime layers

```text
index.html
  └─ app.js
       ├─ data/event.js
       ├─ data/generated/conference-data.js
       └─ storage.js → localStorage (or in-memory fallback)

sw.js → caches the shell and both data modules
```

- `index.html` owns semantic structure, tab relationships, empty-state containers,
  and PWA metadata.
- `styles.css` owns working design tokens, layout, interaction states, focus,
  responsive behavior, safe areas, and reduced motion.
- `app.js` owns rendering and event delegation. It contains no conference facts.
- `storage.js` owns one versioned, event-prefixed persistence envelope.
- `data/event.js` owns stable event configuration and confirmed track labels.
- `data/generated/conference-data.js` owns generated conference records.

The data files are ES modules rather than runtime-fetched JSON. That keeps the app
usable on static hosts and direct local servers without adding an asynchronous
loading layer. The source of truth remains normalized JSON under `scraped/`; the
generated module is a deploy artifact.

## State

Transient UI state stays in memory:

- active tab
- agenda and people searches
- selected track
- expanded session and presenter IDs

Attendee state uses one local envelope:

```json
{
  "version": 1,
  "savedSessionIds": [],
  "sessionNotes": {},
  "quickNotes": "",
  "updatedAt": null
}
```

The storage key is `hidoe_ai_26_guide_v1`. Import uses the same `replace()`
normalizer used for writes. This specifically avoids a shared KSEDTECH/PCATT bug
where the apps exported one record shape and validated a different record shape on
import.

## Navigation and links

Tabs use hashes: `#agenda`, `#people`, and `#my-day`. A specific agenda record can
be shared as `#session=<stable-id>`. Tab buttons implement roving `tabindex` plus
Left/Right/Home/End navigation.

## Data pipeline

```text
official app/page/response
  → untouched dated file in scraped/
  → source-specific extractor
  → scraped/official.normalized.json
  → scripts/update-generated-data.mjs
  → data/generated/conference-data.js
  → scripts/validate-data.mjs
```

Source parsing never belongs in `app.js`. Stable official/source IDs should be
preserved. Title-derived slugs are a last resort because changing a title would
orphan attendee favorites and notes.

## Offline boundary

The service worker caches only same-origin app assets. Google Fonts are optional
enhancement requests and fall back when offline. No remote QR service is used;
sharing relies on Web Share or copying the current URL.

The cache revision is currently manual. Update `CACHE_NAME` whenever a deployment
changes cached files. A content-derived revision can be added if deployments become
frequent.
