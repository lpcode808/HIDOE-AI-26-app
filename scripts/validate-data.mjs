#!/usr/bin/env node

import { EVENT } from "../data/event.js";
import { DATASET_META, SESSIONS, SPEAKERS } from "../data/generated/conference-data.js";

const failures = [];
const sessionIds = new Set();
const speakerIds = new Set();
const trackIds = new Set();

function assert(condition, message) {
  if (!condition) failures.push(message);
}

function hasPlaceholder(value) {
  if (typeof value !== "string") return false;
  return /^(tbd|tba|tbc|unknown|description tbd)\.?$/i.test(value.trim());
}

function validUrl(value) {
  if (value === null) return true;
  try {
    const parsed = new URL(value);
    return ["http:", "https:"].includes(parsed.protocol);
  } catch {
    return false;
  }
}

assert(EVENT.id === "hidoe-ai-26", "Event id must stay stable for attendee storage.");
assert(typeof EVENT.name === "string" && EVENT.name.length > 0, "Event name is required.");
assert(EVENT.timezone === "Pacific/Honolulu", "Event timezone must be Pacific/Honolulu.");
assert(Array.isArray(EVENT.tracks), "Event tracks must be an array.");
assert(validUrl(EVENT.officialUrl), "Event officialUrl must be null or an HTTP(S) URL.");
assert(validUrl(EVENT.appUrl), "Event appUrl must be null or an HTTP(S) URL.");

for (const track of EVENT.tracks) {
  assert(typeof track.id === "string" && track.id.length > 0, "Every track needs an id.");
  assert(!trackIds.has(track.id), `Duplicate track id: ${track.id}`);
  assert(typeof track.label === "string" && track.label.length > 0, `Track ${track.id} needs a label.`);
  trackIds.add(track.id);
}

assert(DATASET_META.schemaVersion === 1, "Dataset schemaVersion must be 1.");
assert(["placeholder", "draft", "verified"].includes(DATASET_META.status), "Dataset status is invalid.");
assert(validUrl(DATASET_META.sourceUrl), "Dataset sourceUrl must be null or an HTTP(S) URL.");
assert(DATASET_META.sessionCount === SESSIONS.length, "Dataset sessionCount does not match SESSIONS.");
assert(DATASET_META.speakerCount === SPEAKERS.length, "Dataset speakerCount does not match SPEAKERS.");
assert(EVENT.dataStatus.state === DATASET_META.status, "Visible data status does not match the generated dataset status.");

for (const session of SESSIONS) {
  assert(typeof session.id === "string" && session.id.length > 0, "Every session needs an id.");
  assert(!sessionIds.has(session.id), `Duplicate session id: ${session.id}`);
  assert(typeof session.title === "string" && session.title.trim().length > 0, `Session ${session.id} needs a title.`);
  assert(!hasPlaceholder(session.title), `Session ${session.id} uses a placeholder title; use null in optional fields instead.`);
  assert(["tbd", "tentative", "confirmed"].includes(session.status), `Session ${session.id} has an invalid status.`);
  assert(Array.isArray(session.trackIds), `Session ${session.id} trackIds must be an array.`);
  assert(Array.isArray(session.speakerIds), `Session ${session.id} speakerIds must be an array.`);
  assert(Number.isFinite(session.order), `Session ${session.id} needs a numeric order.`);
  assert(validUrl(session.sourceUrl), `Session ${session.id} sourceUrl must be null or an HTTP(S) URL.`);
  assert(!hasPlaceholder(session.description), `Session ${session.id} description must use null instead of placeholder text.`);

  if (session.startsAt !== null) {
    assert(!Number.isNaN(Date.parse(session.startsAt)), `Session ${session.id} startsAt is not a valid ISO timestamp.`);
  }
  if (session.endsAt !== null) {
    assert(!Number.isNaN(Date.parse(session.endsAt)), `Session ${session.id} endsAt is not a valid ISO timestamp.`);
  }
  if (session.startsAt && session.endsAt) {
    assert(Date.parse(session.endsAt) > Date.parse(session.startsAt), `Session ${session.id} must end after it starts.`);
  }

  sessionIds.add(session.id);
}

for (const speaker of SPEAKERS) {
  assert(typeof speaker.id === "string" && speaker.id.length > 0, "Every speaker needs an id.");
  assert(!speakerIds.has(speaker.id), `Duplicate speaker id: ${speaker.id}`);
  assert(typeof speaker.name === "string" && speaker.name.trim().length > 0, `Speaker ${speaker.id} needs a name.`);
  assert(!hasPlaceholder(speaker.name), `Speaker ${speaker.id} uses a placeholder name.`);
  assert(Array.isArray(speaker.sessionIds), `Speaker ${speaker.id} sessionIds must be an array.`);
  assert(Array.isArray(speaker.links), `Speaker ${speaker.id} links must be an array.`);
  assert(!hasPlaceholder(speaker.organization), `Speaker ${speaker.id} organization must use null instead of placeholder text.`);
  assert(validUrl(speaker.sourceUrl), `Speaker ${speaker.id} sourceUrl must be null or an HTTP(S) URL.`);
  assert(validUrl(speaker.avatarUrl), `Speaker ${speaker.id} avatarUrl must be null or an HTTP(S) URL.`);
  for (const link of speaker.links) {
    assert(typeof link.label === "string" && link.label.trim().length > 0, `Speaker ${speaker.id} has a link without a label.`);
    assert(validUrl(link.url) && link.url !== null, `Speaker ${speaker.id} has an invalid link URL.`);
  }
  speakerIds.add(speaker.id);
}

for (const session of SESSIONS) {
  for (const trackId of session.trackIds) {
    assert(trackIds.has(trackId), `Session ${session.id} references missing track ${trackId}.`);
  }
  for (const speakerId of session.speakerIds) {
    assert(speakerIds.has(speakerId), `Session ${session.id} references missing speaker ${speakerId}.`);
  }
}

for (const speaker of SPEAKERS) {
  for (const sessionId of speaker.sessionIds) {
    assert(sessionIds.has(sessionId), `Speaker ${speaker.id} references missing session ${sessionId}.`);
  }
}

const orderedSessions = [...SESSIONS].sort((a, b) => a.order - b.order);
assert(orderedSessions.every((session, index) => session.id === SESSIONS[index]?.id), "Sessions must already be sorted by order.");

if (DATASET_META.status === "placeholder") {
  assert(SESSIONS.length === 0 && SPEAKERS.length === 0, "Placeholder datasets must stay empty.");
  assert(DATASET_META.sourceUrl === null, "Placeholder datasets cannot claim a source URL.");
}

if (failures.length) {
  console.error("Data validation failed:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log(`Data validation passed (${SESSIONS.length} sessions, ${SPEAKERS.length} speakers).`);
