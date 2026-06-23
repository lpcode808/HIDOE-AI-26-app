const VERSION = 1;

function safeParse(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function storageAvailable() {
  if (typeof window === "undefined" || !window.localStorage) return false;
  try {
    const key = "__conference_storage_check__";
    window.localStorage.setItem(key, key);
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function createConferenceStore(prefix) {
  const key = `${prefix}_guide_v${VERSION}`;
  const available = storageAvailable();
  let memoryState = emptyState();

  function emptyState() {
    return {
      version: VERSION,
      savedSessionIds: [],
      sessionNotes: {},
      quickNotes: "",
      updatedAt: null
    };
  }

  function normalize(raw) {
    const base = emptyState();
    if (!raw || typeof raw !== "object") return base;

    return {
      version: VERSION,
      savedSessionIds: Array.isArray(raw.savedSessionIds)
        ? [...new Set(raw.savedSessionIds.filter((id) => typeof id === "string"))]
        : [],
      sessionNotes: raw.sessionNotes && typeof raw.sessionNotes === "object"
        ? Object.fromEntries(
            Object.entries(raw.sessionNotes)
              .filter(([id, text]) => typeof id === "string" && typeof text === "string" && text.trim())
              .map(([id, text]) => [id, text.trim()])
          )
        : {},
      quickNotes: typeof raw.quickNotes === "string" ? raw.quickNotes : "",
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null
    };
  }

  function read() {
    if (!available) return normalize(memoryState);
    return normalize(safeParse(window.localStorage.getItem(key), null));
  }

  function write(next) {
    const normalized = normalize({ ...next, updatedAt: new Date().toISOString() });
    if (available) window.localStorage.setItem(key, JSON.stringify(normalized));
    else memoryState = normalized;
    return normalized;
  }

  return {
    key,
    available,
    read,
    replace(value) {
      return write(value);
    },
    toggleSavedSession(sessionId) {
      const state = read();
      const saved = new Set(state.savedSessionIds);
      if (saved.has(sessionId)) saved.delete(sessionId);
      else saved.add(sessionId);
      return write({ ...state, savedSessionIds: [...saved] });
    },
    saveSessionNote(sessionId, text) {
      const state = read();
      const notes = { ...state.sessionNotes };
      if (text.trim()) notes[sessionId] = text.trim();
      else delete notes[sessionId];
      return write({ ...state, sessionNotes: notes });
    },
    saveQuickNotes(text) {
      return write({ ...read(), quickNotes: text });
    },
    clear() {
      if (available) window.localStorage.removeItem(key);
      memoryState = emptyState();
      return emptyState();
    }
  };
}
