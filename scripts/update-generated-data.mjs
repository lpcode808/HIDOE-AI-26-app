#!/usr/bin/env node

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const sourcePath = resolve(root, "scraped/official.normalized.json");
const outputPath = resolve(root, "data/generated/conference-data.js");

if (!existsSync(sourcePath)) {
  console.error("Missing scraped/official.normalized.json. Capture and normalize the official source before building data.");
  process.exit(1);
}

const source = JSON.parse(readFileSync(sourcePath, "utf8"));
if (!source.meta || !Array.isArray(source.sessions) || !Array.isArray(source.speakers)) {
  console.error("Normalized source must contain meta, sessions[], and speakers[]. See docs/data-contract.md.");
  process.exit(1);
}

const meta = {
  schemaVersion: 1,
  status: source.meta.status,
  sourceUrl: source.meta.sourceUrl,
  sourceCapturedAt: source.meta.sourceCapturedAt,
  generatedAt: new Date().toISOString(),
  reviewedAt: source.meta.reviewedAt || null,
  sessionCount: source.sessions.length,
  speakerCount: source.speakers.length,
  notes: source.meta.notes || null
};

const output = `// Generated from scraped/official.normalized.json. Do not edit by hand.\n\nexport const DATASET_META = Object.freeze(${JSON.stringify(meta, null, 2)});\n\nexport const SESSIONS = Object.freeze(${JSON.stringify(source.sessions, null, 2)});\n\nexport const SPEAKERS = Object.freeze(${JSON.stringify(source.speakers, null, 2)});\n`;

writeFileSync(outputPath, output);
console.log(`Generated ${source.sessions.length} sessions and ${source.speakers.length} speakers.`);
