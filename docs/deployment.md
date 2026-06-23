# Deployment runbook

## Public target

- Repository: `lpcode808/HIDOE-AI-26-app`
- Site: <https://lpcode808.github.io/HIDOE-AI-26-app/>
- Branch: `main`
- Pages source: GitHub Actions

Initial publication completed 2026-06-23. Workflow run `28059688918` deployed
commit `2bb6318` successfully after Pages was enabled. The live page, official
banner, manifest, generated dataset, People route, and a session deep link all
passed HTTP/browser checks.

## Release artifact

Run `npm run build`. `scripts/build-pages.mjs` recreates `dist/` from an explicit
allowlist of attendee-facing files. This keeps raw Sched captures, source adapters,
review records, and internal documentation out of the deployed artifact.

Run `npm test` before publishing. If a cached runtime asset changes, increment
`CACHE_NAME` in `sw.js` so installed copies activate the new shell.

## GitHub Pages

`.github/workflows/deploy-pages.yml` runs on pushes to `main` and manual dispatch.
Its third-party actions are pinned to immutable commit SHAs with release tags noted
in comments. The workflow builds `dist/`, uploads that directory, and deploys it to
the `github-pages` environment.

For a first publication:

1. Authenticate the intended account: `gh auth login -h github.com`.
2. Create the public repository and push `main`.
3. In repository Settings → Pages, choose **GitHub Actions** as the source if it is
   not selected automatically.
4. Confirm the Pages workflow succeeds.
5. Open the public URL and check Agenda, People, My day, session saving, and an
   offline reload.

## Rollback

Revert the bad release on `main` and push the revert. The Pages workflow will
replace the artifact. Do not force-push. If the runtime shape changed, bump the
service-worker cache name again so existing attendees receive the rollback.
