import { createDrawer } from "./drawer.js";
import { createOverlays } from "./overlays.js";
import { createAppearance } from "./preferences.js";
import { createReadingState } from "./reading-state.js";
import { notice } from "./notifications.js";
import { activateAnimations, mountAnimationControls } from "./idea-media.js";
import { monitorRelease } from "./release.js";
import { ideaPath, isSlug } from "./content-model.js";

const { base, assets, article, catalog } = document.body.dataset;
const overlays = createOverlays();
const appearance = createAppearance();
const reading = createReadingState();
const drawer = createDrawer({ overlays, assets, appearance, notice, onExitWorkspace: exitWorkspace });
mountAnimationControls(notice);
activateAnimations(document);
const context = { base, assets, appearance, drawer, overlays, reading, notice };

let leavingWorkspace = false;

function workspaceRoute() {
  const pane = location.hash.slice(1);
  if (pane === "feedback") return "about";
  return ["notes", "about", "appearance"].includes(pane) ? pane : "";
}

function syncWorkspace() {
  leavingWorkspace = false;
  const pane = workspaceRoute();
  if (pane) drawer.open(pane, undefined, { full: true });
  else if (drawer.isWorkspace()) drawer.close();
}

function exitWorkspace() {
  if (leavingWorkspace) return;
  if (history.state?.theoramaWorkspace) {
    leavingWorkspace = true;
    history.back();
    return;
  }
  const hash = article ? "#text" : "";
  history.replaceState(history.state, "", location.pathname + location.search + hash);
  syncWorkspace();
}

document.querySelectorAll(".header-actions [data-pane]").forEach((button) => {
  button.hidden = false;
  button.addEventListener("click", () => {
    if (leavingWorkspace) return;
    const pane = button.dataset.pane;
    if (pane === workspaceRoute()) return;
    if (workspaceRoute()) history.replaceState(history.state, "", `#${pane}`);
    else history.pushState({ theoramaWorkspace: true }, "", `#${pane}`);
    syncWorkspace();
  });
});

function legacyRoute() {
  const hash = location.hash.slice(1);
  if (!hash.startsWith("idea/") || location.pathname !== base) return false;
  const id = hash.slice(5);
  if (isSlug(id)) location.replace(ideaPath(base, id) + "#book");
  else notice("This shared idea link is incomplete. You can browse the catalog below.", { type: "error" });
  return true;
}

if (!legacyRoute()) {
  if (article) import("./article.js").then((module) => module.mountArticle(context))
    .catch(() => {
      delete document.documentElement.dataset.bookStartup;
      notice("Interactive reading tools couldn’t load. The article is still available.", { type: "error" });
    });
  if (catalog !== undefined) import("./catalog.js").then((module) => module.mountCatalog(context))
    .catch(() => notice("Search couldn’t load. You can still browse ideas by subject.", { type: "error" }));
  syncWorkspace();
}
window.addEventListener("popstate", syncWorkspace);
window.addEventListener("hashchange", () => {
  if (!legacyRoute()) syncWorkspace();
});

document.addEventListener("error", (event) => {
  const media = event.target;
  if (!media.matches?.(".article-figure img") || media.dataset.failed ||
      media.dataset.animationSrc && media.getAttribute("src") === media.dataset.animationSrc) return;
  media.dataset.failed = "true";
  const fallback = document.createElement("p");
  fallback.className = "feature-status";
  fallback.textContent = `Image unavailable. ${media.alt}`;
  media.replaceWith(fallback);
}, true);

monitorRelease({ base, assets, notice, canRefresh: drawer.canRefresh });
