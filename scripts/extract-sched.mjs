import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const INPUT_DIR = path.resolve("scraped/sched");
const OUTPUT_FILE = path.resolve("scraped/official.normalized.json");

function decodeHtml(value = "") {
  const named = {
    amp: "&",
    apos: "'",
    bull: "•",
    copy: "©",
    gt: ">",
    larr: "←",
    ldquo: "“",
    lsquo: "‘",
    lt: "<",
    nbsp: " ",
    quot: '"',
    rarr: "→",
    rdquo: "”",
    rsquo: "’",
    trade: "™"
  };
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code) => {
    if (code[0] === "#") {
      const radix = code[1]?.toLowerCase() === "x" ? 16 : 10;
      const digits = radix === 16 ? code.slice(2) : code.slice(1);
      return String.fromCodePoint(Number.parseInt(digits, radix));
    }
    return named[code.toLowerCase()] ?? entity;
  });
}

function cleanBio(value = "") {
  const bio = cleanText(value);
  if (!bio) return null;

  // Sched occasionally puts only a presenter's name in the biography field.
  // Keep real short prose, but suppress name-like fragments with no sentence end.
  const wordCount = bio.split(/\s+/).filter(Boolean).length;
  return wordCount <= 4 && !/[.!?]$/.test(bio) ? null : bio;
}

function cleanText(value = "") {
  return decodeHtml(
    value
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?\s*>/gi, "\n")
      .replace(/<\/p\s*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function classContents(html, className) {
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return html.match(new RegExp(`<[^>]+class=["'][^"']*\\b${escaped}\\b[^"']*["'][^>]*>([\\s\\S]*?)<\\/[^>]+>`, "i"))?.[1] ?? "";
}

function jsonLd(html, type) {
  const blocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const [, source] of blocks) {
    try {
      const value = JSON.parse(source);
      const candidates = Array.isArray(value) ? value : [value];
      const match = candidates.find((candidate) => candidate?.["@type"] === type);
      if (match) return match;
    } catch {
      // Keep inspecting other JSON-LD blocks.
    }
  }
  return null;
}

function slug(value = "") {
  return decodeHtml(value)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "uncategorized";
}

function unfoldIcs(source) {
  return source.replace(/\r?\n[ \t]/g, "");
}

function unescapeIcs(value = "") {
  return value
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\");
}

function icsDate(value) {
  const match = value?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (!match) return null;
  const utc = new Date(`${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}Z`);
  const hawaiiWallTime = new Date(utc.getTime() - 10 * 60 * 60 * 1000);
  return `${hawaiiWallTime.toISOString().slice(0, 19)}-10:00`;
}

function parseIcs(source) {
  const unfolded = unfoldIcs(source);
  return [...unfolded.matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)\r?\nEND:VEVENT/g)].map(([, block]) => {
    const fields = {};
    for (const line of block.split(/\r?\n/)) {
      const separator = line.indexOf(":");
      if (separator < 0) continue;
      const key = line.slice(0, separator).split(";")[0];
      fields[key] = unescapeIcs(line.slice(separator + 1));
    }
    return {
      id: fields.UID,
      title: fields.SUMMARY || null,
      startsAt: icsDate(fields.DTSTART),
      endsAt: icsDate(fields.DTEND),
      description: fields.DESCRIPTION?.trim() || null,
      category: fields.CATEGORIES?.trim() || null,
      location: fields.LOCATION?.trim() || null,
      sourceUrl: fields.URL?.replace(/^http:/, "https:") || null
    };
  });
}

function speakerRoutes(html) {
  return [...new Set([...html.matchAll(/href=["']\/?speaker\/([^"']+)["']/gi)].map((match) => match[1]))];
}

function eventId(html) {
  return html.match(/class=["']name["'][^>]+id=["']([0-9a-f]{32})["']/i)?.[1]
    ?? html.match(/id=["']([0-9a-f]{32})["'][^>]+class=["']name["']/i)?.[1]
    ?? null;
}

function firstLink(html, className) {
  const block = classContents(html, className);
  return decodeHtml(block.match(/href=["']([^"']+)["']/i)?.[1] ?? "") || null;
}

const manifest = JSON.parse(await readFile(path.join(INPUT_DIR, "manifest.json"), "utf8"));
let sourceReview = null;
try {
  sourceReview = JSON.parse(await readFile(path.resolve("scraped/review.json"), "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const verifiedReview = sourceReview?.status === "verified"
  && sourceReview.sourceCapturedAt === manifest.capturedAt
  ? sourceReview
  : null;
const [homeHtml, calendarSource] = await Promise.all([
  readFile(path.join(INPUT_DIR, "index.html"), "utf8"),
  readFile(path.join(INPUT_DIR, "schedule.ics"), "utf8")
]);
const homeEvent = jsonLd(homeHtml, "Event") ?? {};

const speakerRecords = await Promise.all(manifest.speakers.map(async (entry) => {
  const html = await readFile(path.join(INPUT_DIR, entry.file), "utf8");
  const structured = jsonLd(html, "Person") ?? {};
  const routeId = entry.route.split("/").at(-1);
  const image = structured.image?.url ?? html.match(/id=["']myavatar["'][^>]+src=["']([^"']+)/i)?.[1] ?? null;
  const sessionIds = [...new Set([...html.matchAll(/href=["']\/?event\/[^"']+["'][^>]+id=["']([0-9a-f]{32})["']/gi)].map((match) => match[1]))];
  return {
    id: routeId,
    name: structured.name || cleanText(classContents(html, "user-profile__name")) || null,
    role: cleanText(classContents(html, "user-profile__position")) || structured.jobTitle || null,
    organization: cleanText(classContents(html, "user-profile__company")) || null,
    bio: cleanBio(classContents(html, "user-profile__about-content")),
    avatarUrl: image ? new URL(image, manifest.sourceUrl).href : null,
    sessionIds,
    links: firstLink(html, "user-profile__link")
      ? [{ label: "Website", url: firstLink(html, "user-profile__link") }]
      : [],
    sourceUrl: entry.url
  };
}));
const speakerIdSet = new Set(speakerRecords.map((speaker) => speaker.id));

const eventDetails = new Map();
for (const entry of manifest.events) {
  const html = await readFile(path.join(INPUT_DIR, entry.file), "utf8");
  const id = eventId(html);
  if (!id) continue;
  const structured = jsonLd(html, "Event") ?? {};
  const room = cleanText(classContents(html, "list-single__location")) || null;
  const type = cleanText(classContents(html, "sched-event-type")) || null;
  eventDetails.set(id, {
    description: cleanText(classContents(html, "tip-description")).replace(/^See More →$/i, "") || cleanText(structured.description) || null,
    room,
    kind: type,
    speakerIds: speakerRoutes(html).filter((speakerId) => speakerIdSet.has(speakerId)),
    sourceUrl: entry.url
  });
}

const rawSessions = parseIcs(calendarSource);
const trackLabels = [...new Set(rawSessions.map((session) => session.category).filter(Boolean))];
const tracks = trackLabels.map((label) => ({ id: slug(label), label }));
const sessions = rawSessions.map((session, order) => {
  const detail = eventDetails.get(session.id) ?? {};
  return {
    id: session.id,
    order,
    title: session.title,
    kind: detail.kind || "session",
    description: detail.description || session.description,
    summary: null,
    startsAt: session.startsAt,
    endsAt: session.endsAt,
    allDay: false,
    // Sched's calendar export falls back to the street address when no room is set.
    // Only the explicit room field from the detail page is safe to publish as a room.
    room: detail.room || null,
    trackIds: session.category ? [slug(session.category)] : [],
    speakerIds: detail.speakerIds ?? [],
    status: "confirmed",
    sourceUrl: detail.sourceUrl || session.sourceUrl
  };
});

const normalized = {
  meta: {
    schemaVersion: 1,
    status: verifiedReview ? "verified" : "draft",
    source: "Sched",
    sourceUrl: manifest.sourceUrl,
    sourceCapturedAt: manifest.capturedAt,
    generatedAt: new Date().toISOString(),
    reviewedAt: verifiedReview?.reviewedAt ?? null,
    sessionCount: sessions.length,
    speakerCount: speakerRecords.length,
    notes: "Times originate in Sched's UTC calendar export and retain ISO timestamps. Detail pages supply full descriptions, rooms, types, and presenter relationships."
  },
  event: {
    name: cleanText(homeEvent.name) || null,
    startDate: homeEvent.startDate || null,
    endDate: homeEvent.endDate || null,
    timezone: "Pacific/Honolulu",
    address: cleanText(homeEvent.location?.address?.streetAddress) || null,
    sourceUrl: manifest.sourceUrl
  },
  tracks,
  sessions,
  speakers: speakerRecords
};

await writeFile(OUTPUT_FILE, `${JSON.stringify(normalized, null, 2)}\n`);
console.log(`Normalized ${sessions.length} sessions, ${speakerRecords.length} speakers, and ${tracks.length} tracks.`);
