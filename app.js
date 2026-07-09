import { EVENT } from "./data/event.js";
import { DATASET_META, SESSIONS, SPEAKERS } from "./data/generated/conference-data.js";
import { createConferenceStore } from "./storage.js";

const store = createConferenceStore(EVENT.storagePrefix);
const state = {
  activeTab: "agenda",
  agendaQuery: "",
  peopleQuery: "",
  trackId: "all",
  expandedSessionIds: new Set(),
  expandedSpeakerIds: new Set()
};

const elements = {
  eventEyebrow: document.querySelector("#eventEyebrow"),
  eventName: document.querySelector("#eventName"),
  eventDescription: document.querySelector("#eventDescription"),
  eventDate: document.querySelector("#eventDate"),
  eventPlace: document.querySelector("#eventPlace"),
  dataStatusLabel: document.querySelector("#dataStatusLabel"),
  dataStatusMessage: document.querySelector("#dataStatusMessage"),
  dataNotice: document.querySelector("#dataNotice"),
  dataNoticeStamp: document.querySelector("#dataNoticeStamp"),
  datasetSummary: document.querySelector("#datasetSummary"),
  officialLink: document.querySelector("#officialLink"),
  footerEventName: document.querySelector("#footerEventName"),
  footerSource: document.querySelector("#footerSource"),
  agendaSearch: document.querySelector("#agendaSearch"),
  peopleSearch: document.querySelector("#peopleSearch"),
  trackFilters: document.querySelector("#trackFilters"),
  agendaList: document.querySelector("#agendaList"),
  peopleList: document.querySelector("#peopleList"),
  agendaCount: document.querySelector("#agendaCount"),
  peopleCount: document.querySelector("#peopleCount"),
  savedCount: document.querySelector("#savedCount"),
  savedSummary: document.querySelector("#savedSummary"),
  savedSessions: document.querySelector("#savedSessions"),
  quickNotes: document.querySelector("#quickNotes"),
  quickNotesStatus: document.querySelector("#quickNotesStatus"),
  exportButton: document.querySelector("#exportButton"),
  importButton: document.querySelector("#importButton"),
  importFile: document.querySelector("#importFile"),
  shareButton: document.querySelector("#shareButton"),
  toast: document.querySelector("#toast")
};

const sessionById = new Map(SESSIONS.map((session) => [session.id, session]));
const speakerById = new Map(SPEAKERS.map((speaker) => [speaker.id, speaker]));
const trackById = new Map(EVENT.tracks.map((track) => [track.id, track]));

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function meaningful(value) {
  if (value === null || value === undefined) return false;
  const normalized = String(value).trim().toLowerCase().replace(/[.]+$/, "");
  return normalized !== "" && !["tbd", "tba", "tbc", "unknown", "description tbd"].includes(normalized);
}

function initials(name) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.match(/\p{L}/u)?.[0])
    .filter(Boolean);
  return (letters.length > 1 ? [letters[0], letters.at(-1)] : letters)
    .filter(Boolean)
    .join("")
    .toUpperCase();
}

function sessionKindLabel(session) {
  if ((session.trackIds || []).includes("keynote")) return "Keynote";
  if (/^registration\b/i.test(session.title)) return "Registration";
  if (/^lunch$/i.test(session.title)) return "Meal";
  if (/^passing to session/i.test(session.title)) return "Transition";
  if (/^(opening|thank you)/i.test(session.title)) return "Program";
  return meaningful(session.kind) ? session.kind : "Session";
}

function dateTimeFormatter(options) {
  return new Intl.DateTimeFormat("en-US", { timeZone: EVENT.timezone, ...options });
}

function sessionTime(session) {
  if (!session.startsAt) return "Time pending";
  const start = new Date(session.startsAt);
  if (Number.isNaN(start.getTime())) return "Time pending";

  const formatter = dateTimeFormatter({ hour: "numeric", minute: "2-digit" });
  if (!session.endsAt) return formatter.format(start);

  const end = new Date(session.endsAt);
  if (Number.isNaN(end.getTime())) return formatter.format(start);
  return `${formatter.format(start)}–${formatter.format(end)}`;
}

function sessionSpeakerNames(session) {
  return (session.speakerIds || [])
    .map((id) => speakerById.get(id)?.name)
    .filter(Boolean);
}

function sessionTrackNames(session) {
  return (session.trackIds || [])
    .map((id) => trackById.get(id)?.label)
    .filter(Boolean);
}

function sessionSearchText(session) {
  return [
    session.title,
    session.description,
    session.summary,
    session.room,
    session.kind,
    ...sessionSpeakerNames(session),
    ...sessionTrackNames(session)
  ].filter(Boolean).join(" ").toLowerCase();
}

function emptyState(mark, title, copy) {
  return `
    <div class="empty-state">
      <span class="empty-state-mark" aria-hidden="true">${escapeHtml(mark)}</span>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(copy)}</p>
    </div>
  `;
}

function hydrateEvent() {
  document.title = `${EVENT.name} — Unofficial Conference Guide`;
  elements.eventEyebrow.textContent = EVENT.eyebrow;
  elements.eventName.textContent = EVENT.name;
  elements.eventDescription.textContent = EVENT.description;
  elements.eventDate.textContent = EVENT.dateLabel || "Date to be announced";
  elements.eventPlace.textContent = [EVENT.venue, EVENT.locality].filter(Boolean).join(" · ") || "Venue to be announced";
  elements.dataStatusLabel.textContent = EVENT.dataStatus.label;
  elements.dataStatusMessage.textContent = EVENT.dataStatus.message;
  elements.dataNotice.dataset.status = EVENT.dataStatus.state;
  elements.dataNoticeStamp.textContent = EVENT.dataStatus.state.toUpperCase();
  elements.footerEventName.textContent = EVENT.name;

  if (EVENT.officialUrl) {
    elements.officialLink.href = EVENT.officialUrl;
    elements.officialLink.hidden = false;
  }

  if (DATASET_META.status === "placeholder") {
    elements.datasetSummary.textContent = "Awaiting official source";
    elements.footerSource.textContent = "No official source has been imported yet.";
  } else {
    const itemLabel = `${DATASET_META.sessionCount} agenda item${DATASET_META.sessionCount === 1 ? "" : "s"}`;
    elements.datasetSummary.textContent = itemLabel;
    elements.footerSource.textContent = DATASET_META.sourceCapturedAt
      ? `Source captured ${dateTimeFormatter({ dateStyle: "medium" }).format(new Date(DATASET_META.sourceCapturedAt))}.`
      : "Official conference data imported; source capture time not recorded.";
  }
}

function renderTrackFilters() {
  const counts = new Map(EVENT.tracks.map((track) => [track.id, 0]));
  SESSIONS.forEach((session) => {
    (session.trackIds || []).forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
  });

  if (!EVENT.tracks.length || !SESSIONS.length) {
    elements.trackFilters.innerHTML = "";
    elements.trackFilters.hidden = true;
    return;
  }

  elements.trackFilters.hidden = false;
  const allButton = `<button class="filter-button" type="button" data-track-id="all" aria-pressed="${state.trackId === "all"}">All <span>${SESSIONS.length}</span></button>`;
  const trackButtons = EVENT.tracks.map((track) => `
    <button class="filter-button" type="button" data-track-id="${escapeHtml(track.id)}" aria-pressed="${state.trackId === track.id}">
      ${escapeHtml(track.label)} <span>${counts.get(track.id) || 0}</span>
    </button>
  `).join("");
  elements.trackFilters.innerHTML = allButton + trackButtons;
}

function filteredSessions() {
  const query = state.agendaQuery.trim().toLowerCase();
  return SESSIONS.filter((session) => {
    const matchesTrack = state.trackId === "all" || (session.trackIds || []).includes(state.trackId);
    const matchesQuery = !query || sessionSearchText(session).includes(query);
    return matchesTrack && matchesQuery;
  });
}

function sessionMarkup(session, savedState) {
  const isSaved = savedState.savedSessionIds.includes(session.id);
  const expanded = state.expandedSessionIds.has(session.id);
  const speakerNames = sessionSpeakerNames(session);
  const sessionTracks = (session.trackIds || [])
    .map((id) => trackById.get(id))
    .filter(Boolean);
  const note = savedState.sessionNotes[session.id] || "";
  const detailId = `session-details-${session.id}`;

  const meta = [
    meaningful(session.room) ? `Room: ${escapeHtml(session.room)}` : "",
    session.status === "tentative" ? "Tentative" : "",
    session.status === "confirmed" ? "Confirmed" : ""
  ].filter(Boolean);

  return `
    <article class="session-item${isSaved ? " is-saved" : ""}" id="session-${escapeHtml(session.id)}">
      <button class="session-trigger" type="button" data-session-toggle="${escapeHtml(session.id)}" aria-expanded="${expanded}" aria-controls="${detailId}">
        <span class="session-time">${escapeHtml(sessionTime(session))}</span>
        <span>
          <span class="session-type">${escapeHtml(sessionKindLabel(session))}</span>
          <span class="session-title">${escapeHtml(session.title)}</span>
          ${speakerNames.length ? `<span class="session-speakers">${escapeHtml(speakerNames.join(" · "))}</span>` : ""}
        </span>
        <span class="chevron" aria-hidden="true">⌄</span>
      </button>
      <div class="session-body" id="${detailId}" ${expanded ? "" : "hidden"}>
        ${meta.length ? `<div class="session-meta">${meta.map((item) => `<span>${item}</span>`).join("")}</div>` : ""}
        ${sessionTracks.map((track) => `<span class="track-chip track-${escapeHtml(track.id)}">${escapeHtml(track.label)}</span>`).join("")}
        ${meaningful(session.description) ? `<p class="session-description">${escapeHtml(session.description)}</p>` : ""}
        <div class="session-actions">
          <button class="save-button${isSaved ? " is-saved" : ""}" type="button" data-save-session="${escapeHtml(session.id)}" aria-pressed="${isSaved}">${isSaved ? "★ Saved to my day" : "☆ Save to my day"}</button>
          ${meaningful(session.sourceUrl) ? `<a class="source-link" href="${escapeHtml(session.sourceUrl)}" target="_blank" rel="noopener">Official source ↗</a>` : ""}
          <div class="session-note-wrap">
            <label class="sr-only" for="note-${escapeHtml(session.id)}">Note for ${escapeHtml(session.title)}</label>
            <textarea id="note-${escapeHtml(session.id)}" rows="3" data-note-input="${escapeHtml(session.id)}" placeholder="Add a private note for this session…">${escapeHtml(note)}</textarea>
            <button class="note-save-button" type="button" data-save-note="${escapeHtml(session.id)}">Save note</button>
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderAgenda() {
  renderTrackFilters();
  const sessions = filteredSessions();
  elements.agendaCount.textContent = SESSIONS.length
    ? `${sessions.length} of ${SESSIONS.length}`
    : "No agenda imported";

  if (!SESSIONS.length) {
    elements.agendaList.innerHTML = emptyState(
      "AGENDA",
      "The schedule has not landed yet.",
      "When the official app becomes available, verified times, rooms, tracks, and presenter links will populate this list."
    );
    elements.agendaSearch.disabled = true;
    return;
  }

  elements.agendaSearch.disabled = false;
  if (!sessions.length) {
    elements.agendaList.innerHTML = emptyState(
      "NO MATCH",
      "Nothing matches that search.",
      "Try a shorter phrase, clear the track filter, or search by presenter or room."
    );
    return;
  }

  const savedState = store.read();
  elements.agendaList.innerHTML = sessions.map((session) => sessionMarkup(session, savedState)).join("");
}

function personSearchText(person) {
  const sessionTitles = (person.sessionIds || [])
    .map((id) => sessionById.get(id)?.title)
    .filter(Boolean);
  return [person.name, person.role, person.organization, person.bio, ...sessionTitles]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function personMarkup(person) {
  const expanded = state.expandedSpeakerIds.has(person.id);
  const detailId = `person-details-${person.id}`;
  const roleLine = [person.role, person.organization].filter(meaningful).join(" · ");
  const mappedSessions = (person.sessionIds || []).map((id) => sessionById.get(id)).filter(Boolean);

  return `
    <article class="person-item" id="person-${escapeHtml(person.id)}">
      <button class="person-trigger" type="button" data-person-toggle="${escapeHtml(person.id)}" aria-expanded="${expanded}" aria-controls="${detailId}">
        <span class="person-initials" aria-hidden="true">${escapeHtml(initials(person.name))}</span>
        <span>
          <span class="person-name">${escapeHtml(person.name)}</span>
          ${roleLine ? `<span class="person-role">${escapeHtml(roleLine)}</span>` : ""}
        </span>
        <span class="chevron" aria-hidden="true">⌄</span>
      </button>
      <div class="person-body" id="${detailId}" ${expanded ? "" : "hidden"}>
        ${meaningful(person.bio) ? `<p class="person-bio">${escapeHtml(person.bio)}</p>` : ""}
        ${mappedSessions.length ? `<div class="person-sessions">${mappedSessions.map((session) => `<button class="session-jump" type="button" data-session-jump="${escapeHtml(session.id)}">${escapeHtml(sessionTime(session))} · ${escapeHtml(session.title)}</button>`).join("")}</div>` : ""}
      </div>
    </article>
  `;
}

function renderPeople() {
  const query = state.peopleQuery.trim().toLowerCase();
  const people = SPEAKERS.filter((person) => !query || personSearchText(person).includes(query));
  elements.peopleCount.textContent = SPEAKERS.length ? `${people.length} of ${SPEAKERS.length}` : "No presenters imported";

  if (!SPEAKERS.length) {
    elements.peopleSearch.disabled = true;
    elements.peopleList.innerHTML = emptyState(
      "PEOPLE",
      "Presenter details are still pending.",
      "Names, roles, organizations, bios, and session links will appear only after the official source is captured."
    );
    return;
  }

  elements.peopleSearch.disabled = false;
  elements.peopleList.innerHTML = people.length
    ? people.map(personMarkup).join("")
    : emptyState("NO MATCH", "No presenters match that search.", "Try a name, organization, topic, or session title.");
}

function renderMyDay() {
  const savedState = store.read();
  const savedSessions = savedState.savedSessionIds.map((id) => sessionById.get(id)).filter(Boolean);
  const count = savedSessions.length;

  elements.savedCount.textContent = String(count);
  elements.savedCount.hidden = count === 0;
  elements.savedSummary.textContent = `${count} saved`;
  elements.exportButton.disabled = count === 0 && !savedState.quickNotes.trim() && Object.keys(savedState.sessionNotes).length === 0;

  elements.savedSessions.innerHTML = count
    ? savedSessions.map((session) => `
        <div class="saved-session">
          <span class="saved-session-time">${escapeHtml(sessionTime(session))}</span>
          <span class="saved-session-title">${escapeHtml(session.title)}</span>
          <button class="remove-saved" type="button" data-remove-saved="${escapeHtml(session.id)}" aria-label="Remove ${escapeHtml(session.title)} from my day">×</button>
        </div>
      `).join("")
    : emptyState(
        "MY DAY",
        SESSIONS.length ? "No saved sessions yet." : "Your day is ready for the agenda.",
        SESSIONS.length ? "Open an agenda item and choose Save to my day." : "Once official sessions arrive, save the ones you want and they will collect here."
      );

  if (elements.quickNotes.value !== savedState.quickNotes) {
    elements.quickNotes.value = savedState.quickNotes;
  }
}

function activateTab(tabId, { updateHash = true, focus = false } = {}) {
  const target = ["agenda", "people", "my-day"].includes(tabId) ? tabId : "agenda";
  state.activeTab = target;

  document.querySelectorAll("[role='tab']").forEach((button) => {
    const active = button.dataset.tab === target;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
    if (active && focus) button.focus();
  });

  document.querySelectorAll("[role='tabpanel']").forEach((panel) => {
    const active = panel.id === `panel-${target}`;
    panel.classList.toggle("is-active", active);
    panel.hidden = !active;
  });

  if (updateHash && location.hash !== `#${target}`) {
    history.replaceState(null, "", `#${target}`);
  }

  if (target === "my-day") renderMyDay();
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("is-visible");
  clearTimeout(showToast.timeoutId);
  showToast.timeoutId = setTimeout(() => elements.toast.classList.remove("is-visible"), 2600);
}

function toggleSession(sessionId) {
  if (state.expandedSessionIds.has(sessionId)) state.expandedSessionIds.delete(sessionId);
  else state.expandedSessionIds.add(sessionId);
  renderAgenda();
}

function togglePerson(personId) {
  if (state.expandedSpeakerIds.has(personId)) state.expandedSpeakerIds.delete(personId);
  else state.expandedSpeakerIds.add(personId);
  renderPeople();
}

function saveSessionNote(sessionId) {
  const input = document.querySelector(`[data-note-input="${CSS.escape(sessionId)}"]`);
  if (!input) return;
  store.saveSessionNote(sessionId, input.value);
  renderMyDay();
  showToast(input.value.trim() ? "Session note saved" : "Session note removed");
}

function sessionLink(sessionId) {
  const url = new URL(location.href);
  url.hash = `session=${encodeURIComponent(sessionId)}`;
  return url.href;
}

function openSession(sessionId) {
  if (!sessionById.has(sessionId)) return;
  state.expandedSessionIds.add(sessionId);
  state.agendaQuery = "";
  state.trackId = "all";
  elements.agendaSearch.value = "";
  activateTab("agenda", { updateHash: false });
  renderAgenda();
  history.replaceState(null, "", `#session=${encodeURIComponent(sessionId)}`);
  requestAnimationFrame(() => {
    document.querySelector(`#session-${CSS.escape(sessionId)}`)?.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "center"
    });
  });
}

function parseInitialHash() {
  const raw = location.hash.slice(1);
  if (raw.startsWith("session=")) {
    const sessionId = decodeURIComponent(raw.slice("session=".length));
    openSession(sessionId);
    return;
  }
  activateTab(raw || "agenda", { updateHash: false });
}

function backupEnvelope() {
  return {
    schemaVersion: 1,
    eventId: EVENT.id,
    exportedAt: new Date().toISOString(),
    data: store.read()
  };
}

function downloadFile(contents, filename, type) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function exportBackup() {
  const backup = backupEnvelope();
  downloadFile(
    `${JSON.stringify(backup, null, 2)}\n`,
    `${EVENT.id}-guide-backup.json`,
    "application/json;charset=utf-8"
  );
  showToast("Guide backup downloaded");
}

async function importBackup(file) {
  const raw = JSON.parse(await file.text());
  if (!raw || raw.schemaVersion !== 1 || raw.eventId !== EVENT.id || !raw.data || typeof raw.data !== "object") {
    throw new Error("This is not a HIDOE AI 26 guide backup.");
  }
  store.replace(raw.data);
  renderAgenda();
  renderMyDay();
  showToast("Guide backup restored");
}

async function shareGuide() {
  const shareData = {
    title: `${EVENT.name} — Unofficial Conference Guide`,
    text: EVENT.description,
    url: EVENT.appUrl || location.href
  };

  try {
    if (navigator.share) {
      await navigator.share(shareData);
      return;
    }
    await navigator.clipboard.writeText(shareData.url);
    showToast("Guide link copied");
  } catch (error) {
    if (error?.name !== "AbortError") showToast("Could not share this guide");
  }
}

document.querySelector(".tab-nav").addEventListener("click", (event) => {
  const button = event.target.closest("[role='tab']");
  if (button) activateTab(button.dataset.tab);
});

document.querySelector(".tab-nav").addEventListener("keydown", (event) => {
  const tabs = [...document.querySelectorAll("[role='tab']")];
  const currentIndex = tabs.indexOf(document.activeElement);
  if (currentIndex < 0) return;

  let nextIndex = currentIndex;
  if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
  else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
  else if (event.key === "Home") nextIndex = 0;
  else if (event.key === "End") nextIndex = tabs.length - 1;
  else return;

  event.preventDefault();
  activateTab(tabs[nextIndex].dataset.tab, { focus: true });
});

elements.agendaSearch.addEventListener("input", (event) => {
  state.agendaQuery = event.target.value;
  renderAgenda();
});

elements.peopleSearch.addEventListener("input", (event) => {
  state.peopleQuery = event.target.value;
  renderPeople();
});

elements.trackFilters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-track-id]");
  if (!button) return;
  state.trackId = button.dataset.trackId;
  renderAgenda();
});

elements.agendaList.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-session-toggle]");
  const save = event.target.closest("[data-save-session]");
  const note = event.target.closest("[data-save-note]");

  if (trigger) toggleSession(trigger.dataset.sessionToggle);
  if (save) {
    const next = store.toggleSavedSession(save.dataset.saveSession);
    renderAgenda();
    renderMyDay();
    showToast(next.savedSessionIds.includes(save.dataset.saveSession) ? "Saved to my day" : "Removed from my day");
  }
  if (note) saveSessionNote(note.dataset.saveNote);
});

elements.peopleList.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-person-toggle]");
  const jump = event.target.closest("[data-session-jump]");
  if (trigger) togglePerson(trigger.dataset.personToggle);
  if (jump) openSession(jump.dataset.sessionJump);
});

elements.savedSessions.addEventListener("click", (event) => {
  const remove = event.target.closest("[data-remove-saved]");
  if (!remove) return;
  store.toggleSavedSession(remove.dataset.removeSaved);
  renderAgenda();
  renderMyDay();
  showToast("Removed from my day");
});

let quickNoteTimer;
elements.quickNotes.addEventListener("input", () => {
  elements.quickNotesStatus.textContent = "Saving…";
  clearTimeout(quickNoteTimer);
  quickNoteTimer = setTimeout(() => {
    store.saveQuickNotes(elements.quickNotes.value);
    elements.quickNotesStatus.textContent = "Saved on this device";
    renderMyDay();
  }, 350);
});

elements.exportButton.addEventListener("click", exportBackup);
elements.importButton.addEventListener("click", () => elements.importFile.click());
elements.importFile.addEventListener("change", async () => {
  const [file] = elements.importFile.files;
  if (!file) return;
  try {
    await importBackup(file);
  } catch (error) {
    showToast(error.message || "Could not import that backup");
  } finally {
    elements.importFile.value = "";
  }
});

elements.shareButton.addEventListener("click", shareGuide);
window.addEventListener("hashchange", parseInitialHash);

hydrateEvent();
renderAgenda();
renderPeople();
renderMyDay();
parseInitialHash();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      showToast("Offline setup is not available in this browser");
    });
  });
}

export { backupEnvelope, meaningful, sessionLink, sessionSearchText };
