#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";

const BASE_URL = "https://hidoeaisummit2026.sched.com";
const root = path.resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(path.join(root, "scraped/sched/manifest.json"), "utf8"));
const normalized = JSON.parse(await readFile(path.join(root, "scraped/official.normalized.json"), "utf8"));
const deep = process.argv.includes("--deep");
const CONCURRENCY = 6;

function unique(values) {
  return [...new Set(values)];
}

function sorted(values) {
  return [...values].sort((a, b) => a.localeCompare(b));
}

function routesFrom(html, kind) {
  const pattern = new RegExp(`href=["']/?(${kind}/[^"'#?]+)`, "g");
  const routes = unique([...html.matchAll(pattern)].map((match) => `/${match[1]}`));
  if (kind !== "event") return routes;

  const byEventCode = new Map();
  for (const route of routes) {
    const eventCode = route.split("/")[2];
    const previous = byEventCode.get(eventCode);
    if (!previous || route.length > previous.length) byEventCode.set(eventCode, route);
  }
  return [...byEventCode.values()];
}

function icsIds(source) {
  return unique([...source.matchAll(/^UID:(.+)$/gm)].map((match) => match[1].trim()));
}

function jsonLdEvent(html) {
  const blocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const [, source] of blocks) {
    try {
      const parsed = JSON.parse(source);
      const values = Array.isArray(parsed) ? parsed : [parsed];
      const event = values.find((value) => value?.["@type"] === "Event");
      if (event) return event;
    } catch {
      // Ignore unrelated malformed blocks and continue.
    }
  }
  return null;
}

function jsonLd(html, type) {
  const blocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const [, source] of blocks) {
    try {
      const parsed = JSON.parse(source);
      const values = Array.isArray(parsed) ? parsed : [parsed];
      const match = values.find((value) => value?.["@type"] === type);
      if (match) return match;
    } catch {
      // Ignore unrelated malformed blocks and continue.
    }
  }
  return null;
}

function classContents(html, className) {
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return html.match(new RegExp(`<[^>]+class=["'][^"']*\\b${escaped}\\b[^"']*["'][^>]*>([\\s\\S]*?)<\\/[^>]+>`, "i"))?.[1] ?? "";
}

function compact(value = "") {
  return value.replace(/\s+/g, " ").trim();
}

function eventId(html) {
  return html.match(/class=["']name["'][^>]+id=["']([0-9a-f]{32})["']/i)?.[1]
    ?? html.match(/id=["']([0-9a-f]{32})["'][^>]+class=["']name["']/i)?.[1]
    ?? null;
}

function speakerRoutes(html) {
  return sorted(unique([...html.matchAll(/href=["']\/?speaker\/([^"']+)["']/gi)].map((match) => match[1])));
}

function sessionIdsFromSpeaker(html) {
  return sorted(unique([...html.matchAll(/href=["']\/?event\/[^"']+["'][^>]+id=["']([0-9a-f]{32})["']/gi)].map((match) => match[1])));
}

function firstLink(html, className) {
  return classContents(html, className).match(/href=["']([^"']+)["']/i)?.[1] ?? null;
}

function eventFingerprint(html) {
  const structured = jsonLd(html, "Event") ?? {};
  return {
    id: eventId(html),
    name: structured.name ?? null,
    startDate: structured.startDate ?? null,
    endDate: structured.endDate ?? null,
    description: compact(classContents(html, "tip-description")) || compact(structured.description ?? "") || null,
    room: compact(classContents(html, "list-single__location")) || null,
    type: compact(classContents(html, "sched-event-type")) || null,
    speakerRoutes: speakerRoutes(html)
  };
}

function speakerFingerprint(html) {
  const structured = jsonLd(html, "Person") ?? {};
  return {
    name: structured.name ?? (compact(classContents(html, "user-profile__name")) || null),
    role: compact(classContents(html, "user-profile__position")) || structured.jobTitle || null,
    organization: compact(classContents(html, "user-profile__company")) || null,
    bio: compact(classContents(html, "user-profile__about-content")) || null,
    image: structured.image?.url ?? null,
    sessionIds: sessionIdsFromSpeaker(html),
    website: firstLink(html, "user-profile__link")
  };
}

function compareSets(label, captured, live) {
  const capturedSet = new Set(captured);
  const liveSet = new Set(live);
  const added = live.filter((value) => !capturedSet.has(value));
  const removed = captured.filter((value) => !liveSet.has(value));
  if (!added.length && !removed.length) return null;
  return { label, added, removed };
}

async function fetchText(route, accept = "text/html") {
  const response = await fetch(new URL(route, BASE_URL), {
    headers: {
      accept,
      "user-agent": "HIDOE-AI-26 conference guide live-source check/1.0"
    },
    redirect: "follow",
    cache: "no-store"
  });
  if (!response.ok) throw new Error(`${route}: ${response.status} ${response.statusText}`);
  return response.text();
}

async function mapLimited(entries, worker) {
  const results = new Array(entries.length);
  let nextIndex = 0;
  async function run() {
    while (nextIndex < entries.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await worker(entries[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, entries.length) }, run));
  return results;
}

const [homeHtml, scheduleHtml, speakersHtml, calendarSource] = await Promise.all([
  fetchText("/"),
  fetchText("/list/descriptions"),
  fetchText("/directory/speakers"),
  fetchText("/all.ics", "text/calendar")
]);

const liveEventRoutes = routesFrom(scheduleHtml, "event");
const liveSpeakerRoutes = routesFrom(speakersHtml, "speaker");
const liveSessionIds = icsIds(calendarSource);
const capturedEventRoutes = manifest.events.map((entry) => entry.route);
const capturedSpeakerRoutes = manifest.speakers.map((entry) => entry.route);
const capturedSessionIds = normalized.sessions.map((session) => session.id);
const changes = [
  compareSets("event routes", capturedEventRoutes, liveEventRoutes),
  compareSets("speaker routes", capturedSpeakerRoutes, liveSpeakerRoutes),
  compareSets("calendar session IDs", capturedSessionIds, liveSessionIds)
].filter(Boolean);

const liveEvent = jsonLdEvent(homeHtml);
const factChanges = [];
if (!liveEvent) {
  factChanges.push("Live home page no longer exposes Event JSON-LD.");
} else {
  if (liveEvent.name !== normalized.event.name) factChanges.push(`Event name changed to ${liveEvent.name}.`);
  if (liveEvent.startDate !== normalized.event.startDate) factChanges.push(`Start date changed to ${liveEvent.startDate}.`);
  if (liveEvent.endDate !== normalized.event.endDate) factChanges.push(`End date changed to ${liveEvent.endDate}.`);
  const address = liveEvent.location?.address?.streetAddress ?? null;
  if (address !== normalized.event.address) factChanges.push(`Event address changed to ${address}.`);
}

const deepChanges = [];
if (deep) {
  await mapLimited(manifest.events, async (entry) => {
    const [captured, live] = await Promise.all([
      readFile(path.join(root, "scraped/sched", entry.file), "utf8"),
      fetchText(entry.route)
    ]);
    if (JSON.stringify(eventFingerprint(captured)) !== JSON.stringify(eventFingerprint(live))) {
      deepChanges.push(`Event content changed: ${entry.route}`);
    }
  });

  await mapLimited(manifest.speakers, async (entry) => {
    const [captured, live] = await Promise.all([
      readFile(path.join(root, "scraped/sched", entry.file), "utf8"),
      fetchText(entry.route)
    ]);
    if (JSON.stringify(speakerFingerprint(captured)) !== JSON.stringify(speakerFingerprint(live))) {
      deepChanges.push(`Speaker content changed: ${entry.route}`);
    }
  });
}

console.log(`Live Sched check: ${liveEventRoutes.length} events, ${liveSpeakerRoutes.length} speakers, ${liveSessionIds.length} calendar entries.`);

if (changes.length || factChanges.length || deepChanges.length) {
  console.error("The public Sched source has changed since the local capture:");
  for (const change of changes) {
    console.error(`- ${change.label}: +${change.added.length} / -${change.removed.length}`);
    change.added.forEach((value) => console.error(`  + ${value}`));
    change.removed.forEach((value) => console.error(`  - ${value}`));
  }
  factChanges.forEach((message) => console.error(`- ${message}`));
  deepChanges.forEach((message) => console.error(`- ${message}`));
  console.error("Run npm run data:fetch only after deciding to replace the dated raw snapshot.");
  process.exit(1);
}

if (deep) console.log(`Deep comparison passed for ${manifest.events.length} event pages and ${manifest.speakers.length} speaker profiles.`);
console.log(`Live source matches the ${manifest.capturedAt} capture.`);
