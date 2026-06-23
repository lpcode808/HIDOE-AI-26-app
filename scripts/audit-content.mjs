#!/usr/bin/env node

import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { EVENT } from "../data/event.js";

const root = path.resolve(import.meta.dirname, "..");
const normalized = JSON.parse(await readFile(path.join(root, "scraped/official.normalized.json"), "utf8"));
const manifest = JSON.parse(await readFile(path.join(root, "scraped/sched/manifest.json"), "utf8"));
let sourceReview = null;
try {
  sourceReview = JSON.parse(await readFile(path.join(root, "scraped/review.json"), "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const failures = [];
const warnings = [];

function assert(condition, message) {
  if (!condition) failures.push(message);
}

function warn(condition, message) {
  if (condition) warnings.push(message);
}

function sorted(values = []) {
  return [...values].sort((a, b) => a.localeCompare(b));
}

function sameSet(left = [], right = []) {
  return JSON.stringify(sorted(left)) === JSON.stringify(sorted(right));
}

function residueFields(records, fields) {
  const entityPattern = /&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]+);/i;
  return records.flatMap((record) => fields
    .filter((field) => typeof record[field] === "string" && entityPattern.test(record[field]))
    .map((field) => `${record.id}.${field}`));
}

async function captureExists(entry) {
  try {
    await access(path.join(root, "scraped/sched", entry.file));
    return true;
  } catch {
    return false;
  }
}

const captureEntries = [...manifest.core, ...manifest.events, ...manifest.speakers];
const captureChecks = await Promise.all(captureEntries.map(captureExists));
const missingCaptures = captureEntries.filter((_, index) => !captureChecks[index]);

assert(missingCaptures.length === 0, `Missing ${missingCaptures.length} files listed in the source manifest.`);
assert(manifest.events.length === normalized.sessions.length, "Manifest event count does not match normalized sessions.");
assert(manifest.speakers.length === normalized.speakers.length, "Manifest speaker count does not match normalized speakers.");
assert(manifest.counts.events === manifest.events.length, "Manifest event count metadata is stale.");
assert(manifest.counts.speakers === manifest.speakers.length, "Manifest speaker count metadata is stale.");
assert(normalized.meta.sessionCount === normalized.sessions.length, "Normalized session count metadata is stale.");
assert(normalized.meta.speakerCount === normalized.speakers.length, "Normalized speaker count metadata is stale.");
assert(normalized.meta.sourceCapturedAt === manifest.capturedAt, "Normalized capture time does not match the raw-source manifest.");
assert(normalized.meta.sourceUrl === manifest.sourceUrl, "Normalized source URL does not match the raw-source manifest.");
if (normalized.meta.status === "verified") {
  assert(sourceReview?.status === "verified", "Verified normalized data requires scraped/review.json.");
  assert(sourceReview?.sourceCapturedAt === manifest.capturedAt, "The verification marker belongs to a different source capture.");
  assert(normalized.meta.reviewedAt === sourceReview?.reviewedAt, "Normalized review time differs from the verification marker.");
  assert(sourceReview?.checks?.allEventPages === manifest.events.length, "Verification marker does not cover every event page.");
  assert(sourceReview?.checks?.allSpeakerProfiles === manifest.speakers.length, "Verification marker does not cover every speaker profile.");
  assert(sourceReview?.checks?.relationshipIntegrity === true, "Verification marker is missing relationship review.");
  assert(sourceReview?.checks?.encodedEntityScan === true, "Verification marker is missing encoded-entity review.");
}

assert(normalized.event.name === EVENT.name, "Runtime event name differs from normalized official data.");
assert(normalized.event.startDate === EVENT.dateISO, "Runtime event date differs from normalized official data.");
assert(normalized.event.endDate === EVENT.dateISO, "The normalized source is no longer a one-day event.");
assert(normalized.event.timezone === EVENT.timezone, "Runtime timezone differs from normalized official data.");
assert(normalized.event.sourceUrl === EVENT.officialUrl, "Runtime official URL differs from normalized official data.");
assert(
  JSON.stringify(normalized.tracks.map(({ id, label }) => ({ id, label }))) === JSON.stringify(EVENT.tracks),
  "Runtime tracks differ from normalized official categories."
);

const sessionById = new Map(normalized.sessions.map((session) => [session.id, session]));
const speakerById = new Map(normalized.speakers.map((speaker) => [speaker.id, speaker]));
const relationshipMismatches = [];

for (const session of normalized.sessions) {
  for (const speakerId of session.speakerIds) {
    const speaker = speakerById.get(speakerId);
    if (!speaker?.sessionIds.includes(session.id)) {
      relationshipMismatches.push(`Session ${session.id} → speaker ${speakerId} is not reciprocal.`);
    }
  }
}

for (const speaker of normalized.speakers) {
  for (const sessionId of speaker.sessionIds) {
    const session = sessionById.get(sessionId);
    if (!session?.speakerIds.includes(speaker.id)) {
      relationshipMismatches.push(`Speaker ${speaker.id} → session ${sessionId} is not reciprocal.`);
    }
  }
}

assert(relationshipMismatches.length === 0, relationshipMismatches.join(" "));

const sessionResidue = residueFields(normalized.sessions, ["title", "description", "summary", "room"]);
const speakerResidue = residueFields(normalized.speakers, ["name", "role", "organization", "bio"]);
assert(sessionResidue.length === 0, `Encoded HTML entities remain in session fields: ${sessionResidue.join(", ")}`);
assert(speakerResidue.length === 0, `Encoded HTML entities remain in speaker fields: ${speakerResidue.join(", ")}`);

const eventDate = EVENT.dateISO;
const offDateSessions = normalized.sessions.filter((session) => session.startsAt?.slice(0, 10) !== eventDate);
const invalidDurations = normalized.sessions.filter((session) => (
  !session.startsAt || !session.endsAt || Date.parse(session.endsAt) <= Date.parse(session.startsAt)
));
assert(offDateSessions.length === 0, `${offDateSessions.length} sessions fall outside ${eventDate}.`);
assert(invalidDurations.length === 0, `${invalidDurations.length} sessions have missing or invalid time ranges.`);

const offeringsByTitle = new Map();
for (const session of normalized.sessions) {
  const group = offeringsByTitle.get(session.title) ?? [];
  group.push(session);
  offeringsByTitle.set(session.title, group);
}
const repeatedOfferings = [...offeringsByTitle.values()].filter((group) => group.length > 1);
const inconsistentRepeats = repeatedOfferings.filter((group) => group.some((session) => (
  session.description !== group[0].description
  || !sameSet(session.speakerIds, group[0].speakerIds)
  || !sameSet(session.trackIds, group[0].trackIds)
)));
assert(inconsistentRepeats.length === 0, `Repeated offerings differ unexpectedly: ${inconsistentRepeats.map((group) => group[0].title).join("; ")}`);

const missingDescriptions = normalized.sessions.filter((session) => !session.description);
const missingRooms = normalized.sessions.filter((session) => !session.room);
const missingSessionSpeakers = normalized.sessions.filter((session) => session.speakerIds.length === 0);
const missingTracks = normalized.sessions.filter((session) => session.trackIds.length === 0);
const missingBios = normalized.speakers.filter((speaker) => !speaker.bio);
const missingAvatars = normalized.speakers.filter((speaker) => !speaker.avatarUrl);

warn(missingDescriptions.length > 0, `${missingDescriptions.length} agenda items have no description.`);
warn(missingRooms.length > 0, `${missingRooms.length} agenda items have no explicit room.`);
warn(missingSessionSpeakers.length > 0, `${missingSessionSpeakers.length} agenda items have no presenter.`);
warn(missingTracks.length > 0, `${missingTracks.length} agenda items have no category.`);
warn(missingBios.length > 0, `${missingBios.length} presenters have no usable bio.`);
warn(missingAvatars.length > 0, `${missingAvatars.length} presenter has no avatar.`);
warn(repeatedOfferings.length > 0, `${repeatedOfferings.length} session titles are repeated at different times.`);

console.log(`Content audit: ${normalized.sessions.length} agenda items, ${normalized.speakers.length} presenters, ${normalized.tracks.length} categories.`);
for (const warning of warnings) console.log(`- Note: ${warning}`);

if (failures.length) {
  console.error("Content audit failed:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log("Content audit passed.");
