import { DEFAULT_NOTE_ID, NOTE_LIMIT, NOTE_TAB_LIMIT, NOTE_COLORS, NOTE_DEFAULTS, createNotesStore, hasNoteText, isCustomColor } from "./notes-store.js";
import { escapeNoteHTML, renderNote, serializeNote, formatNoteInput } from "./notes-markdown.js";
import { zipFiles } from "./zip.js";

export function createNotes({ drawer, onNotice = () => {} }) {
  const store = createNotesStore();
  const root = document.createElement("section");
  root.className = "notes-content";
  root.id = "notebook-sheet";
  root.setAttribute("role", "tabpanel");
  const layout = document.createElement("div");
  layout.className = "notes-layout";
  const sidebar = document.createElement("aside");
  sidebar.className = "notes-sidebar";
  sidebar.hidden = true;
  layout.append(root, sidebar);
  const headerControls = document.createElement("div");
  headerControls.className = "notes-header-controls";
  const picker = document.createElement("details");
  picker.className = "notes-picker";
  picker.innerHTML = `<summary><span></span><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 9 6 6 6-6" stroke="currentColor"/></svg></summary>
    <div class="notes-picker-options">
      <div class="notes-tabs" role="tablist" aria-label="Notebook tabs"></div>
      <button type="button" class="notes-add" aria-label="New note" title="New note" disabled>
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2"/></svg>
        <span>New note</span>
      </button>
    </div>`;
  const pickerButton = picker.querySelector("summary");
  const tablist = picker.querySelector(".notes-tabs");
  const addNote = picker.querySelector(".notes-add");
  const wide = matchMedia("(min-width: 901px)");
  const colorNames = { theme: "Follow theme", white: "White", yellow: "Yellow", red: "Rose", green: "Sage", blue: "Blue", gray: "Charcoal" };
  const contrastingInk = (hex) => {
    const channels = hex.slice(1).match(/../g).map((pair) => parseInt(pair, 16) / 255);
    const luminance = channels.reduce((sum, value, index) => {
      const linear = value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
      return sum + linear * [.2126, .7152, .0722][index];
    }, 0);
    return luminance > .179 ? "#000000" : "#ffffff";
  };
  const fonts = ["sans", "serif", "mono"];
  const fontNames = { sans: "Sans", serif: "Serif", mono: "Mono" };
  root.innerHTML = `<div class="notes-controls">
    <div class="notes-colors" role="group" aria-label="Note color">${NOTE_COLORS.map((color) => `<button type="button" class="notes-swatch" data-note-color="${color}" aria-label="${color === "theme" ? colorNames[color] : colorNames[color] + " paper"}" aria-pressed="false"><span aria-hidden="true">✓</span></button>`).join("")}</div>
    <select class="notes-color-select" aria-label="Note color">${NOTE_COLORS.map((color) => `<option value="${color}">${colorNames[color]}</option>`).join("")}<option value="custom" disabled>Custom</option></select>
    <input type="color" class="notes-custom-color" value="#d8c693" aria-label="Choose a custom note color" title="Custom note color" />
    <div class="notes-type"><button class="notes-font" type="button" aria-label="Cycle note font">Sans</button><select class="notes-size" aria-label="Note text size">${[15,17,20,24].map((size) => `<option value="${size}">${size} px</option>`).join("")}</select></div>
    </div>
    <div class="notes-paper"><div class="notes-editor" role="textbox" aria-label="Your personal note" aria-multiline="true" contenteditable="false" spellcheck="true" data-placeholder="Leave a little thought here…"></div></div>
    <footer class="notes-footer"><span class="notes-count" aria-label="Note character count"></span></footer>
    <div class="notes-recovery" hidden><p class="notes-alert" role="status"></p><button type="button" class="notes-retry">Retry</button><button type="button" class="notes-reload" hidden>Load saved notebook</button></div>
    <dialog class="notes-delete-dialog" aria-labelledby="notes-delete-title" aria-describedby="notes-delete-description">
      <form method="dialog">
        <h2 id="notes-delete-title"></h2>
        <p id="notes-delete-description"></p>
        <div class="notes-delete-actions">
          <button type="submit" value="cancel" autofocus>Cancel</button>
          <button type="submit" value="delete" class="primary-button"></button>
        </div>
      </form>
    </dialog>`;
  const actions = document.createElement("div");
  actions.className = "notes-actions";
  actions.innerHTML = `<div class="notes-info"><button type="button" class="notes-info-button" aria-label="Note formatting and storage information" aria-expanded="false" aria-controls="notes-info-panel"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/></svg></button>
      <div id="notes-info-panel" class="notes-info-panel" role="region" aria-label="About your notes" hidden>
        <p class="notes-status">Loading your note…</p>
        <p>Only in this browser, on this device. No upload or device sync. Clearing site data, private browsing, or browser storage cleanup can remove notes.</p>
        <p>Use × to delete a note, or empty it and switch tabs to remove it. The first tab stays as your default note.</p>
        <p>Type # then Space for headings, - or 1. then Space for lists, or &gt; then Space for quotes. Use **bold**, *italics*, or &#96;code&#96;. Undo edits with Ctrl/Cmd + Z. Pasted text stays plain.</p>
      </div>
    </div>
    <details class="notes-export">
      <summary>Export</summary>
      <div class="notes-info-panel" aria-label="Export notes">
        <button class="notes-download" type="button" disabled>Download this note (.md)</button>
        <button class="notes-download-all" type="button" disabled>Download notebook (.zip)</button>
      </div>
    </details>`;
  const $ = (selector) => root.querySelector(selector);
  const editor = $(".notes-editor");
  const status = actions.querySelector(".notes-status");
  const downloadNote = actions.querySelector(".notes-download");
  const downloadAll = actions.querySelector(".notes-download-all");
  const removal = $(".notes-delete-dialog");
  let useDefault = false, pendingRemoval;
  const blankNote = (id) => ({ ...defaults, id, markdown: "" });
  let defaults = { ...NOTE_DEFAULTS }, activeId = DEFAULT_NOTE_ID, revision = 0;
  let note = blankNote(DEFAULT_NOTE_ID), tabs = [note], loaded = false, loading, renderedTabs = "";
  let dirty = false, conflict = false, writing = null, generation = 0;
  let timer, maxTimer, formatting = false, composing = false, acceptedHTML = "";

  function tabTitle(entry) {
    const line = entry.markdown.trim().split("\n", 1)[0].replace(/^(?:#{1,3}|>|-|\d+\.)\s+/, "");
    return line ? Array.from(line).slice(0, 60).join("") : `Note ${entry.id}`;
  }

  function fitLayout() {
    if (!drawer?.classList.contains("is-notes")) return;
    const rail = wide.matches && drawer.classList.contains("is-workspace");
    const mode = rail ? "rail" : wide.matches ? "menu" : "strip";
    if (picker.dataset.layout === mode) return;
    picker.dataset.layout = mode;
    tablist.setAttribute("aria-orientation", mode === "strip" ? "horizontal" : "vertical");
    picker.open = mode !== "menu";
    sidebar.hidden = !rail;
    (rail ? sidebar : headerControls).prepend(picker);
    (wide.matches ? headerControls : $(".notes-footer")).append(actions);
  }
  wide.addEventListener("change", fitLayout);

  function selectedTab() { return tablist.querySelector('[aria-selected="true"]'); }

  function revealTab() {
    if (picker.open) selectedTab()?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  }
  picker.addEventListener("toggle", revealTab);

  function displayTabs(focus = false) {
    const html = tabs.map((entry) => {
      const selected = entry === note;
      const title = escapeNoteHTML(tabTitle(entry));
      const isDefault = entry.id === DEFAULT_NOTE_ID;
      const action = isDefault ? "Clear" : "Delete";
      return `<div class="notes-tab-row" role="presentation">
        <button type="button" class="notes-tab" id="notebook-tab-${entry.id}" data-note-tab="${entry.id}" role="tab" aria-controls="${root.id}" aria-selected="${selected}" tabindex="${selected ? 0 : -1}" title="${title}">${title}</button>
        <button type="button" class="notes-remove" data-remove-note="${entry.id}" aria-label="${action} ${title}" title="${action} ${title}"${isDefault && !hasNoteText(entry) || !loaded ? " disabled" : ""}>
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor"/></svg>
        </button>
      </div>`;
    }).join("");
    if (renderedTabs !== html) {
      renderedTabs = html;
      tablist.innerHTML = html;
      revealTab();
    }
    if (focus) (picker.open ? selectedTab() : pickerButton).focus({ preventScroll: true });
    const title = tabTitle(note);
    pickerButton.querySelector("span").textContent = title;
    pickerButton.setAttribute("aria-label", `Choose note, ${title}`);
    const full = tabs.length === NOTE_TAB_LIMIT;
    addNote.disabled = !loaded;
    addNote.toggleAttribute("data-full", full);
    addNote.title = full ? `Limit of ${NOTE_TAB_LIMIT} notes. Delete a note to add another.` : "New note";
    root.setAttribute("aria-labelledby", `notebook-tab-${note.id}`);
    downloadNote.disabled = !loaded || !hasNoteText(note);
    downloadAll.disabled = !loaded || !tabs.some(hasNoteText);
  }

  function showNote() {
    editor.innerHTML = renderNote(note.markdown);
    acceptedHTML = editor.innerHTML;
    $(".notes-paper").scrollTop = 0;
    styles();
  }

  function switchNote(next, focusTab = false) {
    if (!loaded || loading || !next || next === note) return;
    if (composing) { composing = false; input(); }
    if (note.id !== DEFAULT_NOTE_ID && !hasNoteText(note)) tabs = tabs.filter((entry) => entry !== note);
    note = next;
    showNote();
    changed();
    if (focusTab) selectedTab().focus({ preventScroll: true });
    void flush();
  }

  function selectSavedTab() {
    const id = useDefault ? DEFAULT_NOTE_ID : activeId;
    note = tabs.find((entry) => entry.id === id) ?? tabs[0];
    tabs = tabs.filter((entry) => entry === note || entry.id === DEFAULT_NOTE_ID || hasNoteText(entry));
    showNote();
    displayTabs();
  }

  function confirmRemoval(entry) {
    if (!loaded || loading || !entry) return;
    pendingRemoval = entry;
    const isDefault = entry.id === DEFAULT_NOTE_ID;
    $("#notes-delete-title").textContent = isDefault ? "Clear the first note?" : "Delete this note?";
    $("#notes-delete-description").textContent = isDefault
      ? `The text in “${tabTitle(entry)}” will be cleared. The first tab will stay.`
      : `“${tabTitle(entry)}” and its contents will be deleted.`;
    removal.querySelector('[value="delete"]').textContent = isDefault ? "Clear note" : "Delete note";
    removal.returnValue = "";
    removal.showModal();
  }

  removal.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || event.key === "Tab") event.stopPropagation();
  });
  removal.addEventListener("close", () => {
    const entry = pendingRemoval;
    pendingRemoval = null;
    if (removal.returnValue !== "delete" || !tabs.includes(entry)) return;
    const wasCurrent = note === entry;
    if (entry.id === DEFAULT_NOTE_ID) {
      entry.markdown = "";
    } else {
      tabs = tabs.filter((tab) => tab !== entry);
      if (wasCurrent) note = tabs[0];
    }
    if (wasCurrent) showNote();
    changed();
    displayTabs(true);
    void flush();
  });

  tablist.addEventListener("click", (event) => {
    const remove = event.target.closest("[data-remove-note]");
    if (remove) {
      confirmRemoval(tabs.find((entry) => entry.id === Number(remove.dataset.removeNote)));
      return;
    }
    const tab = event.target.closest("[data-note-tab]");
    if (!tab) return;
    switchNote(tabs.find((entry) => entry.id === Number(tab.dataset.noteTab)), true);
    if (picker.dataset.layout === "menu") {
      picker.open = false;
      pickerButton.focus({ preventScroll: true });
    }
  });
  tablist.addEventListener("keydown", (event) => {
    if (!event.target.matches("[data-note-tab]")) return;
    const index = tabs.indexOf(note);
    const vertical = tablist.getAttribute("aria-orientation") === "vertical";
    const destination = {
      [vertical ? "ArrowUp" : "ArrowLeft"]: index - 1,
      [vertical ? "ArrowDown" : "ArrowRight"]: index + 1, Home: 0, End: tabs.length - 1,
    }[event.key];
    if (!Number.isInteger(destination)) return;
    event.preventDefault();
    switchNote(tabs[(destination + tabs.length) % tabs.length], true);
  });
  addNote.addEventListener("click", () => {
    if (addNote.disabled || loading) return;
    const id = Array.from({ length: NOTE_TAB_LIMIT }, (_, index) => index + 1)
      .find((candidate) => tabs.every((entry) => entry.id !== candidate));
    if (!id) {
      onNotice(`All ${NOTE_TAB_LIMIT} note tabs are in use. Delete a note to add another.`);
      return;
    }
    const next = blankNote(id);
    tabs.push(next);
    switchNote(next);
    if (picker.dataset.layout === "menu") picker.open = false;
    editor.focus({ preventScroll: true });
  });

  function message(text, kind = "status") {
    if (status.textContent !== text) status.textContent = text;
    const problem = kind !== "status";
    $(".notes-alert").textContent = problem ? text : "";
    $(".notes-alert").hidden = !problem;
    if (kind === "storage") onNotice(text, { type: "error" });
    if (problem) $(".notes-recovery").hidden = false;
    else if (!conflict) $(".notes-recovery").hidden = true;
    if (kind === "notice") {
      $(".notes-retry").hidden = true;
      $(".notes-reload").hidden = !conflict;
    }
  }
  function styles() {
    const custom = isCustomColor(note.color);
    root.dataset.noteColor = custom ? "custom" : note.color;
    if (drawer) {
      drawer.dataset.noteColor = root.dataset.noteColor;
      if (custom) {
        drawer.style.setProperty("--custom-note-paper", note.color);
        const ink = contrastingInk(note.color);
        drawer.style.setProperty("--custom-note-ink", ink);
        drawer.dataset.noteScheme = ink === "#ffffff" ? "dark" : "light";
      }
    }
    $(".notes-color-select").value = root.dataset.noteColor;
    if (custom) $(".notes-custom-color").value = note.color;
    editor.style.fontFamily = `var(--${note.font === "sans" ? "sans" : note.font === "serif" ? "serif" : "mono"})`;
    editor.style.fontSize = `${note.size}px`;
    $(".notes-font").textContent = fontNames[note.font];
    $(".notes-font").setAttribute("aria-label", `Note font: ${fontNames[note.font]}. Switch to ${fontNames[fonts[(fonts.indexOf(note.font) + 1) % fonts.length]]}`);
    $(".notes-size").value = note.size;
    root.querySelectorAll(".notes-swatch").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.noteColor === note.color)));
    $(".notes-count").textContent = `${note.markdown.length.toLocaleString()} / 20,000`;
  }
  function cancelTimers() { clearTimeout(timer); clearTimeout(maxTimer); maxTimer = null; }
  function changed() {
    dirty = true; generation++;
    if (!useDefault && (note.id === DEFAULT_NOTE_ID || hasNoteText(note))) activeId = note.id;
    if (!tabs.some((entry) => entry.id === activeId && (entry.id === DEFAULT_NOTE_ID || hasNoteText(entry)))) {
      activeId = DEFAULT_NOTE_ID;
    }
    if (tabs.length === 1 && !hasNoteText(note)) {
      const { color, font, size } = note;
      defaults = { color, font, size };
    }
    styles();
    displayTabs();
    if (conflict) return;
    message("Unsaved changes…");
    clearTimeout(timer);
    timer = setTimeout(flush, 400);
    if (!maxTimer) maxTimer = setTimeout(flush, 2000);
  }
  async function load() {
    if (loading) return loading;
    message("Loading your note…");
    editor.contentEditable = "false";
    loading = (async () => {
      try {
        const saved = await store.read();
        ({ defaults, activeId, revision } = saved);
        tabs = saved.notes;
        loaded = true; dirty = false; conflict = false;
        $(".notes-recovery").hidden = true;
        selectSavedTab();
        message("Saved in this browser");
      } catch {
        message("Couldn’t load browser storage. Retry to open your notebook.", "storage");
        $(".notes-recovery").hidden = false;
        $(".notes-retry").hidden = false;
      } finally {
        editor.contentEditable = String(loaded);
        loading = null;
      }
    })();
    return loading;
  }
  async function flush() {
    cancelTimers();
    if (writing) return writing;
    if (!loaded || !dirty || conflict) return;
    writing = (async () => {
      while (dirty && !conflict) {
        const snapshot = { notes: tabs.map((entry) => ({ ...entry })), defaults, activeId };
        const version = generation;
        message("Saving…");
        try {
          revision = await store.write(snapshot, revision);
          if (generation === version) dirty = false;
          $(".notes-recovery").hidden = true;
          message(dirty ? "Saving…" : "Saved in this browser");
        } catch (error) {
          conflict = !!error.conflict;
          message(conflict ? "Another browser tab saved changes. Download your drafts before loading the saved notebook." : "Couldn’t save. Keep this browser tab open, retry, or download your draft.", "storage");
          $(".notes-recovery").hidden = false;
          $(".notes-retry").hidden = conflict;
          $(".notes-reload").hidden = !conflict;
          break;
        }
      }
    })();
    try { await writing; } finally { writing = null; }
  }
  function endCaret() {
    const range = document.createRange(); range.selectNodeContents(editor); range.collapse(false);
    const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
  }
  function input() {
    if (formatting || composing) return;
    formatting = true;
    try { formatNoteInput(editor); } finally { formatting = false; }
    const markdown = serializeNote(editor);
    if (markdown.length > NOTE_LIMIT) {
      editor.innerHTML = acceptedHTML; endCaret();
      message("Your note is full (20,000 characters). Download a copy to keep more.", "notice");
      return;
    }
    acceptedHTML = editor.innerHTML;
    note.markdown = markdown;
    changed();
  }
  editor.addEventListener("input", input);
  editor.addEventListener("compositionstart", () => { composing = true; });
  editor.addEventListener("compositionend", () => { composing = false; input(); });
  editor.addEventListener("blur", () => { if (composing) { composing = false; input(); } void flush(); });
  editor.addEventListener("paste", (event) => {
    event.preventDefault();
    const text = (event.clipboardData?.getData("text/plain") ?? "").replace(/\r\n?/g, "\n");
    if (note.markdown.length + text.length - (window.getSelection()?.toString().length || 0) > NOTE_LIMIT) {
      message("That text won’t fit. Notes have room for 20,000 characters.", "notice"); return;
    }
    document.execCommand("insertHTML", false, escapeNoteHTML(text).replace(/\n/g, "<br>"));
    input();
  });
  editor.addEventListener("drop", (event) => { event.preventDefault(); message("Paste plain text to add it to your note.", "notice"); });
  root.addEventListener("click", (event) => {
    const color = event.target.closest("[data-note-color].notes-swatch");
    if (color && loaded && !loading) { note.color = color.dataset.noteColor; changed(); }
  });
  $(".notes-font").addEventListener("click", () => {
    if (loaded && !loading) { note.font = fonts[(fonts.indexOf(note.font) + 1) % fonts.length]; changed(); }
  });
  $(".notes-color-select").addEventListener("change", (event) => {
    if (loaded && !loading) { note.color = event.target.value; changed(); }
  });
  $(".notes-custom-color").addEventListener("input", (event) => {
    if (loaded && !loading && isCustomColor(event.target.value)) {
      note.color = event.target.value;
      changed();
    }
  });
  const info = actions.querySelector(".notes-info");
  const infoButton = info.querySelector(".notes-info-button"), infoPanel = info.querySelector("#notes-info-panel");
  const exportMenu = actions.querySelector(".notes-export"), exportButton = exportMenu.querySelector("summary");
  const pickerOpen = () => picker.dataset.layout === "menu" && picker.open;
  function showInfo(open) { infoPanel.hidden = !open; infoButton.setAttribute("aria-expanded", String(open)); }
  infoButton.addEventListener("click", () => { exportMenu.open = false; showInfo(infoPanel.hidden); });
  exportMenu.addEventListener("toggle", () => { if (exportMenu.open) showInfo(false); });
  info.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse" && !exportMenu.open && !pickerOpen()) showInfo(true);
  });
  info.addEventListener("pointerleave", (event) => { if (event.pointerType === "mouse" && !info.contains(document.activeElement)) showInfo(false); });
  infoButton.addEventListener("focus", () => { if (infoButton.matches(":focus-visible")) showInfo(true); });
  info.addEventListener("focusout", (event) => { if (!info.contains(event.relatedTarget)) showInfo(false); });
  drawer.addEventListener("pointerdown", (event) => {
    if (!drawer.classList.contains("is-notes")) return;
    if (!info.contains(event.target)) showInfo(false);
    if (!exportMenu.contains(event.target)) exportMenu.open = false;
    if (!picker.contains(event.target) && pickerOpen() && !removal.open) picker.open = false;
  });
  drawer.addEventListener("keydown", (event) => {
    if (!drawer.classList.contains("is-notes") || event.key !== "Escape" ||
        (infoPanel.hidden && !exportMenu.open && !pickerOpen())) return;
    event.preventDefault();
    event.stopPropagation();
    const trigger = pickerOpen() ? pickerButton : exportMenu.open ? exportButton : infoButton;
    if (pickerOpen()) picker.open = false;
    exportMenu.open = false;
    trigger.focus({ preventScroll: true });
    showInfo(false);
  });
  $(".notes-size").addEventListener("change", (event) => { if (loaded && !loading) { note.size = Number(event.target.value); changed(); } });
  $(".notes-retry").addEventListener("click", () => loaded && !conflict ? flush() : load());
  $(".notes-reload").addEventListener("click", async () => { cancelTimers(); if (writing) await writing; await load(); });
  const noteFile = (entry) => `note-${String(entry.id).padStart(2, "0")}.md`;
  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  downloadNote.addEventListener("click", () => {
    download(new Blob([note.markdown], { type: "text/markdown;charset=utf-8" }), noteFile(note));
  });
  downloadAll.addEventListener("click", () => {
    const saved = tabs.filter((entry) => entry.id === DEFAULT_NOTE_ID || hasNoteText(entry));
    const manifest = { activeId, defaults, notes: saved.map(({ markdown, ...entry }) =>
      ({ ...entry, title: tabTitle({ ...entry, markdown }), file: noteFile(entry) })) };
    const files = saved.map((entry) => ({ name: noteFile(entry), text: entry.markdown }));
    files.push({ name: "notebook.json", text: JSON.stringify(manifest, null, 2) + "\n" });
    download(zipFiles(files), "theorama-notebook.zip");
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) void flush(); });
  window.addEventListener("pagehide", () => { void flush(); });
  return {
    async mount(container, header, excerpt, { defaultNote = false } = {}) {
      useDefault = defaultNote;
      container.replaceChildren(layout);
      header.replaceChildren(headerControls);
      fitLayout();
      showInfo(false);
      exportMenu.open = false;
      if (pickerOpen()) picker.open = false;
      styles();
      displayTabs();
      if (!loaded || !dirty) await load();
      else selectSavedTab();
      if (excerpt && loaded) {
        const addition = `${note.markdown ? "\n\n" : ""}${excerpt.text.split("\n").map((line) => `> ${line}`).join("\n")}\n— ${excerpt.title}\n`;
        if (note.markdown.length + addition.length > NOTE_LIMIT) { message("This quote won’t fit. Download your note and make room first.", "notice"); return; }
        note.markdown += addition;
        editor.innerHTML = renderNote(note.markdown); acceptedHTML = editor.innerHTML;
        changed(); void flush();
        if (!root.closest("[hidden]")) { editor.focus({ preventScroll: true }); endCaret(); }
      }
    },
    dismiss() {
      if (removal.open) removal.close("cancel");
      void flush();
    },
    flush,
    async canRefresh() {
      if (composing) return false;
      await flush();
      return !dirty && !conflict;
    },
  };
}
