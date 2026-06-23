# Canonical conference data contract

Internal data uses `null` for missing optional facts. Never encode `"TBD"`,
`"TBA"`, `"Unknown"`, or invented copy as data. The UI either suppresses a missing
field or uses one deliberate pending-state label.

## Normalized source envelope

`scraped/official.normalized.json` must contain:

```json
{
  "meta": {
    "status": "draft",
    "sourceUrl": "https://example.gov/official-app",
    "sourceCapturedAt": "2026-07-01T18:30:00.000Z",
    "reviewedAt": null,
    "notes": "Captured from [TK: official surface]."
  },
  "sessions": [],
  "speakers": []
}
```

Allowed dataset states are `placeholder`, `draft`, and `verified`. A source capture
time describes when the raw response was saved, not when an extractor was rerun.
Verified datasets require `scraped/review.json` with the same `sourceCapturedAt`;
`reviewedAt` records when that exact capture passed review.

## Session

```json
{
  "id": "stable-source-id",
  "kind": "breakout",
  "title": "Verified official title",
  "description": null,
  "summary": null,
  "startsAt": "2026-09-18T09:00:00-10:00",
  "endsAt": "2026-09-18T09:45:00-10:00",
  "allDay": false,
  "order": 10,
  "room": null,
  "trackIds": ["track-id"],
  "speakerIds": ["speaker-source-id"],
  "status": "tentative",
  "sourceUrl": "https://example.gov/official-app/session/stable-source-id"
}
```

Rules:

- `id`, `title`, `kind`, numeric `order`, `trackIds`, `speakerIds`, and `status`
  are required.
- `status` is `tbd`, `tentative`, or `confirmed`.
- Timestamps are ISO 8601 and include the Hawaiʻi offset (`-10:00`) when known.
- `endsAt`, `room`, description, and source URL may be `null`.
- Use `trackIds[]`; a session may belong to more than one track.
- Use speaker IDs, not comma-separated presenter strings.
- Logistics blocks such as registration, meals, breaks, and closing remarks are
  sessions with an appropriate `kind`; they may have no speakers or track.
- Preserve source order through `order`; array order must already match it.

## Speaker

```json
{
  "id": "speaker-source-id",
  "name": "Verified official name",
  "role": null,
  "organization": null,
  "bio": null,
  "sessionIds": ["stable-source-id"],
  "links": [],
  "sourceUrl": null
}
```

Rules:

- `id`, `name`, `sessionIds`, and `links` are required.
- Do not infer organizations from email domains or conference context.
- Session ↔ speaker references must both resolve.
- Official profile IDs are preferred to name slugs.
- A link item, when supplied, has `{ "label": "…", "url": "https://…" }`.

## Event configuration and tracks

`data/event.js` is hand maintained because event-level facts change less often and
also control UI labels and local storage. Confirm these fields before launch:

- official name and short name
- date and timezone
- venue and locality
- official source URL and deployed app URL
- official track IDs and labels
- data-status message

Track records use `{ "id": "stable-id", "label": "Official label" }`. Track IDs
must be unique and referenced by at least one session once the dataset is verified.

## Validation boundaries

`npm test` checks:

- unique IDs
- referential integrity
- valid URLs
- ISO timestamps and end-after-start
- source-count metadata
- ordered sessions
- no placeholder strings in canonical optional fields
- honest empty placeholder state

Any deliberate discrepancy from the official source count belongs in the normalized
metadata notes and `AGENT_HANDOFF.md`.
