#!/usr/bin/env node

import assert from "node:assert/strict";
import { createConferenceStore } from "../storage.js";

const firstStore = createConferenceStore("storage_roundtrip_test");
firstStore.toggleSavedSession("session-1");
firstStore.saveSessionNote("session-1", "Ask about classroom examples.");
firstStore.saveQuickNotes("Follow up next week.");

const exported = firstStore.read();
const secondStore = createConferenceStore("storage_roundtrip_import_test");
secondStore.replace(exported);

assert.deepEqual(secondStore.read().savedSessionIds, ["session-1"]);
assert.equal(secondStore.read().sessionNotes["session-1"], "Ask about classroom examples.");
assert.equal(secondStore.read().quickNotes, "Follow up next week.");
assert.equal(secondStore.read().version, 1);

console.log("Storage export/import round-trip passed.");
