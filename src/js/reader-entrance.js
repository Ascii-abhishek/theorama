import { cardHTML } from "./catalog-view.js";
import { IDEA_COLORS } from "./content-model.js";
import { COVER_ENTRY_KEY } from "./reader-route.js";

export function rememberCoverClick(event, reduceMotion) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey || reduceMotion || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const link = event.target.closest(".idea-card-open, .feature-open");
  if (!link || link.target || link.origin !== location.origin) return;
  const card = link.closest("[data-idea-id]");
  const bounds = card.getBoundingClientRect();
  const fraction = (coordinate, limit) => Math.max(0, Math.min(1, coordinate / limit));
  try {
    // Let the link navigate immediately. The destination consumes this once.
    sessionStorage.setItem(COVER_ENTRY_KEY, JSON.stringify({
      path: link.pathname, at: Date.now(),
      x: fraction(bounds.x + bounds.width / 2, innerWidth),
      y: fraction(bounds.y + bounds.height / 2, innerHeight),
      color: IDEA_COLORS.find((color) => card.classList.contains(color)),
      featured: card.classList.contains("featured-card"),
    }));
  } catch { /* The book link works with storage disabled. */ }
}

export function openCover({ overlay, stage, spread, entry, idea, minutes, single }) {
  if (!stage.animate || !Number.isFinite(entry.x) || !Number.isFinite(entry.y)) return;
  const { base, assets } = document.body.dataset;
  const scene = document.createElement("div");
  scene.className = "book-entry";
  scene.inert = true;
  scene.setAttribute("aria-hidden", "true");
  scene.innerHTML = `<div class="book-entry-pages"></div>
    <div class="book-entry-hinge">
      <div class="book-entry-front ideas-grid">${cardHTML({ ...idea, minutes, color: entry.color ?? idea.color }, base, entry.featured, assets)}</div>
      <div class="book-entry-endpaper"></div>
    </div>`;
  const image = scene.querySelector("img");
  if (image) image.loading = "eager";
  overlay.append(scene);

  const { width, height } = scene.getBoundingClientRect();
  const bounds = spread.getBoundingClientRect();
  const spine = bounds.left + bounds.width / 2;
  const left = Math.max(10, Math.min(innerWidth - width - 10, spine - (single ? width / 4 : 0)));
  const top = bounds.top + (bounds.height - height) / 2;
  scene.style.left = `${left}px`;
  scene.style.top = `${top}px`;
  const x = entry.x * innerWidth - left - width * .43;
  const y = entry.y * innerHeight - top - height / 2;
  const leafWidth = single ? bounds.width : bounds.width / 2;
  const leafLeft = single ? bounds.left : spine;
  const spreadTransform = `translateX(${leafLeft - left}px) scale(${leafWidth / width}, ${bounds.height / height})`;
  const timing = { duration: 650, fill: "both" };
  const lift = scene.animate([
    { transform: `translate(${x}px, ${y}px) scale(.86)`, opacity: 1, easing: "cubic-bezier(.22,.61,.36,1)" },
    { transform: "none", opacity: 1, offset: .34, easing: "cubic-bezier(.3,.12,.35,1)" },
    { transform: spreadTransform, opacity: .35, offset: .84 },
    { transform: spreadTransform, opacity: 0 },
  ], timing);
  const hinge = scene.querySelector(".book-entry-hinge").animate([
    { transform: "rotateY(0deg)" },
    { transform: "rotateY(0deg)", offset: .23, easing: "cubic-bezier(.34,.12,.3,1)" },
    { transform: "rotateY(-168deg)" },
  ], timing);
  const reveal = stage.animate([
    { opacity: 0 },
    { opacity: 0, offset: .38, easing: "ease-out" },
    { opacity: 1, offset: .92 },
    { opacity: 1 },
  ], timing);

  function finish() {
    overlay.removeEventListener("pointerdown", finish, true);
    overlay.removeEventListener("keydown", finish, true);
    scene.remove();
    for (const animation of [lift, hinge, reveal]) animation.cancel();
  }
  overlay.addEventListener("pointerdown", finish, { capture: true, once: true });
  overlay.addEventListener("keydown", finish, { capture: true, once: true });
  void lift.finished.then(finish, () => {});
  return finish;
}
