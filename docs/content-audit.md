# Official content audit

Reviewed again 2026-06-23 at 11:51 HST against
`https://hidoeaisummit2026.sched.com`.

## Verification performed

- Matched 56 live event routes to the captured event pages.
- Matched 48 live presenter routes to the captured profiles.
- Matched all 56 live calendar IDs to stable normalized session IDs.
- Confirmed event name, July 9 date, and 2005 Kālia Road address.
- Compared the attendee-facing fields on all 56 live event pages and all 48 live
  presenter profiles with the saved snapshot.
- Checked every session ↔ presenter relationship in both directions.
- Confirmed all agenda timestamps fall on the one event day and have valid ranges.
- Confirmed nine repeated titles are intentional repeat offerings: description,
  presenter set, and category match across their time slots.
- Scanned normalized and generated text for residual HTML entities and encoding
  damage.

Commands:

```sh
npm run data:check-live -- --deep
npm run data:extract
npm run data:build
npm test
```

The review marker at `scraped/review.json` applies only to capture
`2026-06-23T21:51:16.954Z`. The extractor ignores it after any new capture timestamp,
returning the dataset to `draft` until review is repeated.

The 2026-06-23 normalized result differs from the prior verified capture only in
capture/review metadata. Session, presenter, track, room, description, and event
facts are unchanged. The earlier raw capture is preserved at
`scraped/archive/sched-2026-06-21T085736Z.tar.gz`.

## Explicit official-source gaps

- 7 agenda items have no description: registration, welcome, lunch, three passing
  blocks, and the closing treat.
- 48 agenda items have no explicit room. Only Sched's real room fields are used;
  its street-address fallback is not treated as a room.
- 3 passing blocks have no presenter.
- 7 logistical/program blocks have no category.
- 5 presenters have no usable biography.
- 1 presenter has no avatar.

These remain absent in the app. No room, biography, presenter, or category was
inferred.

## Extraction cleanup

Eight biographies contained literal named HTML entities after the first extraction.
The extractor now decodes the entity set present in the Sched source, including
curly quotes and the trademark symbol. Two biography fields contained only the
presenter's name; those are now normalized to `null` so the People view does not
present a name fragment as biography copy.
