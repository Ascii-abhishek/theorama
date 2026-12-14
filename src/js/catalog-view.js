import { escapeHTML as escape } from "./html.js";
import { atlasPlate } from "./illustrations.js";
import { IDEA_COLORS, ideaPath, isSlug, PAGE_SIZE } from "./content-model.js";

const bookmark = '<path d="M7 4.5h10v15l-5-3.5-5 3.5Z"/>';
const arrowIcon = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>';

export function readButton(idea) {
  return `<button type="button" class="read-status" data-read-toggle="${escape(idea.id)}" data-idea-title="${escape(idea.title)}" aria-pressed="false" aria-label="Mark ${escape(idea.title)} as read" hidden><svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${bookmark}</svg></button>`;
}

export function syncReadButton(button, read) {
  button.hidden = false;
  button.classList.toggle("is-read", read);
  button.setAttribute("aria-pressed", String(read));
  button.setAttribute("aria-label", `Mark ${button.dataset.ideaTitle} as ${read ? "unread" : "read"}`);
  button.title = read ? "Read — click to mark unread" : "Unread — click to mark read";
  button.querySelector("path").setAttribute("d", read ? "m5.5 12 4.5 4.5 8.5-9" : "M7 4.5h10v15l-5-3.5-5 3.5Z");
}

export function cardHTML(idea, base, featured = false, assets = "") {
  if (!isSlug(idea.id)) return "";
  const href = escape(ideaPath(base, idea.id));
  const color = IDEA_COLORS.includes(idea.color) ? idea.color : "sage";
  const title = escape(idea.title);
  const category = escape(idea.category);
  const cardClass = featured ? "featured-card" : "idea-card";
  const linkClass = featured ? "feature-open" : "idea-card-open";
  return `<article class="${cardClass} ${color}" data-idea-id="${escape(idea.id)}">
    <a class="${linkClass}" href="${href}">
      <div class="plate-frame">${atlasPlate(idea.illustration, assets, !featured)}
        ${featured ? '<span class="daily-ribbon"><span aria-hidden="true">✦</span> Daily draw</span>' : ""}
      </div>
      <div class="idea-card-info">
        <p class="card-category">${category}</p>
        <h3>${title}</h3>
        <p class="card-description">${escape(idea.description)}</p>
      </div>
      <div class="card-foot"><span>${escape(idea.minutes)} min read</span>${featured ? `<span class="feature-open-label">Read this idea ${arrowIcon}</span>` : arrowIcon}</div>
    </a>${readButton(idea)}
  </article>`;
}

export function paginationPaths(rootPath, count, page) {
  const total = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const path = (n) => n <= 1 ? rootPath : `${rootPath}page/${n}/`;
  return { total, path, previous: page > 1 ? path(page - 1) : "", next: page < total ? path(page + 1) : "" };
}
