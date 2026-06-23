import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE_URL = "https://hidoeaisummit2026.sched.com";
const SCRAPED_DIR = path.resolve("scraped");
const OUTPUT_DIR = path.join(SCRAPED_DIR, "sched");
const STAGING_DIR = path.join(SCRAPED_DIR, ".sched-next");
const BACKUP_DIR = path.join(SCRAPED_DIR, ".sched-previous");
const USER_AGENT = "HIDOE-AI-26 conference guide source capture/1.0";
const CONCURRENCY = 6;

const CORE_PAGES = [
  { key: "home", route: "/", file: "index.html" },
  { key: "schedule", route: "/list/descriptions", file: "schedule.html" },
  { key: "speakers", route: "/directory/speakers", file: "speakers.html" },
  { key: "calendar", route: "/all.ics", file: "schedule.ics" }
];

function unique(values) {
  return [...new Set(values)];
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

function safeName(route) {
  return route
    .replace(/^\//, "")
    .replaceAll("/", "--")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-");
}

async function fetchText(url, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml,text/calendar;q=0.9,*/*;q=0.8" },
        redirect: "follow"
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, attempt * 750));
    }
  }
  throw lastError;
}

async function capture(entry) {
  const url = new URL(entry.route, BASE_URL).href;
  const body = await fetchText(url);
  const destination = path.join(STAGING_DIR, entry.file);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, body);
  return { ...entry, url, bytes: Buffer.byteLength(body) };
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

await rm(STAGING_DIR, { recursive: true, force: true });
await mkdir(STAGING_DIR, { recursive: true });
const capturedAt = new Date().toISOString();
const core = await mapLimited(CORE_PAGES, capture);
const scheduleHtml = await fetchText(new URL("/list/descriptions", BASE_URL));
const speakerDirectoryHtml = await fetchText(new URL("/directory/speakers", BASE_URL));

const eventEntries = routesFrom(scheduleHtml, "event").map((route) => ({
  route,
  file: `events/${safeName(route)}.html`
}));
const speakerEntries = routesFrom(speakerDirectoryHtml, "speaker").map((route) => ({
  route,
  file: `speaker-profiles/${safeName(route)}.html`
}));

const events = await mapLimited(eventEntries, capture);
const speakers = await mapLimited(speakerEntries, capture);
const manifest = {
  schemaVersion: 1,
  source: "Sched",
  sourceUrl: BASE_URL,
  capturedAt,
  counts: { events: events.length, speakers: speakers.length },
  core,
  events,
  speakers
};

await writeFile(path.join(STAGING_DIR, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

await rm(BACKUP_DIR, { recursive: true, force: true });
let previousCaptureMoved = false;
try {
  await rename(OUTPUT_DIR, BACKUP_DIR);
  previousCaptureMoved = true;
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

try {
  await rename(STAGING_DIR, OUTPUT_DIR);
} catch (error) {
  if (previousCaptureMoved) await rename(BACKUP_DIR, OUTPUT_DIR);
  throw error;
}

await rm(BACKUP_DIR, { recursive: true, force: true });
console.log(`Captured ${events.length} events and ${speakers.length} speaker profiles from ${BASE_URL}`);
