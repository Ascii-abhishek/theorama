import { loadStyles } from "./resources.js";

const label = { appearance: "Appearance", about: "About Theorama", notes: "Notebook" };
const themeTiles = [["paper", "Paper"], ["dusk", "After hours"], ["rose", "Rosewater"]];
const fontChoices = [["sans", "Clean"], ["serif", "Bookish"], ["handwritten", "Cursive"]];

function readingSample(view) {
  const page = '<strong>A little curiosity</strong><span>One small thought. A door left ajar. Somewhere beyond it, a whole new way to see.</span><i></i><i></i><i></i>';
  return view === "book"
    ? `<span class="sample-book"><span class="sample-page">${page}</span><span class="sample-page">${page}</span><span class="sample-turn">${page}</span></span>`
    : `<span class="sample-article"><span class="sample-scroll">${page}${page}</span></span>`;
}

export function createDrawer({ overlays, appearance, assets, notice, onExitWorkspace }) {
  const drawer = document.getElementById("drawer");
  const backdrop = document.getElementById("drawer-backdrop");
  const content = document.getElementById("drawer-content");
  const main = document.getElementById("main");
  const tabs = document.getElementById("drawer-tabs");
  const title = document.getElementById("drawer-label");
  const closeButton = document.getElementById("close-drawer");
  const nav = document.querySelector(".header-actions");
  const catalog = nav.querySelector(".catalog-link");
  let active = "", workspace = false, previousInert, request = 0, notes;
  const closeListeners = new Set();

  function selectNav(pane) {
    nav.querySelector("[aria-current]")?.removeAttribute("aria-current");
    const selected = pane ? nav.querySelector(`[data-pane="${pane}"]`) : document.body.hasAttribute("data-catalog") && catalog;
    if (selected) selected.setAttribute("aria-current", "page");
  }
  selectNav();

  function close({ restoreFocus = true } = {}) {
    if (!active) return;
    if (active === "notes") notes?.dismiss();
    const previous = active;
    active = "";
    request++;
    backdrop.hidden = true;
    if (workspace) {
      workspace = false;
      drawer.hidden = true;
      main.inert = previousInert;
      delete document.body.dataset.workspace;
      delete document.body.dataset.notebookKeyboard;
      selectNav();
      if (restoreFocus) nav.querySelector(`[data-pane="${previous}"]`)?.focus({ preventScroll: true });
    } else {
      overlays.hide(drawer);
    }
    drawer.classList.remove("is-notes", "is-appearance", "is-about", "is-workspace");
    tabs.hidden = true;
    tabs.replaceChildren();
    delete drawer.dataset.noteTheme;
    delete drawer.dataset.noteColor;
    for (const listener of closeListeners) listener();
  }

  function dismiss() {
    if (workspace) onExitWorkspace();
    else close();
  }

  function fitNotesViewport() {
    if (active !== "notes" || !window.visualViewport) return;
    drawer.style.setProperty("--notes-viewport-height", `${visualViewport.height}px`);
    drawer.style.setProperty("--notes-viewport-top", `${visualViewport.offsetTop}px`);
    if (workspace) {
      document.body.toggleAttribute("data-notebook-keyboard", visualViewport.height + 120 < document.documentElement.clientHeight);
    }
  }
  window.visualViewport?.addEventListener("resize", fitNotesViewport);
  window.visualViewport?.addEventListener("scroll", fitNotesViewport);

  function open(pane, excerpt, { theme, full = false, defaultNote = false } = {}) {
    if (!Object.hasOwn(label, pane)) return;
    if (active === pane && workspace && full) return;
    if (active) close({ restoreFocus: false });
    active = pane;
    workspace = full;
    const token = ++request;
    title.textContent = label[pane];
    drawer.setAttribute("role", full ? "main" : "dialog");
    drawer.classList.toggle("is-workspace", full);
    if (full) {
      drawer.removeAttribute("aria-modal");
      previousInert = main.inert;
      main.inert = true;
      document.body.dataset.workspace = pane;
      selectNav(pane);
    }
    const isNotes = pane === "notes";
    drawer.classList.add(`is-${pane}`);
    if (isNotes) {
      drawer.dataset.noteTheme = theme ?? appearance.get().theme;
      drawer.dataset.noteColor = "theme";
      fitNotesViewport();
      content.innerHTML = '<div class="utility-content"><div class="loading-skeleton notes-skeleton" aria-hidden="true"><span></span><span></span><span></span></div><p role="status">Opening notes…</p></div>';
    } else if (pane === "appearance") {
      renderAppearance();
    } else {
      content.innerHTML = `<article class="author-sheet">
        <div class="author-engraving" aria-hidden="true"></div>
        <div class="author-letter">
          <h2>Behind the pages</h2>
          <p>I made Theorama as a field guide to the ideas that help us understand the world.</p>
          <p>Each entry shares an explanation, a mental model, and sources for further reading.</p>
          <footer><span class="author-signature">Abhishek</span><span class="author-credit">Author of Theorama</span></footer>
        </div>
      </article>`;
    }
    if (full) {
      drawer.hidden = false;
      drawer.focus({ preventScroll: true });
    } else {
      backdrop.hidden = false;
      overlays.show(drawer, { close, initialFocus: closeButton });
    }
    content.scrollTop = 0;
    if (isNotes) void openNotes(token, excerpt, { theme, defaultNote });
  }

  async function openNotes(token, excerpt, options) {
    let moduleUnavailable = false;
    try {
      const moduleLoad = import("./notes.js").catch((error) => {
        moduleUnavailable = true;
        throw error;
      });
      const [module] = await Promise.all([moduleLoad, loadStyles(assets + "src/styles/notes.css")]);
      if (token !== request) return;
      notes ??= module.createNotes({ drawer, onNotice: notice });
      tabs.hidden = false;
      await notes.mount(content, tabs, excerpt, options);
    } catch {
      if (token !== request) return;
      content.innerHTML = '<div class="utility-content"><p role="status">Notes could not open.</p><button type="button" class="primary-button"></button></div>';
      const button = content.querySelector("button");
      button.textContent = moduleUnavailable ? "Reload to retry" : "Try again";
      button.addEventListener("click", () => {
        if (moduleUnavailable) location.reload();
        else {
          const full = workspace;
          close({ restoreFocus: false });
          open("notes", excerpt, { ...options, full });
        }
      });
      notice("Notes could not open. You can retry from the panel.", { type: "error" });
    }
  }

  function renderAppearance() {
    const { theme, font, view, size } = appearance.get();
    content.innerHTML = `<div class="utility-content appearance-content">
      <div class="appearance-settings">
      <div class="appearance-preferences">
      <h2>Set the scene</h2>
      <section class="setting-group" aria-labelledby="mood-title">
        <div class="setting-heading"><h3 id="mood-title">The mood</h3></div>
        <div class="theme-options">${themeTiles.map(([id, name]) => `<button type="button" class="theme-option" data-theme-option="${id}" aria-pressed="${theme === id}"><span class="theme-swatch swatch-${id}" aria-hidden="true"></span><span class="theme-name">${name}</span></button>`).join("")}</div>
      </section>
      <section class="setting-group" aria-labelledby="font-title">
        <div class="setting-heading"><h3 id="font-title">The lettering</h3></div>
        <div class="segmented-control">${fontChoices.map(([id, name]) => `<button type="button" data-font-option="${id}" aria-pressed="${font === id}">${name}</button>`).join("")}</div>
      </section>
      <section class="setting-group" aria-labelledby="text-size-title">
        <div class="setting-heading"><label id="text-size-title" for="reading-text-size">Text size</label></div>
        <div class="reading-size-control"><input id="reading-text-size" class="reading-size-slider" type="range" min="15" max="24" step="1" value="${size}" aria-describedby="reading-text-size-value" /><output id="reading-text-size-value" for="reading-text-size">${size} px</output></div>
      </section>
      </div>
      <section class="setting-group appearance-reading" aria-labelledby="reading-view-title">
        <div class="setting-heading"><h3 id="reading-view-title">The style</h3></div>
        <div class="reading-style-options" data-reader-font="${font}" style="--reading-size: calc(${size}px * var(--cursive-factor, 1))">${[["book", "Book", "A page at a time"], ["text", "Article", "One easy scroll"]].map(([id, name, detail]) => `<button type="button" class="reading-style-option" data-view-option="${id}" aria-pressed="${view === id}"><span class="reading-style-art" aria-hidden="true">${readingSample(id)}</span><span class="reading-style-name">${name}<span class="reading-style-check" aria-hidden="true">✓</span></span><span class="reading-style-detail">${detail}</span></button>`).join("")}</div>
      </section>
      </div>
    </div>`;
  }

  function syncPreview() {
    if (active !== "appearance") return;
    const { font, size } = appearance.get();
    const preview = content.querySelector(".reading-style-options");
    preview.dataset.readerFont = font;
    preview.style.setProperty("--reading-size", `calc(${size}px * var(--cursive-factor, 1))`);
    content.querySelector("#reading-text-size-value").value = `${size} px`;
  }

  content.addEventListener("input", (event) => {
    if (event.target.id !== "reading-text-size") return;
    const saved = appearance.set("size", Number(event.target.value));
    syncPreview();
    if (!saved) notice("Text size changed for this visit. Browser storage is unavailable.", { type: "error" });
  });

  content.addEventListener("click", (event) => {
    const option = event.target.closest("[data-theme-option], [data-font-option], [data-view-option]");
    if (!option) return;
    const setting = option.dataset.themeOption ? "theme" : option.dataset.fontOption ? "font" : "view";
    const value = option.dataset.themeOption ?? option.dataset.fontOption ?? option.dataset.viewOption;
    const saved = appearance.set(setting, value);
    syncPreview();
    content.querySelectorAll(`[data-${setting}-option]`).forEach((button) =>
      button.setAttribute("aria-pressed", String(button === option)));
    if (!saved) notice("Appearance changed for this visit. Browser storage is unavailable.", { type: "error" });
  });
  closeButton.addEventListener("click", dismiss);
  backdrop.addEventListener("click", close);
  document.addEventListener("keydown", (event) => {
    if (workspace && event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      dismiss();
    }
  });
  document.querySelector(".skip-link").addEventListener("click", (event) => {
    if (!workspace) return;
    event.preventDefault();
    drawer.focus({ preventScroll: true });
  });
  return {
    open, close,
    subscribeClose: (listener) => closeListeners.add(listener),
    isOpen: () => Boolean(active),
    isWorkspace: () => workspace,
    canRefresh: () => notes?.canRefresh() ?? true,
  };
}
