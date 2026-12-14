import { notesIcon } from "./notes-icon.js";

const icons = {
  close: "<path d='m6 6 12 12M6 18 18 6'/>",
  theme: "<circle cx='12' cy='12' r='8'/><path d='M12 4a8 8 0 0 1 0 16Z' fill='currentColor' opacity='.65'/>",
  focus: "<path d='M8 4H4v4m12-4h4v4M4 16v4h4m12 0h4v-4'/><circle cx='12' cy='12' r='3'/>",
  read: "<circle cx='12' cy='12' r='8'/><path d='m8.5 12 2.5 2.5 4.5-5'/>",
  toggle: "<path d='m6 9 6 6 6-6'/>",
  listen: "<path d='m11 5-6 4H2v6h3l6 4V5Zm4 3a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14'/>",
  pause: "<path d='M8 5v14M16 5v14'/>",
  stop: "<rect x='6' y='6' width='12' height='12' rx='1'/>",
};

const focusNames = { blur: "Soft", dark: "Dim", clear: "Clear" };
const svg = (name) => '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' + icons[name] + "</svg>";

function cycle(names, value) {
  const keys = Object.keys(names);
  return keys[(keys.indexOf(value) + 1) % keys.length];
}

export function styleReadingView(element, { theme, font, size, focus }) {
  element.dataset.readerTheme = theme;
  element.dataset.readerFont = font;
  element.dataset.focusMode = focus;
  element.style.setProperty("--reading-size", `calc(${size}px * var(--cursive-factor, 1))`);
}

export function createReadingTools({ mode, onChange, onAppearance, onNotes, onClose, onRead, speech }) {
  const isBook = mode === "book";
  const toolbar = document.createElement("nav");
  toolbar.className = "reading-tools";
  toolbar.setAttribute("aria-label", "Reading controls");
  const menuId = `${mode}-reading-keys`;
  const key = (name, icon, label, alias = "", attrs = "") =>
    `<button class="reading-key ${alias}" type="button" data-reading-key="${name}" aria-label="${label}" ${attrs}>${icon}<span class="reading-key-label" aria-hidden="true">${label}</span></button>`;
  toolbar.innerHTML = `
    <button class="reading-tools-toggle reading-key" type="button" aria-expanded="false" aria-controls="${menuId}" aria-label="Show reading controls">${svg("toggle")}</button>
    <div class="reading-keys" id="${menuId}">
      ${key("close", svg("close"), "Return to catalog", isBook ? "book-close" : "")}
      ${speech?.supported ? key("listen", svg("listen"), "Read aloud", "", 'aria-pressed="false"') + key("stop", svg("stop"), "Stop reading aloud", "", "hidden") : ""}
      ${key("notes", notesIcon, "Your notes", isBook ? "book-notes" : "", 'aria-controls="drawer" aria-haspopup="dialog"')}
      ${key("theme", svg("theme"), "Appearance", isBook ? "book-theme" : "", 'aria-controls="drawer" aria-haspopup="dialog"')}
      ${key("focus", svg("focus"), "Reading background", isBook ? "book-focus" : "")}
      ${key("read", svg("read"), "Mark as read", "", 'aria-pressed="false"')}
    </div>
    <p class="sr-only reading-tools-status" role="status"></p>`;
  const toggle = toolbar.querySelector(".reading-tools-toggle");
  const panel = toolbar.querySelector(".reading-keys");
  const status = toolbar.querySelector(".reading-tools-status");
  const keys = Object.fromEntries([...toolbar.querySelectorAll("[data-reading-key]")].map((node) => [node.dataset.readingKey, node]));
  const mobile = window.matchMedia("(max-width: 760px), (max-width: 899px) and (pointer: coarse)");
  let settings;

  function label(name, text) {
    keys[name].setAttribute("aria-label", text);
    keys[name].querySelector(".reading-key-label").textContent = text;
  }

  function expand(open) {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Hide reading controls" : "Show reading controls");
    panel.hidden = mobile.matches && !open;
  }
  expand(false);
  mobile.addEventListener("change", () => {
    const active = document.activeElement;
    expand(false);
    if (mobile.matches && panel.contains(active)) toggle.focus({ preventScroll: true });
    if (!mobile.matches && active === toggle) keys.close.focus({ preventScroll: true });
  });
  toggle.addEventListener("click", () => expand(panel.hidden));
  toolbar.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !mobile.matches || panel.hidden) return;
    event.preventDefault();
    expand(false);
    toggle.focus({ preventScroll: true });
  });

  const actions = {
    close: onClose,
    notes: onNotes,
    theme: onAppearance,
    focus: () => {
      const focus = cycle(focusNames, settings.focus);
      onChange({ focus });
      status.textContent = `Reading background: ${focusNames[focus]}`;
    },
    read: onRead,
    listen: () => speech.toggle(),
    stop: () => {
      speech.stop();
      keys.listen.focus({ preventScroll: true });
    },
  };
  for (const [name, button] of Object.entries(keys)) button.addEventListener("click", () => actions[name]?.());
  speech?.subscribe((state) => {
    const playing = state === "playing";
    const active = state !== "idle";
    keys.listen.querySelector("svg").outerHTML = svg(playing ? "pause" : "listen");
    label("listen", playing ? "Pause reading aloud" : active ? "Resume reading aloud" : "Read aloud");
    keys.listen.setAttribute("aria-pressed", String(active));
    keys.stop.hidden = !active;
    status.textContent = playing ? "Reading aloud." : active ? "Reading aloud paused." : "Reading aloud stopped.";
  });

  return {
    element: toolbar,
    appearanceKey: keys.theme,
    focusTarget: () => mobile.matches ? toggle : keys.close,
    focusNotes: () => (panel.hidden ? toggle : keys.notes).focus({ preventScroll: true }),
    reset: () => expand(false),
    sync(options) {
      settings = options;
      label("focus", `Reading background: ${focusNames[settings.focus]}`);
    },
    syncRead(read) {
      keys.read.setAttribute("aria-pressed", String(read));
      label("read", read ? "Mark as unread" : "Mark as read");
    },
  };
}
