import { escapeHTML as escape } from "../src/js/html.js";
import { FEATURED_ID, PAGE_SIZE, SECTION_KINDS, SUBJECTS, ideaPath, sectionAnchor, sourceURL } from "../src/js/content-model.js";
import { cardHTML, paginationPaths } from "../src/js/catalog-view.js";
import { illustration, atlasPlate } from "../src/js/illustrations.js";
import { visualHTML } from "../src/js/idea-media.js";
import { diagram } from "../src/js/article-art.js";

export const description = "A little field guide to big ideas. Explore the theories, laws, and mental models that help us make sense of the world.";

export function fill(template, fields) {
  return template.replace(/%%([A-Z_]+)%%/g, (_, key) => {
    if (!Object.hasOwn(fields, key)) throw new Error(`Missing template field ${key}`);
    return fields[key];
  });
}

export function renderPage(template, { title, summary = description, canonical, base, assets, pageData = "", earlyScript = "", readerId = "", main, noindex = false }) {
  return fill(template, {
    TITLE: escape(title),
    DESCRIPTION: escape(summary),
    METADATA: [
      canonical ? `<link rel="canonical" href="${escape(canonical)}" />` : "",
      noindex ? '<meta name="robots" content="noindex" />' : "",
    ].join("\n    "),
    EARLY_SCRIPT: earlyScript ? `<script data-assets="${escape(assets)}" data-reader-id="${escape(readerId)}">${earlyScript}</script>` : "",
    BASE: escape(base),
    ASSETS: escape(assets),
    PAGE_DATA: pageData,
    MAIN: main,
  });
}

const countLabel = (num) => `${num} ${num === 1 ? "idea" : "ideas"}`;

const openingPlate = ["frontispiece", "Sun & Moon", "A golden sun and crescent moon watch over mountains and a winding river."];
const heroSpreads = [
  [
    ["tide-watch", "The Tide Watch", "A lighthouse on a rocky headland casts its golden beam across the sea."],
    ["tide-bearer", "The Tide Bearer", "A great whale carries a sailing ship beneath a sky full of stars."],
  ],
  [
    ["night-garden", "The Night Garden", "Pale moonflowers unfurl among fireflies in the dark woodland."],
    ["moth-and-flame", "The Moth & the Flame", "A patterned moth spreads its wings over a glowing lamp in the forest."],
  ],
  [
    ["golden-seed", "The Golden Seed", "A golden shoot emerges from an acorn among layers of earth and stone."],
    ["star-orchard", "The Star Orchard", "A fox looks up at a spreading tree hung with golden stars."],
  ],
];

function renderHeroArt(assets) {
  function leaf([file, title, alt], side) {
    const url = escape(assets) + "assets/atlas/" + file;
    return `<figure class="frontispiece-leaf${side === "left" ? " facing-plate" : ""}">
      <img class="frontispiece" src="${url}.webp" srcset="${url}-small.webp 720w, ${url}.webp 1180w" sizes="(max-width: 600px) 92vw, (max-width: 1500px) 44vw, 700px" width="1180" height="787" alt="${escape(alt)}" decoding="async" fetchpriority="${side === "opening" ? "high" : "low"}" />
      <figcaption>${escape(title)}</figcaption>
    </figure>`;
  }
  const templates = heroSpreads.map(([left, right]) => `<template>${leaf(left, "left")}${leaf(right, "right")}</template>`);
  const total = heroSpreads.length + 1;
  return `<div class="atlas-plates">${leaf(openingPlate, "opening")}${templates.join("")}</div>
    <div class="plate-controls" role="group" aria-label="Artwork navigation" hidden>
      <button type="button" class="plate-home" aria-label="Return to the opening spread" title="Return to the opening spread" aria-controls="hero-art" hidden><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m3 11 9-8 9 8M6 9v11h12V9m-8 11v-6h4v6"/></svg></button>
      <span class="plate-number" aria-hidden="true">1 / ${total}</span>
      <span class="plate-progress" aria-hidden="true"><span class="reader-spinner"></span> Opening spread…</span>
      <button type="button" class="plate-prev" aria-label="Previous spread" title="Previous spread" aria-controls="hero-art" disabled><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>
      <button type="button" class="plate-next" aria-label="Next spread" title="Next spread" aria-controls="hero-art"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>
      <span class="sr-only plate-announcement" role="status">Spread 1 of ${total}. Sun &amp; Moon.</span>
    </div>`;
}

export function renderCatalog(template, { base, assets, list, page, slug, path, subjectCounts }) {
  const home = !slug && page === 1;
  const featured = home ? list.find((idea) => idea.id === FEATURED_ID) : null;
  const grid = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).filter((idea) => idea !== featured);
  const title = slug ? SUBJECTS[slug] : "The collection";
  const links = paginationPaths(path, list.length, page);
  const filters = [["", "All ideas"], ...Object.entries(SUBJECTS)].map(([id, name]) =>
    `<a class="filter-button"${id === slug ? ' aria-current="true"' : ""} href="${escape(id ? `${base}subjects/${id}/` : base + "#collection")}"><span>${escape(name)}</span><span class="index-count" aria-label="${countLabel(subjectCounts[name])}">${subjectCounts[name]}</span></a>`,
  ).join("");
  const pagination = [
    links.previous ? `<a href="${escape(links.previous)}" rel="prev">Previous</a>` : "",
    `<span>Page ${page} of ${links.total}</span>`,
    links.next ? `<a href="${escape(links.next)}" rel="next">Next</a>` : "",
  ].join("");
  return fill(template, {
    INTRO: home ? `<section class="atlas-intro" id="hero-art" aria-labelledby="atlas-title">
      <div class="atlas-facing"><div class="intro-copy">
        <p class="atlas-imprint">The illustrated atlas</p>
        <h1 id="atlas-title">A field guide to<br><em>big ideas.</em></h1>
        <p class="intro-description">Explore the theories, laws, and mental models that help us make sense of the world.</p>
        <div class="intro-actions"><a href="#collection">Browse ideas <span aria-hidden="true">↓</span></a>
          <button type="button" id="hero-draw" hidden><span aria-hidden="true">✧</span> Draw an idea</button></div>
      </div></div>
      ${renderHeroArt(assets)}</section>` : "",
    TITLE_TAG: home ? "h2" : "h1",
    FILTERS: filters,
    FEATURE: featured ? cardHTML(featured, base, true, assets) : "",
    COLLECTION_TITLE: escape(title),
    COUNT: countLabel(list.length),
    CARDS: list.length ? grid.map((idea) => cardHTML(idea, base, false, assets)).join("") : "<p>No ideas in this subject yet.</p>",
    PAGINATION: links.total > 1 ? pagination : "",
    PAGINATION_STATE: links.total > 1 ? "" : "hidden",
  });
}

function figure(markup, caption) {
  return `<figure class="article-figure">${markup}${caption ? `<figcaption>${escape(caption)}</figcaption>` : ""}</figure>`;
}

function renderBlock(block, assets) {
  switch (block.type) {
    case "paragraph": return `<p>${escape(block.text)}</p>`;
    case "heading": return `<h3>${escape(block.text)}</h3>`;
    case "bullets": return `<ul>${block.items.map((item) => `<li>${escape(item)}</li>`).join("")}</ul>`;
    case "diagram": return diagram(block.name);
    case "illustration": return figure(illustration(block.id), block.caption);
    case "image":
    case "animation":
      return figure(visualHTML(block, assets), block.caption);
  }
}

export function renderArticle(idea, { base, assets, minutes, related }) {
  const sections = SECTION_KINDS.map((kind) => {
    const group = idea.sections[kind].map((section) =>
      `<section id="${escape(sectionAnchor(section.id))}" tabindex="-1"><h2>${escape(section.title)}</h2>${section.blocks.map((block) => renderBlock(block, `${assets}ideas/${idea.id}/`)).join("")}</section>`,
    ).join("");
    return `<div class="article-${kind}">${group}</div>`;
  }).join("");
  const contents = SECTION_KINDS.flatMap((kind) => idea.sections[kind].map((section) =>
    `<li><a href="#${escape(sectionAnchor(section.id))}">${escape(section.title)}</a></li>`
  )).join("");
  const sources = idea.sources.map((source) =>
    `<li><a href="${escape(sourceURL(source.url))}" rel="noopener noreferrer">${escape(source.label)}</a></li>`,
  ).join("");
  const subject = Object.keys(SUBJECTS).find((key) => SUBJECTS[key] === idea.category);
  const relatedList = related.length ? `<nav class="article-related" aria-label="Related ideas"><h2>Related ideas</h2><ul>${related.map((item) => `<li><a href="${escape(ideaPath(base, item.id))}">${escape(item.title)}</a></li>`).join("")}</ul></nav>` : "";
  return `<main id="main" tabindex="-1" class="site-main article-main">
    <div class="reader-loading" id="book-startup">
      <span class="reader-spinner" aria-hidden="true"></span>
      <p role="status">Opening the book…</p>
      <a href="#text" class="filter-button" id="read-text-now">Read as text</a>
    </div>
    <article id="text" class="article">
      <header class="article-hero">
        <div class="article-intro">
          <p class="card-category"><a href="${escape(base)}subjects/${escape(subject)}/">${escape(idea.category)}</a> · ${escape(idea.kind)}</p>
          <h1>${escape(idea.title)}</h1>
          <p class="article-summary">${escape(idea.description)}</p>
          <p class="article-credit">${escape(idea.attribution)} · ${escape(idea.year)} · ${minutes} min read</p>
          <p class="feature-status" id="book-status" role="status" hidden></p>
        </div>
        <div class="article-art ${escape(idea.color)}">${atlasPlate(idea.illustration, assets)}</div>
      </header>
      <details class="article-contents">
        <summary>In this idea</summary>
        <nav aria-label="Article contents"><ul>${contents}<li><a href="#sources">References</a></li></ul></nav>
      </details>
      <div class="article-prose">
        <p class="article-takeaway">${escape(idea.takeaway)}</p>
        ${sections}
        <section aria-labelledby="sources"><h2 id="sources">References</h2><ul>${sources}</ul></section>
        ${relatedList}
      </div>
    </article>
  </main>`;
}
