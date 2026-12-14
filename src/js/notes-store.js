export const NOTE_LIMIT = 20000;
export const NOTE_TAB_LIMIT = 10;
export const DEFAULT_NOTE_ID = 1;
export const NOTE_DEFAULTS = { color: "theme", font: "sans", size: 17 };
export const NOTE_COLORS = ["theme", "white", "yellow", "red", "green", "blue", "gray"];

export const isCustomColor = (color) => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color);
export const hasNoteText = ({ markdown }) => markdown.split("\n").some((line) =>
  line.trim() && !/^(?:#{1,3}|>|-|\d+\.)[ \t]+$/.test(line));

function noteAppearance(value) {
  return {
    color: NOTE_COLORS.includes(value.color) || isCustomColor(value.color) ? value.color : NOTE_DEFAULTS.color,
    font: ["sans", "serif", "mono"].includes(value.font) ? value.font : NOTE_DEFAULTS.font,
    size: [15, 17, 20, 24].includes(value.size) ? value.size : NOTE_DEFAULTS.size,
  };
}

export function normalizeNote(value = {}) {
  if (!value || typeof value !== "object") value = {};
  return {
    ...noteAppearance(value),
    markdown: typeof value.markdown === "string" ? value.markdown.slice(0, NOTE_LIMIT) : "",
  };
}

function normalizeNotebook(value = {}) {
  const notes = new Map();
  const defaults = noteAppearance(value?.defaults ?? {});
  for (const entry of Array.isArray(value?.notes) ? value.notes : []) {
    const id = entry?.id;
    if (!Number.isInteger(id) || id < 1 || id > NOTE_TAB_LIMIT || notes.has(id)) continue;
    const note = normalizeNote(entry);
    if (id === DEFAULT_NOTE_ID || hasNoteText(note)) notes.set(id, { id, ...note });
  }
  const first = notes.get(DEFAULT_NOTE_ID) ?? { id: DEFAULT_NOTE_ID, ...defaults, markdown: "" };
  const activeId = notes.has(value?.activeId) ? value.activeId : DEFAULT_NOTE_ID;
  notes.delete(DEFAULT_NOTE_ID);
  return {
    notes: [first, ...notes.values()], activeId, defaults,
    revision: Number.isSafeInteger(value?.revision) && value.revision >= 0 ? value.revision : 0,
  };
}

export function createNotesStore(databaseName = "theorama-notes") {
  let connection;
  function connect() {
    if (connection) return connection;
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 2);
      request.onupgradeneeded = (event) => {
        if (event.oldVersion === 0) {
          request.result.createObjectStore("notes");
          return;
        }
        const store = request.transaction.objectStore("notes");
        const legacy = store.get("personal");
        legacy.onsuccess = () => {
          if (!legacy.result) return;
          const note = normalizeNote(legacy.result);
          store.put(normalizeNotebook({
            notes: [{ id: DEFAULT_NOTE_ID, ...note }], activeId: DEFAULT_NOTE_ID, defaults: note, revision: legacy.result.revision,
          }), "personal");
        };
      };
      request.onerror = () => reject(request.error);
      let blocked = false;
      request.onblocked = () => {
        blocked = true;
        reject(new Error("Close other Theorama tabs and retry."));
      };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) {
          db.close();
          return;
        }
        const current = connection;
        db.onclose = () => { if (connection === current) connection = null; };
        db.onversionchange = () => { db.close(); db.onclose(); };
        resolve(db);
      };
    }).catch((error) => { connection = null; throw error; });
    return connection;
  }
  return {
    async read() {
      const db = await connect();
      return new Promise((resolve, reject) => {
        const tx = db.transaction("notes", "readonly");
        const request = tx.objectStore("notes").get("personal");
        tx.oncomplete = () => resolve(normalizeNotebook(request.result));
        tx.onabort = () => reject(tx.error || new Error("Reading notes failed."));
        tx.onerror = () => {};
      });
    },
    async write(notebook, expectedRevision) {
      const db = await connect();
      return new Promise((resolve, reject) => {
        const tx = db.transaction("notes", "readwrite");
        const store = tx.objectStore("notes");
        const request = store.get("personal");
        let conflict = false, writeError;
        request.onsuccess = () => {
          if (normalizeNotebook(request.result).revision !== expectedRevision) {
            conflict = true;
            tx.abort();
            return;
          }
          try {
            store.put({ ...normalizeNotebook(notebook), revision: expectedRevision + 1 }, "personal");
          } catch (error) {
            writeError = error;
            tx.abort();
          }
        };
        tx.oncomplete = () => resolve(expectedRevision + 1);
        tx.onabort = () => reject(Object.assign(
          new Error(conflict ? "Notebook changed in another browser tab." : "Saving failed.", { cause: writeError || tx.error }),
          { conflict },
        ));
        tx.onerror = () => {};
      });
    },
  };
}
