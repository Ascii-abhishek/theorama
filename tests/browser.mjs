import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../scripts/build.mjs";
import { createPreviewServer } from "../scripts/serve.mjs";

const require = createRequire(import.meta.url);
const playwright = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const name = process.env.TEST_BROWSER ?? "chromium";
const scratch = await mkdtemp(join(tmpdir(), "theorama-browser-test-"));
const out = join(scratch, "public");
const server = createPreviewServer({ out, tests: true });
let browser, origin;
const homeTitle = "The Butterfly Effect";
const path = "ideas/butterfly-effect/";
let failures = 0;

async function openAppearance(page) {
  if (await page.locator("#drawer.is-appearance").isVisible()) return;
  const tools = page.locator(".reading-tools:visible");
  if (await tools.count()) {
    const key = tools.locator("[data-reading-key=theme]");
    if (!await key.isVisible()) await tools.locator(".reading-tools-toggle").click();
    await key.click();
  } else await page.locator("[data-pane=appearance]").click();
}

async function chooseStyle(page, style) {
  await openAppearance(page);
  await page.locator(`[data-view-option=${style}]`).click();
  await page.locator("#close-drawer").click();
  await page.locator(style === "book" ? ".book-overlay[data-layout-pending=false]" : "article.article").waitFor();
}

async function setSize(page, size) {
  await page.locator("#reading-text-size").evaluate((input, size) => {
    input.value = size;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, size);
}

async function check(label, run, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 650 }, reducedMotion: "reduce", ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && /Content Security Policy|violates the following/.test(message.text())) errors.push(message.text());
  });
  try {
    await run(page, context);
    assert.deepEqual(errors, []);
    console.log(`PASS ${label}`);
  } catch (error) {
    failures++;
    console.error(`FAIL ${label}\n${error.stack}`);
  } finally {
    await context.close();
  }
}

try {
  await build({ out, env: { SITE_URL: "https://example.com/" } });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = `http://127.0.0.1:${server.address().port}/`;
  browser = await playwright[name].launch({
    executablePath: process.env.TEST_BROWSER_PATH || undefined,
    ...(name === "chromium" ? { ignoreDefaultArgs: ["--hide-scrollbars"] } : {}),
  });
  await check("homepage and full articles work without JavaScript", async (page) => {
    await page.goto(origin);
    assert.equal(await page.locator(".idea-card, .featured-card").count(), 12);
    await page.locator(".feature-open").click();
    assert.equal(await page.locator("h1").textContent(), homeTitle);
    assert.ok(await page.locator(".article-prose p").count() > 5);
    assert.equal(await page.locator("link[rel=canonical]").getAttribute("href"), `https://example.com/${path}`);
    const response = await page.goto(origin + "ideas/unknown-example/");
    assert.equal(response.status(), 404);
  }, { javaScriptEnabled: false });

  await check("the hero book pairs the artwork on each spread and restores the opening page", async (page) => {
    const requested = [];
    page.on("request", (request) => requested.push(request.url()));
    const warmSpread = Promise.all(["tide-watch", "tide-bearer"].map((id) =>
      page.waitForResponse((response) => new RegExp(`/${id}(?:-small)?\\.webp$`).test(response.url()) && response.ok())));
    await page.goto(origin);
    const book = page.locator(".atlas-intro");
    const prev = book.getByRole("button", { name: "Previous spread" });
    const next = book.getByRole("button", { name: "Next spread" });
    const home = book.getByRole("button", { name: "Return to the opening spread" });
    const count = book.locator(".plate-number");
    assert.ok(await prev.isDisabled());
    assert.equal(await home.isVisible(), false);
    assert.equal(await count.textContent(), "1 / 4");
    await warmSpread;
    assert.ok(!requested.some((url) => /night-garden|moth-and-flame|golden-seed|star-orchard/.test(url)));
    const pairs = [
      ["The Tide Watch", "The Tide Bearer"],
      ["The Night Garden", "The Moth & the Flame"],
      ["The Golden Seed", "The Star Orchard"],
    ];
    for (const [index, [left, right]] of pairs.entries()) {
      await next.click();
      await book.locator(".atlas-plates figcaption", { hasText: right }).waitFor();
      assert.equal(await book.locator(".atlas-facing figcaption").textContent(), left);
      assert.equal(await book.locator(".intro-actions").isVisible(), false);
      assert.equal(await count.textContent(), `${index + 2} / 4`);
      assert.ok(await home.isVisible());
      assert.ok(await book.locator(".frontispiece").evaluateAll((images) => images.length === 2 && images.every((img) => img.complete && img.naturalWidth > 0)));
    }
    assert.ok(await next.isDisabled());
    await prev.click();
    await book.locator("figcaption", { hasText: "The Moth & the Flame" }).waitFor();
    assert.equal(await book.locator(".atlas-facing figcaption").textContent(), "The Night Garden");
    await home.press("Space");
    await book.locator("figcaption", { hasText: "Sun & Moon" }).waitFor();
    assert.ok(await prev.isDisabled());
    assert.equal(await home.isVisible(), false);
    assert.ok(await next.evaluate((button) => button === document.activeElement));
    assert.equal(await book.locator(".atlas-facing figure").count(), 0);
    assert.ok(await book.getByRole("link", { name: "Browse ideas" }).isVisible());
    assert.equal(await book.locator(".turning-plate").count(), 0);
  });

  await check("a failed facing illustration keeps the current spread and can be retried", async (page) => {
    let fail;
    const waiting = new Promise((resolve) => { fail = resolve; });
    await page.route("**/tide-watch*.webp", async (route) => {
      await waiting;
      await route.abort();
    });
    await page.goto(origin);
    await page.getByRole("button", { name: "Next spread" }).click();
    await page.locator(".plate-progress").waitFor();
    assert.equal(await page.locator(".plate-number").textContent(), "1 / 4");
    fail();
    const retry = page.locator("#site-banner-action");
    await retry.waitFor();
    assert.equal(await page.locator(".plate-number").textContent(), "1 / 4");
    assert.ok(await page.locator(".intro-actions").isVisible());
    await page.unroute("**/tide-watch*.webp");
    await retry.click();
    await page.locator("figcaption", { hasText: "The Tide Bearer" }).waitFor();
  }, { viewport: { width: 390, height: 844 } });

  for (const stacked of [false, true]) {
    await check(`the turning leaf meets the spine of the ${stacked ? "vertical" : "horizontal"} hero book`, async (page) => {
      await page.goto(origin);
      const book = page.locator(".atlas-intro");
      const previous = book.getByRole("button", { name: "Previous spread" });
      const next = book.getByRole("button", { name: "Next spread" });
      if (stacked) {
        const [intro, art, bookBounds, top, bottom] = await Promise.all([
          book.locator(".intro-copy").boundingBox(),
          book.locator(".frontispiece").boundingBox(),
          book.boundingBox(), previous.boundingBox(), next.boundingBox(),
        ]);
        assert.ok(intro.y + intro.height <= art.y);
        assert.ok(Math.abs(top.y - bookBounds.y) < 2);
        assert.ok(Math.abs(bottom.y + bottom.height - bookBounds.y - bookBounds.height) < 2);
        assert.ok(Math.abs(top.x + top.width / 2 - bookBounds.x - bookBounds.width / 2) < 2);
        assert.ok(Math.abs(bottom.x - top.x) < 2);
        assert.equal(await book.locator(".plate-number").evaluate((node) => getComputedStyle(node).fontSize), "10px");
      }
      for (const forward of [true, false]) {
        const control = forward ? next : previous;
        if (stacked) await control.press(forward ? "ArrowDown" : "ArrowUp");
        else await control.click();
        const board = book.locator(".turning-plate");
        const { offset, turn } = await board.evaluate((node, movingForward) => {
          const animation = node.getAnimations()[0];
          const turn = animation.effect.getKeyframes().at(-1).transform;
          animation.pause();
          animation.currentTime = movingForward ? animation.effect.getTiming().duration - 0.1 : 0.1;
          const back = node.querySelector(".plate-verso").getBoundingClientRect();
          const facing = document.querySelector(".atlas-facing").getBoundingClientRect();
          const offset = [back.left - facing.left, back.right - facing.right, back.top - facing.top, back.bottom - facing.bottom];
          animation.finish();
          return { offset, turn };
        }, forward);
        assert.ok(offset.every((px) => Math.abs(px) < 2), JSON.stringify(offset));
        assert.equal(turn, stacked ? "rotateX(180deg)" : "rotateY(-180deg)");
        await board.waitFor({ state: "detached" });
      }
      assert.equal(await book.locator(".plate-number").textContent(), "1 / 4");
      assert.ok(await book.getByRole("heading", { level: 1 }).isVisible());
    }, { reducedMotion: "no-preference", ...(stacked ? { viewport: { width: 390, height: 844 } } : {}) });
  }

  await check("the phone index, layout switch and article contents follow the reading path", async (page) => {
    await page.goto(origin);
    await page.locator("#index-toggle").click();
    await page.locator("#filters a").filter({ hasText: "Physics" }).click();
    await page.waitForURL("**/subjects/physics/");
    await page.getByRole("button", { name: "List view" }).click();
    await page.reload();
    await page.locator('#ideas-grid[data-layout="list"]').waitFor();
    assert.equal(await page.getByRole("button", { name: "List view" }).getAttribute("aria-pressed"), "true");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.locator("#filters").waitFor();
    assert.equal(await page.locator("#index-toggle").isVisible(), false);
    await page.getByRole("button", { name: "Card view" }).click();
    await page.goto(origin + path + "#text");
    await page.locator(".article-contents summary").click();
    const first = page.locator(".article-contents a").first();
    const anchor = await first.getAttribute("href");
    await first.click();
    assert.equal(new URL(page.url()).hash, anchor);
    assert.ok(await page.locator(anchor).isVisible());
  }, { viewport: { width: 390, height: 844 } });

  await check("a workspace keeps the collection's geometry and restores focus", async (page) => {
    await page.goto(origin);
    await page.waitForFunction(() => document.body.dataset.dailyDay);
    await page.evaluate(() => document.fonts.ready);
    const geometry = () => page.locator("#ideas-grid").evaluate((grid) => [grid.clientWidth, grid.children[1].getBoundingClientRect().left, scrollY]);
    await page.evaluate(() => scrollTo(0, 150));
    const before = await geometry();
    await page.locator("[data-pane=appearance]").evaluate((button) => button.focus({ preventScroll: true }));
    await page.keyboard.press("Enter");
    await page.locator("#drawer").waitFor();
    assert.deepEqual(await geometry(), before);
    assert.equal(await page.evaluate(() => document.activeElement.id), "drawer");
    assert.equal(await page.locator("#main").evaluate((node) => node.inert), true);
    assert.equal(await page.locator(".site-header").evaluate((node) => node.inert), false);
    await page.keyboard.press("Escape");
    await page.locator("#drawer").waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => document.activeElement.dataset.pane), "appearance");
    assert.deepEqual(await geometry(), before);
  });

  await check("slow and corrupt catalog responses preserve the static cards and skip invalid results", async (page) => {
    let release;
    const wait = new Promise((resolve) => { release = resolve; });
    await page.route("**/catalog.json", async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.ideas.push({ id: "broken", title: "Incomplete idea" });
      await wait;
      await route.fulfill({ json });
    });
    await page.goto(origin);
    await page.locator("#search-toggle").click();
    await page.locator("#search").fill("butterfly");
    await page.locator("#catalog-loading").waitFor();
    assert.equal(await page.locator(".idea-card, .featured-card").count(), 12);
    release();
    await page.waitForFunction(() => document.querySelector("#result-count").textContent === "1 idea");
    assert.match(await page.locator("#catalog-status").textContent(), /temporarily unavailable/);
    assert.equal(await page.locator(".idea-card").count(), 1);
  });

  await check("failed catalog request can retry while the static catalog stays usable", async (page) => {
    let fail = true;
    await page.route("**/catalog.json", (route) => fail ? route.fulfill({ status: 503 }) : route.continue());
    await page.goto(origin);
    await page.locator("#search-toggle").click();
    await page.locator("#search").fill("butterfly");
    await page.locator("#site-banner-action").waitFor();
    assert.equal(await page.locator(".idea-card, .featured-card").count(), 12);
    fail = false;
    await page.locator("#site-banner-action").click();
    await page.waitForFunction(() => document.querySelector("#result-count").textContent === "1 idea");
  });

  await check("large search results render at most one page of cards", async (page) => {
    await page.route("**/catalog.json", async (route) => {
      const response = await route.fetch();
      const [seed] = (await response.json()).ideas;
      await route.fulfill({ json: { ideas: Array.from({ length: 5000 }, (_, i) => ({
        ...seed, id: `synthetic-${i}`, title: `Sample idea ${i}`, search: "sample",
      })) } });
    });
    await page.goto(origin);
    await page.locator("#search-toggle").click();
    await page.locator("#search").fill("sample");
    await page.waitForFunction(() => document.querySelector("#result-count").textContent === "5000 ideas");
    assert.equal(await page.locator(".idea-card").count(), 24);
    await page.locator("#catalog-pagination [data-turn='1']").click();
    assert.match(await page.locator("#catalog-pagination").textContent(), /Page 2 of/);
    assert.equal(await page.locator(".idea-card").count(), 24);
  });

  await check("the catalog opens the book by default and closing returns to the catalog", async (page) => {
    await page.goto(origin);
    await page.waitForFunction(() => document.body.dataset.dailyDay);
    const href = await page.locator(".feature-open").getAttribute("href");
    await page.locator(".feature-open").click();
    await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
    assert.equal(await page.locator(".book-entry").count(), 0);
    assert.equal(new URL(page.url()).pathname, href);
    assert.equal(await page.locator("article.article").isVisible(), false);
    await page.mouse.click(5, 100);
    assert.equal(await page.locator(".book-overlay").isVisible(), true);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".book-overlay").isVisible(), true);
    await page.locator(".book-close").click();
    await page.waitForURL(origin);
  });

  await check("a selected hardback swings open into the reader once", async (page) => {
    await page.goto(origin);
    await page.waitForFunction(() => document.body.dataset.dailyDay);
    const tile = page.locator(".featured-card");
    const heading = tile.locator("h3");
    const title = await heading.textContent();
    const art = await tile.locator(".atlas-plate").getAttribute("src");
    const background = await tile.evaluate((node) => getComputedStyle(node).backgroundColor);
    await heading.hover();
    await page.waitForFunction((color) => getComputedStyle(document.querySelector(".featured-card")).backgroundColor !== color, background);
    assert.equal(await heading.evaluate((node) => getComputedStyle(node).textDecorationLine), "none");
    await tile.locator(".feature-open").click();
    const entrance = page.locator(".book-entry");
    const cover = entrance.locator(".book-entry-front");
    await entrance.waitFor();
    assert.equal(await cover.locator("h3").textContent(), title);
    assert.equal(await cover.locator(".atlas-plate").getAttribute("src"), art);
    const { turn, duration } = await cover.locator("..").evaluate((node) => {
      const effect = node.getAnimations()[0].effect;
      return { turn: effect.getKeyframes().at(-1).transform, duration: effect.getTiming().duration };
    });
    assert.equal(turn, "rotateY(-168deg)");
    assert.equal(duration, 650);
    await entrance.waitFor({ state: "detached" });
    await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
    await page.reload();
    await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
    assert.equal(await entrance.count(), 0);
  }, { reducedMotion: "no-preference" });

  await check("opening a cover in Article mode fades the text into view", async (page) => {
    await page.addInitScript(() => localStorage.setItem("theorama:reader-view", '"text"'));
    await page.goto(origin);
    await page.waitForFunction(() => document.body.dataset.dailyDay);
    await page.locator(".feature-open").click();
    const article = page.locator("article.article");
    await article.waitFor();
    assert.equal(await article.evaluate((node) => getComputedStyle(node).animationName), "article-entry-fade");
    assert.equal(await page.locator(".book-entry, .book-overlay").count(), 0);
    await page.reload();
    await article.waitFor();
    assert.equal(await article.evaluate((node) => getComputedStyle(node).animationName), "none");
  }, { reducedMotion: "no-preference", viewport: { width: 390, height: 844 }, hasTouch: true });

  await check("on a phone the compact cover opens the book separately from its bookmark", async (page) => {
    await page.goto(origin);
    await page.waitForFunction(() => document.body.dataset.dailyDay);
    await page.getByRole("button", { name: "List view" }).click();
    const card = page.locator(".featured-card");
    const bookmark = card.getByRole("button", { name: /^Mark .* as read$/ });
    const title = card.getByRole("heading");
    const [titleBounds, bookmarkBounds] = await Promise.all([title.boundingBox(), bookmark.boundingBox()]);
    assert.ok(titleBounds.x + titleBounds.width <= bookmarkBounds.x);
    const href = await card.locator(".feature-open").getAttribute("href");
    await bookmark.click();
    assert.equal(await card.locator(".read-status").getAttribute("aria-pressed"), "true");
    assert.equal(new URL(page.url()).pathname, "/");
    await title.click();
    await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
    assert.equal(new URL(page.url()).pathname, href);
  }, { viewport: { width: 320, height: 680 }, hasTouch: true });

  await check("the book still opens after more than three seconds of loading", async (page) => {
    let release;
    const waiting = new Promise((resolve) => { release = resolve; });
    const requested = page.waitForRequest("**/book.js");
    await page.route("**/book.js", async (route) => {
      await waiting;
      await route.continue();
    });
    await page.goto(origin + path, { waitUntil: "commit" });
    await requested;
    await page.locator("#read-text-now").waitFor();
    await page.waitForTimeout(3200);
    assert.ok(await page.locator("#read-text-now").isVisible());
    assert.equal(await page.locator("article.article").isVisible(), false);
    release();
    await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
    assert.equal(new URL(page.url()).hash, "");
  });

  await check("choosing text during startup keeps the article open when the book arrives", async (page) => {
    let release;
    const waiting = new Promise((resolve) => { release = resolve; });
    await page.route("**/book.js", async (route) => {
      await waiting;
      await route.continue();
    });
    await page.goto(origin + path, { waitUntil: "commit" });
    await page.locator("#read-text-now").click();
    await page.locator("article.article").waitFor();
    release();
    await page.waitForLoadState();
    assert.equal(new URL(page.url()).hash, "#text");
    assert.equal(await page.locator(".book-overlay:visible").count(), 0);
  });

  await check("the featured idea, order and tile colors follow the local date", async (page) => {
    await page.clock.setFixedTime(new Date(2026, 10, 27, 12));
    async function selection() {
      await page.goto(origin);
      await page.waitForFunction(() => document.body.dataset.dailyDay);
      return page.evaluate(() => ({
        featured: document.querySelector(".featured-card").dataset.ideaId,
        gold: getComputedStyle(document.querySelector(".featured-card")).backgroundImage,
        featureWidth: document.querySelector(".featured-card").getBoundingClientRect().width,
        cardWidth: document.querySelector(".idea-card").getBoundingClientRect().width,
        cover: document.querySelector(".featured-card .atlas-plate").getAttribute("src"),
        tiles: [...document.querySelectorAll(".idea-card")].map((card) => [
          card.dataset.ideaId, getComputedStyle(card).backgroundColor, getComputedStyle(card).color,
        ]),
      }));
    }
    const today = await selection();
    assert.deepEqual(await selection(), today);
    await page.clock.setFixedTime(new Date(2026, 10, 28, 12));
    const tomorrow = await selection();
    assert.notEqual(tomorrow.featured, today.featured);
    assert.equal(tomorrow.gold, today.gold);
    assert.ok(Math.abs(tomorrow.featureWidth - tomorrow.cardWidth) < 1);
    assert.notEqual(tomorrow.cover, today.cover);
    assert.ok(await page.locator(".featured-card img").evaluate(async (img) => {
      await img.decode();
      return img.naturalWidth > 0;
    }));
    assert.notDeepEqual(tomorrow.tiles, today.tiles);
    await page.locator("[data-pane=appearance]").click();
    await page.locator("[data-theme-option=dusk]").click();
    await page.locator("#close-drawer").click();
    assert.notEqual(await page.locator(".featured-card").evaluate((el) => getComputedStyle(el).backgroundImage), tomorrow.gold);
    const same = today.tiles.find(([id]) => tomorrow.tiles.some(([other]) => id === other));
    const updated = tomorrow.tiles.find(([id]) => id === same[0]);
    assert.notEqual(updated[1], same[1]);
    assert.notEqual(updated[2], same[2]);
    await page.setViewportSize({ width: 390, height: 800 });
    assert.equal(await page.locator(".feature-context").count(), 0);
    assert.equal(await page.locator(".feature-open-label").textContent(), "Read this idea ");
    assert.equal(await page.locator(".feature-open-label").isVisible(), true);
  });

  await check("page-turn sheets stay absolute before, during and after animated turns", async (page) => {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(origin + path);
      await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
      await page.evaluate(() => document.fonts.ready);
      const positioned = () => page.locator(".stf__item").evaluateAll((pages) => pages.every((leaf) => getComputedStyle(leaf).position === "absolute"));
      assert.equal(await positioned(), true);
      await page.locator(".book-next").click();
      await page.locator(".book-overlay[data-state=flipping]").waitFor();
      assert.equal(await positioned(), true);
      if (width < 900) {
        const reverse = page.locator(".book-fold-back .book-page-scroll");
        await reverse.waitFor({ state: "attached" });
        assert.equal(await reverse.evaluate((leaf) => getComputedStyle(leaf).visibility), "hidden");
      }
      await page.locator(`.book-overlay[data-state=read][data-page="${width < 900 ? 2 : 3}"]`).waitFor();
      assert.equal(await positioned(), true);
      await page.locator(".book-previous").click();
      await page.locator('.book-overlay[data-state=read][data-page="1"]').waitFor();
    }
  }, { reducedMotion: "no-preference" });

  await check("the Gödel cover keeps its credit on the first leaf and references stay on the final leaf", async (page) => {
    await page.setViewportSize({ width: 1452, height: 860 });
    await page.goto(origin + "ideas/godel-incompleteness/");
    const book = page.locator(".book-overlay[data-layout-pending=false]");
    await book.waitFor();
    await openAppearance(page);
    await setSize(page, 19);
    await page.locator("#close-drawer").click();
    await book.waitFor();
    assert.equal(await page.locator(".book-page[data-page-kind=cover]").count(), 1);
    assert.match(await page.locator(".book-page[data-page-kind=cover] .book-front-author").textContent(), /Gödel/);
    assert.match(await page.locator(".book-page[data-page-index='1'] h3").first().textContent(), /./);
    const sources = page.locator(".book-page[data-page-kind=sources]");
    assert.equal(await sources.count(), 1);
    assert.equal(Number(await sources.getAttribute("data-page-index")) + 1, Number(await book.getAttribute("data-total")));
    assert.equal(await sources.locator("a").count(), await page.locator(".article [aria-labelledby=sources] a").count());
  });

  await check("the saved default applies to all ideas and switching keeps the current reading settings", async (page) => {
    await page.goto(origin);
    await page.locator("[data-pane=appearance]").click();
    assert.equal(await page.locator("[data-view-option=book]").getAttribute("aria-pressed"), "true");
    await page.locator("[data-view-option=text]").click();
    await page.goto(origin + path);
    const main = page.locator(".article-main");
    await page.locator("article.article").waitFor();
    assert.equal(await page.locator(".book-overlay").count(), 0);
    await main.locator("[data-reading-key=theme]").click();
    await page.locator("[data-theme-option=dusk]").click();
    await page.locator("[data-font-option=handwritten]").click();
    await setSize(page, 18);
    assert.equal(await main.getAttribute("data-reader-font"), "handwritten");
    assert.match(await page.locator(".article-prose").evaluate((element) => getComputedStyle(element).fontFamily), /Caveat/);
    await chooseStyle(page, "book");
    const book = page.locator(".book-overlay[data-layout-pending=false]");
    await book.waitFor();
    assert.equal(await book.getAttribute("data-reader-theme"), "dusk");
    assert.equal(await book.getAttribute("data-reader-font"), "handwritten");
    assert.match(await book.getAttribute("style"), /18px/);
    await chooseStyle(page, "text");
    assert.match(await page.locator(".article-main").getAttribute("style"), /18px/);
    assert.equal(await page.locator("[data-reading-key=switch], [data-reading-key=font], [data-reading-key=larger], [data-reading-key=smaller]").count(), 0);
    await page.goto(origin + "ideas/entropy/");
    await page.locator("article.article").waitFor();
    assert.equal(await page.locator(".book-overlay").count(), 0);
    assert.equal(await page.evaluate(() => localStorage.getItem("theorama:reader-view")), '"text"');
  });

  await check("mobile reading controls open under the title and wrap within the viewport", async (page) => {
    await page.addInitScript(() => {
      const synth = new EventTarget();
      synth.getVoices = () => [];
      synth.speak = () => {};
      synth.cancel = () => {};
      Object.defineProperty(window, "speechSynthesis", { value: synth });
      window.SpeechSynthesisUtterance = class {};
    });
    await page.goto(origin + path);
    const book = page.locator(".book-overlay[data-layout-pending=false]");
    await book.waitFor();
    const bar = book.locator(".reader-bar");
    const title = bar.locator("#book-dialog-title");
    const toggle = bar.locator(".reading-tools-toggle");
    const panel = bar.locator(".reading-keys");
    assert.equal(await title.textContent(), homeTitle);
    await title.waitFor();
    const titleBox = await title.boundingBox();
    const toggleBox = await toggle.boundingBox();
    const barBox = await bar.boundingBox();
    const stage = book.locator(".book-stage");
    const stageBox = await stage.boundingBox();
    assert.ok(toggleBox.x > titleBox.x + titleBox.width);
    assert.ok(toggleBox.x + toggleBox.width >= 374);
    assert.ok(toggleBox.y >= barBox.y && toggleBox.y + toggleBox.height <= barBox.y + barBox.height);
    assert.ok(Math.abs(stageBox.y - (barBox.y + barBox.height)) <= 1);
    assert.ok(stageBox.x === 0 && stageBox.width === 390 && stageBox.y + stageBox.height === 800);
    assert.equal(await panel.isVisible(), false);
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-expanded"), "true");
    assert.ok(await panel.isVisible());
    assert.ok((await panel.boundingBox()).y >= barBox.y + barBox.height);
    assert.deepEqual(await stage.boundingBox(), stageBox);
    assert.equal(await panel.locator("[data-reading-key=focus]").isVisible(), false);
    assert.equal(await panel.locator("[data-reading-key=close]").isVisible(), false);

    const rowCount = () => panel.locator("button:visible").evaluateAll((buttons) =>
      new Set(buttons.map((button) => button.getBoundingClientRect().y)).size);
    assert.equal(await rowCount(), 1);
    await panel.locator("[data-reading-key=listen]").click();
    assert.equal(await rowCount(), 1);
    await page.setViewportSize({ width: 260, height: 600 });
    await book.waitFor();
    assert.equal(await rowCount(), 2);
    const narrowPanel = await panel.boundingBox();
    assert.ok(narrowPanel.x >= 0 && narrowPanel.x + narrowPanel.width <= 260);
    await page.keyboard.press("Escape");
    assert.equal(await panel.isVisible(), false);
    assert.equal(await toggle.evaluate((node) => node === document.activeElement), true);

    await page.setViewportSize({ width: 390, height: 800 });
    await chooseStyle(page, "text");
    const textBar = page.locator(".article-main .reader-bar");
    const textToggle = textBar.locator(".reading-tools-toggle");
    assert.equal(await textBar.locator(".reader-bar-title").textContent(), homeTitle);
    assert.equal(await textBar.locator(".reading-keys").isVisible(), false);
    const prose = await page.locator(".article").boundingBox();
    assert.ok(prose.width >= 330);
    await page.evaluate(() => scrollTo(0, 850));
    const sticky = await textBar.boundingBox();
    assert.ok(Math.abs(sticky.y) <= 1);
    assert.ok((await textToggle.boundingBox()).x + toggleBox.width >= 374);
    await textToggle.click();
    await textBar.locator("[data-reading-key=theme]").waitFor();
    assert.equal(await textBar.locator("[data-reading-key=focus]").isVisible(), false);
  }, { viewport: { width: 390, height: 800 }, hasTouch: true });

  if (name === "chromium") {
    for (const reducedMotion of ["reduce", "no-preference"]) {
      await check(`touch swipes turn pages in either direction with motion set to ${reducedMotion}`, async (page, context) => {
        await page.goto(origin + "ideas/dunning-kruger/");
        const book = page.locator(".book-overlay[data-layout-pending=false]");
        await book.waitFor();
        const spread = await book.locator(".book-spread").boundingBox();
        const touch = await context.newCDPSession(page);
        const swipe = async (fromX, fromY, toX, toY) => {
          const point = (x, y) => ({ x: spread.x + x * spread.width, y: spread.y + y * spread.height });
          await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point(fromX, fromY)] });
          for (const progress of [.25, .5, .75, 1]) {
            await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [
              point(fromX + (toX - fromX) * progress, fromY + (toY - fromY) * progress),
            ] });
          }
          await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        };

        await swipe(.65, .55, .36, .55);
        await page.locator('.book-overlay[data-state=read][data-page="2"]').waitFor();
        await swipe(.55, .62, .56, .28);
        assert.equal(await book.getAttribute("data-page"), "2");
        await swipe(.36, .49, .40, .49);
        assert.equal(await book.getAttribute("data-page"), "2");
        await swipe(.35, .49, .66, .49);
        await page.locator('.book-overlay[data-state=read][data-page="1"]').waitFor();
        await swipe(.35, .49, .66, .49);
        assert.equal(await book.getAttribute("data-page"), "1");
        await book.locator(".book-next").tap();
        await page.locator('.book-overlay[data-state=read][data-page="2"]').waitFor();
      }, { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, reducedMotion });
    }
  }

  await check("mobile OS Back returns to the catalog from either reading style", async (page) => {
    for (const style of ["book", "text"]) {
      await page.goto(origin);
      await page.waitForFunction(() => document.body.dataset.dailyDay);
      await page.evaluate((style) => localStorage.setItem("theorama:reader-view", JSON.stringify(style)), style);
      await page.locator(".feature-open").click();
      await page.locator(style === "book" ? ".book-overlay[data-layout-pending=false]" : "article.article").waitFor();
      await page.goBack();
      await page.waitForURL(origin);
    }
  }, { viewport: { width: 390, height: 800 }, hasTouch: true });

  await check("the book opens on the reading surface and keeps a bounded book proportion", async (page) => {
    await page.goto(origin + path);
    const book = page.locator(".book-overlay[data-layout-pending=false]");
    await book.waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.className), "book-overlay");
    assert.equal(await book.locator("[data-reading-key=close]").evaluate((node) => node.matches(":focus-visible")), false);
    const bounds = await page.locator(".book-stage").boundingBox();
    assert.ok(bounds.width <= 1080 && bounds.x > 100);
    assert.ok(Math.abs(bounds.width / bounds.height - 1.5) < .01);
    const close = await book.locator("[data-reading-key=close]").boundingBox();
    const next = await book.locator("[data-reading-key=listen]").boundingBox();
    assert.ok(close.y < next.y && close.x === next.x);
    assert.equal(await book.locator(".reading-keys > button").first().getAttribute("data-reading-key"), "close");
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.querySelector(".book-overlay").contains(document.activeElement)), true);
  }, { viewport: { width: 1600, height: 1000 } });

  for (const width of [390, 1280]) {
    await check(`appearance keeps system lettering and only the reading-style tile previews at ${width}px`, async (page) => {
      await page.goto(origin);
      await page.locator("[data-pane=appearance]").click();
      const title = page.locator("#drawer h2");
      const font = await title.evaluate((node) => getComputedStyle(node).fontFamily);
      assert.match(font, /system-ui/);
      assert.equal(await page.locator(".reading-preview").count(), 0);
      await page.locator("[data-theme-option=dusk]").click();
      await page.locator("[data-font-option=handwritten]").click();
      assert.equal(await title.evaluate((node) => getComputedStyle(node).fontFamily), font);
      assert.match(await page.locator("body").evaluate((node) => getComputedStyle(node).fontFamily), /Caveat/);
      assert.match(await page.locator("[data-font-option=sans]").evaluate((node) => getComputedStyle(node).fontFamily), /DM Sans/);
      assert.match(await page.locator("[data-font-option=serif]").evaluate((node) => getComputedStyle(node).fontFamily), /Georgia/);
      assert.match(await page.locator("[data-font-option=handwritten]").evaluate((node) => getComputedStyle(node).fontFamily), /Caveat/);
      const sample = page.locator(".sample-page > span").first();
      const beforeSize = await sample.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
      await page.locator("#reading-text-size").focus();
      await page.keyboard.press("End");
      assert.equal(await page.locator("#reading-text-size-value").textContent(), "24 px");
      assert.ok(await sample.evaluate((node) => parseFloat(getComputedStyle(node).fontSize)) > beforeSize * 1.3);
      assert.match(await sample.evaluate((node) => getComputedStyle(node).fontFamily), /Caveat/);
      assert.equal(await page.locator("#reading-view-title").textContent(), "The style");
      await page.locator("[data-view-option=text]").click();
      assert.equal(await page.locator("[data-view-option=text]").getAttribute("aria-pressed"), "true");
      assert.equal(await page.locator("[data-view-option=text] .sample-article").isVisible(), true);
      await page.locator("[data-view-option=book]").click();
      assert.equal(await page.locator("[data-view-option=book] .sample-book").isVisible(), true);
      assert.equal(await page.locator(".sample-turn").evaluate((node) => getComputedStyle(node).animationName), "none");
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.evaluate(() => document.fonts.check('18px "Caveat"')), true);
      await page.reload();
      await page.locator("[data-pane=appearance]").click();
      assert.equal(await page.locator("#reading-text-size").inputValue(), "24");
    }, { viewport: { width, height: 650 } });
  }

  await check("read aloud pauses, resumes and follows the article between reading views", async (page) => {
    await page.addInitScript(() => {
      window.testSpeech = { spoken: [], canceled: 0 };
      const synth = new EventTarget();
      synth.getVoices = () => [
        { name: "Basic", lang: "en", default: true },
        { name: "Natural", lang: "en", default: false },
      ];
      synth.speak = (utterance) => { window.testSpeech.spoken.push(utterance); };
      synth.cancel = () => { window.testSpeech.canceled++; };
      Object.defineProperty(window, "speechSynthesis", { value: synth });
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    });
    await page.goto(origin + path + "#text");
    await page.locator(".article-main [data-reading-key=listen]").click();
    assert.equal(await page.evaluate(() => testSpeech.spoken[0].text), homeTitle);
    assert.equal(await page.evaluate(() => testSpeech.spoken[0].voice.name), "Natural");
    await page.evaluate(() => testSpeech.spoken[0].onboundary({ name: "word", charIndex: 4 }));
    await chooseStyle(page, "book");
    const book = page.locator(".book-overlay[data-layout-pending=false]");
    await book.waitFor();
    assert.equal(await book.locator("[data-reading-key=listen]").getAttribute("aria-label"), "Pause reading aloud");
    await book.locator("[data-reading-key=listen]").click();
    assert.equal(await book.locator("[data-reading-key=listen]").getAttribute("aria-label"), "Resume reading aloud");
    assert.equal(await page.evaluate(() => testSpeech.canceled), 1);
    await page.evaluate(() => testSpeech.spoken[0].onend());
    assert.equal(await page.evaluate(() => testSpeech.spoken.length), 1);
    await book.locator("[data-reading-key=listen]").click();
    assert.equal(await page.evaluate(() => testSpeech.spoken.length), 2);
    assert.equal(await page.evaluate(() => testSpeech.spoken[1].text), "Butterfly Effect");
    await page.evaluate(() => testSpeech.spoken.at(-1).onend());
    assert.equal(await page.evaluate(() => testSpeech.spoken.length), 3);
    assert.notEqual(await page.evaluate(() => testSpeech.spoken.at(-1).text), homeTitle);
    await book.locator("[data-reading-key=stop]").click();
    assert.equal(await book.locator("[data-reading-key=stop]").isVisible(), false);
    assert.equal(await book.locator("[data-reading-key=listen]").getAttribute("aria-label"), "Read aloud");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.readingKey), "listen");
    await book.locator("[data-reading-key=listen]").click();
    await page.evaluate(() => testSpeech.spoken.at(-1).onerror({ error: "synthesis-failed" }));
    assert.equal(await book.locator("[data-reading-key=listen]").getAttribute("aria-label"), "Read aloud");
    assert.match(await page.locator("#site-banner-message").textContent(), /voice couldn’t play/);
    await page.locator("#site-banner-action").click();
    await page.evaluate(() => {
      let remaining = 500;
      while (document.querySelector(".book-overlay [data-reading-key=listen]").getAttribute("aria-pressed") === "true" && remaining-- > 0) {
        testSpeech.spoken.at(-1).onend();
      }
    });
    assert.equal(await book.locator("[data-reading-key=listen]").getAttribute("aria-pressed"), "false");
    assert.equal(await page.evaluate(() => testSpeech.spoken.some((item) => item.text === "References" || item.text === "Related ideas")), false);
  });

  await check("illustrations autoplay only when visible and the circular pause control holds a frame", async (page) => {
    await page.goto(origin + path + "#text");
    const button = page.locator(".article [data-animation-toggle]");
    await button.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector(".article [data-animation-toggle]").getAttribute("aria-pressed") === "true");
    const image = page.locator(".article [data-animation-src]");
    await image.evaluate((node) => node.decode());
    const before = await button.locator("..").boundingBox();
    assert.equal(await button.getAttribute("aria-label"), "Pause animation");
    assert.equal(await button.locator("svg").count(), 1);
    await button.click();
    assert.equal(await button.getAttribute("aria-label"), "Play animation");
    assert.equal(await page.locator(".article .animation-freeze").count(), 1);
    const after = await button.locator("..").boundingBox();
    assert.ok(Math.abs(before.height - after.height) < 2);
    await page.evaluate(() => scrollTo(0, 0));
    await button.scrollIntoViewIfNeeded();
    assert.equal(await button.getAttribute("aria-pressed"), "false");
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => document.querySelector(".article [data-animation-toggle]").getAttribute("aria-pressed") === "false");
  }, { reducedMotion: "no-preference" });

  await check("a failed autoplay leaves the poster readable and can be retried explicitly", async (page) => {
    await page.route("**/nearby-paths.webp", (route) => route.abort());
    await page.goto(origin + path + "#text");
    const button = page.locator(".article [data-animation-toggle]");
    await button.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector(".article [data-animation-src]").dataset.animationFailed === "true");
    assert.equal(await button.getAttribute("aria-pressed"), "false");
    assert.match(await page.locator(".article [data-animation-src]").getAttribute("src"), /nearby-paths\.png$/);
    await page.unroute("**/nearby-paths.webp");
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"), "true");
  }, { reducedMotion: "no-preference" });

  await check("reading still works when speech synthesis is unavailable", async (page) => {
    await page.addInitScript(() => Object.defineProperty(window, "speechSynthesis", { value: undefined }));
    await page.goto(origin + path);
    await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
    assert.equal(await page.locator("[data-reading-key=listen]").count(), 0);
    await page.locator(".book-next").click();
    await page.locator('.book-overlay[data-page="3"]').waitFor();
  });

  await check("the selection note key follows the focus endpoint in both directions", async (page) => {
    for (const mode of ["text", "book"]) {
      await page.goto(origin + path + (mode === "text" ? "#text" : ""));
      const root = page.locator(mode === "text" ? ".article-main" : ".book-overlay[data-layout-pending=false]");
      await root.waitFor();
      await page.evaluate(() => document.fonts.ready);
      for (const backwards of [false, true]) {
        const selectionTarget = root.locator(mode === "text" ? ".article-summary" : "[data-flow-id=cover-description]");
        await selectionTarget.waitFor();
        const caret = await selectionTarget.evaluate((el, backwards) => {
          const node = el.firstChild;
          const selection = window.getSelection();
          const tail = Math.min(node.textContent.length, 24);
          selection.setBaseAndExtent(node, backwards ? tail : 2, node, backwards ? 2 : tail);
          const range = document.createRange();
          range.setStart(node, selection.focusOffset);
          range.collapse(true);
          const rect = range.getBoundingClientRect();
          return { right: rect.right, top: rect.top };
        }, backwards);
        const note = root.locator(".selection-note");
        await note.waitFor();
        await page.waitForFunction(({ x, y, selector }) => {
          const box = document.querySelector(selector + " .selection-note").getBoundingClientRect();
          return Math.abs(box.x - x - 6) <= 3 && Math.abs(box.y - y) <= 3;
        }, { x: caret.right, y: caret.top, selector: mode === "text" ? ".article-main" : ".book-overlay" });
      }
    }
  });

  await check("both reading views contain the same text and concept animation", async (page) => {
    await page.goto(origin + path);
    const book = page.locator(".book-overlay[data-layout-pending=false]");
    await book.waitFor();
    const compare = await page.evaluate(() => {
      const bookBlocks = (prefix) => [...document.querySelectorAll(`.book-page [data-flow-id^="${prefix}"]`)]
        .filter((node) => node.matches("p,h3,h4,a,li")).map((node) => node.textContent);
      const animation = document.querySelector(".book-page [data-animation-src]");
      return {
        description: bookBlocks("cover-description").join(" ") === document.querySelector(".article-summary").textContent,
        sections: [...document.querySelectorAll(".article [id^=section-] h2")].every((heading) =>
          bookBlocks(heading.parentElement.id + "-title").join(" ") === heading.textContent),
        matchingMedia: animation?.dataset.animationSrc === document.querySelector(".article [data-animation-src]").dataset.animationSrc,
        matchingSources: [...document.querySelectorAll(".article [aria-labelledby=sources] a")].map((a) => a.href).every((href) =>
          [...document.querySelectorAll(".book-source-link")].some((link) => link.href === href)),
      };
    });
    assert.ok(Object.values(compare).every(Boolean), JSON.stringify(compare));
    await chooseStyle(page, "text");
    await page.locator("article.article").waitFor();
    const toggle = page.locator(".article [data-animation-toggle]");
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-pressed"), "true");
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  });

  await check("the three workspace views fill the area beside navigation on desktop and phone", async (page) => {
    await page.goto(origin);
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      let reference;
      for (const pane of ["appearance", "notes", "about"]) {
        const link = page.locator(`[data-pane=${pane}]`);
        await link.click();
        if (pane === "notes") await page.locator(".notes-editor[contenteditable=true]").waitFor();
        assert.equal(await link.getAttribute("aria-current"), "page");
        assert.equal(new URL(page.url()).hash, "#" + pane);
        const drawer = page.locator("#drawer[role=main]");
        const bounds = await drawer.boundingBox();
        const nav = await page.locator(".header-actions").boundingBox();
        if (pane === "appearance") {
          assert.equal(bounds.y, 0);
          assert.ok(bounds.x + bounds.width >= viewport.width - 20);
          if (viewport.width > 900) {
            const rail = await page.locator(".site-header").boundingBox();
            assert.equal(bounds.x, rail.x + rail.width);
            assert.equal(bounds.height, viewport.height);
          } else {
            assert.equal(bounds.x, 0);
            assert.ok(Math.abs(bounds.height - nav.y) <= 1);
          }
          reference = bounds;
        } else assert.deepEqual(bounds, reference);
      }
      await page.locator(".catalog-link").click();
      await page.locator("#drawer").waitFor({ state: "hidden" });
      await page.locator(".collection").waitFor();
      assert.equal(new URL(page.url()).hash, "#collection");
    }
  });

  await check("the notebook pane fits its writing tools on a narrow phone", async (page) => {
    await page.goto(origin + "#notes");
    const editor = page.locator(".notes-editor[contenteditable=true]");
    await editor.waitFor();
    const toolbar = page.locator(".notes-controls");
    assert.ok(await toolbar.evaluate((node) => node.scrollWidth <= node.clientWidth + 1));
    await toolbar.locator(".notes-color-select").selectOption("yellow");
    await toolbar.locator(".notes-size").selectOption("20");
    await editor.fill("A thought to return to.");
    await page.locator("#close-drawer").click();
    await page.locator("[data-pane=notes]").click();
    assert.equal(await editor.innerText(), "A thought to return to.");
    assert.equal(await toolbar.locator(".notes-size").inputValue(), "20");
    assert.equal(await toolbar.locator(".notes-color-select").inputValue(), "yellow");
    assert.equal(await page.locator("#drawer-tabs .notes-picker").getAttribute("data-layout"), "strip");
    assert.ok(await page.getByRole("button", { name: "Clear A thought to return to." }).isVisible());
    assert.ok(await page.locator(".notes-footer .notes-export").isVisible());
  }, { viewport: { width: 320, height: 568 }, hasTouch: true });

  await check("opening Book from the main Appearance workspace keeps the article route", async (page) => {
    await page.goto(origin + path + "#text");
    await page.locator("[data-pane=appearance]").click();
    await page.locator("#drawer.is-workspace").waitFor();
    await page.locator("[data-view-option=book]").click();
    await page.locator("#close-drawer").click();
    await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
    const url = new URL(page.url());
    assert.equal(url.pathname, "/" + path);
    assert.equal(url.hash, "#book");
  });

  await check("notebook tabs restore the last sheet, discard empty sheets, and export Markdown and ZIP", async (page) => {
    await page.goto(origin + "#notes");
    const editor = page.locator(".notes-editor[contenteditable=true]");
    const add = page.getByRole("button", { name: "New note" });
    const tabs = page.getByRole("tab");
    const saved = () => page.waitForFunction(() => document.querySelector(".notes-status")?.textContent === "Saved in this browser");
    await editor.waitFor();
    assert.equal(await tabs.count(), 1);
    await editor.fill("Workshop ideas");
    await add.click();
    assert.equal(await tabs.count(), 2);
    await tabs.first().click();
    assert.equal(await tabs.count(), 1);
    await add.click();
    await editor.fill("Reading list · 月");
    await saved();
    await page.reload();
    await editor.waitFor();
    assert.equal(await editor.innerText(), "Reading list · 月");
    const selected = page.getByRole("tab", { selected: true });
    assert.equal(await selected.textContent(), "Reading list · 月");
    await selected.press("Home");
    assert.equal(await editor.innerText(), "Workshop ideas");
    await selected.press("End");
    assert.equal(await editor.innerText(), "Reading list · 月");

    await page.getByText("Export", { exact: true }).click();
    const markdown = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download this note (.md)" }).click();
    assert.equal(await readFile(await (await markdown).path(), "utf8"), "Reading list · 月");
    const archive = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download notebook (.zip)" }).click();
    const zip = await archive;
    assert.equal(zip.suggestedFilename(), "theorama-notebook.zip");
    const bytes = await readFile(await zip.path());
    assert.equal(bytes.readUInt32LE(0), 0x04034b50);
    assert.ok(bytes.includes("Workshop ideas") && bytes.includes("Reading list · 月") && bytes.includes("notebook.json"));

    await editor.fill("");
    await tabs.first().click();
    assert.equal(await tabs.count(), 1);
    for (let number = 2; number <= 10; number++) {
      await add.click();
      await editor.fill(`Sheet ${number}`);
    }
    assert.equal(await tabs.count(), 10);
    await add.click();
    assert.match(await page.locator("#site-banner-message").textContent(), /All 10 note tabs are in use/);
    assert.equal(await tabs.count(), 10);
    await saved();
    await page.reload();
    await editor.waitFor();
    assert.equal(await tabs.count(), 10);
    assert.equal(await editor.innerText(), "Sheet 10");
  }, { viewport: { width: 390, height: 844 }, hasTouch: true });

  await check("desktop Notebook lists notes on the right and clears or deletes them from their tabs", async (page) => {
    await page.goto(origin + "#notes");
    const editor = page.locator(".notes-editor[contenteditable=true]");
    const list = page.locator(".notes-sidebar").getByRole("tablist");
    const add = page.getByRole("button", { name: "New note" });
    await editor.waitFor();
    assert.equal(await list.getAttribute("aria-orientation"), "vertical");
    assert.ok((await list.boundingBox()).x > (await editor.boundingBox()).x);
    const info = page.locator(".drawer-topbar").getByRole("button", { name: "Note formatting and storage information" });
    const menu = page.locator(".drawer-topbar .notes-export");
    const close = page.locator("#close-drawer");
    assert.ok((await info.boundingBox()).x < (await menu.boundingBox()).x);
    assert.ok((await menu.boundingBox()).x < (await close.boundingBox()).x);
    await info.hover();
    await page.getByRole("region", { name: "About your notes" }).waitFor();

    await editor.fill("First note");
    await add.click();
    await editor.fill("Second note");
    const selected = list.getByRole("tab", { selected: true });
    await selected.press("ArrowUp");
    assert.equal(await editor.innerText(), "First note");
    await list.getByRole("button", { name: "Clear First note" }).click();
    await page.getByRole("dialog", { name: "Clear the first note?" }).getByRole("button", { name: "Clear note" }).click();
    await page.waitForFunction(() => document.querySelector(".notes-editor").textContent === "");
    assert.equal(await list.getByRole("tab").count(), 2);
    assert.equal(await selected.textContent(), "Note 1");

    await list.getByRole("button", { name: "Delete Second note" }).click();
    const confirmation = page.getByRole("dialog", { name: "Delete this note?" });
    await confirmation.getByRole("button", { name: "Cancel" }).click();
    assert.equal(await list.getByRole("tab").count(), 2);
    await list.getByRole("button", { name: "Delete Second note" }).click();
    await confirmation.getByRole("button", { name: "Delete note" }).click();
    await list.getByRole("tab", { name: "Second note" }).waitFor({ state: "detached" });
    await page.waitForFunction(() => document.querySelector(".notes-status").textContent === "Saved in this browser");
    await page.reload();
    await editor.waitFor();
    assert.equal(await list.getByRole("tab").count(), 1);
    assert.equal(await list.getByRole("tab").textContent(), "Note 1");
  });

  await check("the desktop book notebook opens on the default note and switches via the header dropdown", async (page) => {
    await page.goto(origin + "#notes");
    const editor = page.locator(".notes-editor[contenteditable=true]");
    await editor.fill("Default sheet");
    await page.getByRole("button", { name: "New note" }).click();
    await editor.fill("Workspace sheet");
    await page.waitForFunction(() => document.querySelector(".notes-status").textContent === "Saved in this browser");
    await page.goto(origin + path);
    await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
    await page.locator(".book-notes").click();
    await editor.waitFor();
    const dropdown = page.locator(".drawer-topbar .notes-picker[data-layout=menu]");
    assert.equal(await editor.innerText(), "Default sheet");
    assert.equal(await dropdown.evaluate((node) => node.open), false);
    await dropdown.locator("summary").click();
    await dropdown.getByRole("tab", { name: "Workspace sheet" }).click();
    assert.equal(await editor.innerText(), "Workspace sheet");
    assert.equal(await dropdown.evaluate((node) => node.open), false);
    await page.locator("#close-drawer").click();
    await page.locator(".book-notes").click();
    await editor.waitFor();
    assert.equal(await editor.innerText(), "Default sheet");
    await page.goto(origin + "#notes");
    await editor.waitFor();
    assert.equal(await editor.innerText(), "Workspace sheet");
  });

  await check("notes follow the reader theme and preserve a custom color across reloads", async (page) => {
    await page.goto(origin + path);
    await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
    await page.locator(".book-theme").click();
    await page.locator("[data-theme-option=dusk]").click();
    await page.locator("#close-drawer").click();
    await page.locator(".book-notes").click();
    const drawer = page.locator("#drawer");
    await page.locator(".notes-editor[contenteditable=true]").waitFor();
    assert.equal(await drawer.getAttribute("data-note-theme"), "dusk");
    assert.equal(await drawer.getAttribute("data-note-color"), "theme");
    assert.equal(await drawer.evaluate((element) => getComputedStyle(element).backgroundColor), "rgb(37, 43, 38)");
    await page.locator(".notes-custom-color").fill("#286075");
    await page.waitForFunction(() => document.querySelector(".notes-status").textContent === "Saved in this browser");
    await page.reload();
    await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
    await page.locator(".book-notes").click();
    await page.locator(".notes-editor[contenteditable=true]").waitFor();
    assert.equal(await drawer.evaluate((element) => getComputedStyle(element).backgroundColor), "rgb(40, 96, 117)");
    await page.locator(".notes-swatch[data-note-color=theme]").click();
    assert.equal(await drawer.getAttribute("data-note-color"), "theme");
  });

  await check("missing book engine leaves the article readable and offers a retry", async (page) => {
    let fail = true;
    await page.route("**/page-flip.js", (route) => fail ? route.fulfill({ status: 503 }) : route.continue());
    await page.goto(origin + path);
    await page.locator("#site-banner-action").waitFor();
    await page.waitForFunction(() => location.hash === "#text");
    assert.match(await page.locator("#book-status").textContent(), /keep reading here/);
    assert.equal(await page.locator("main").evaluate((element) => element.inert), false);
    assert.equal(await page.locator("#site-banner-action").textContent(), "Reload to retry");
    fail = false;
    await page.locator("#site-banner-action").click();
    await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
  });

  await check("legacy hash opens the book and notes preserve the page, theme and focus", async (page) => {
    await page.goto(origin + "#idea/butterfly-effect");
    await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
    assert.equal(new URL(page.url()).pathname, "/" + path);
    await page.locator(".book-next").click();
    const book = page.locator(".book-overlay");
    await page.locator(".book-theme").click();
    await page.locator("[data-theme-option=dusk]").click();
    await page.locator("#close-drawer").click();
    const view = async () => [await book.getAttribute("data-page"), await book.getAttribute("data-book-theme")];
    const before = await view();
    await page.locator(".book-notes").click();
    await page.locator(".notes-editor[contenteditable=true]").waitFor();
    assert.equal(await book.evaluate((el) => el.inert), true);
    await page.keyboard.press("Escape");
    assert.deepEqual(await view(), before);
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains("book-notes")), true);
    await page.keyboard.press("Escape");
    assert.equal(await book.isVisible(), true);
    await page.locator(".book-close").click();
    await page.waitForURL(origin);
  });

  await check("simultaneous read marks in two tabs preserve both changes", async (page, context) => {
    const other = await context.newPage();
    await Promise.all([page.goto(origin), other.goto(origin)]);
    await Promise.all([
      page.locator("[data-read-toggle=butterfly-effect]").click(),
      other.locator("[data-read-toggle=entropy]").click(),
    ]);
    await page.waitForFunction(() => [...document.querySelectorAll(".read-status[aria-pressed=true]")].length === 2);
    await other.reload();
    await other.waitForFunction(() => [...document.querySelectorAll(".read-status[aria-pressed=true]")].length === 2);
  });

  await check("release updates wait for an unsaved note", async (page) => {
    await page.clock.install();
    await page.route("**/release.json", (route) => route.fulfill({ json: { version: "f".repeat(16) } }));
    await page.goto(origin);
    await page.locator("[data-pane=notes]").click();
    const editor = page.locator(".notes-editor[contenteditable=true]");
    await editor.waitFor();
    await page.evaluate(() => {
      IDBObjectStore.prototype.put = () => { throw new DOMException("Storage is full.", "QuotaExceededError"); };
    });
    await editor.fill("Keep this unsaved note.");
    await page.clock.runFor(800);
    await page.locator(".notes-alert").waitFor();
    await page.locator("#close-drawer").click();
    await page.clock.fastForward(5 * 60_000);
    await page.waitForFunction(() => document.getElementById("site-banner-action").textContent === "Load update");
    await page.locator("#site-banner-action").click();
    await page.waitForFunction(() => document.getElementById("site-banner-action").textContent === "Try update again");
    await page.locator("[data-pane=notes]").click();
    assert.equal(await editor.innerText(), "Keep this unsaved note.");
  });

  if (name !== "firefox") {
    await check("tapping the middle of a mobile book leaves the page in place", async (page) => {
      await page.goto(origin + path);
      await page.locator(".book-overlay[data-layout-pending=false]").waitFor();
      const spread = await page.locator(".book-spread").boundingBox();
      await page.touchscreen.tap(spread.x + spread.width * 0.55, spread.y + spread.height * 0.55);
      assert.equal(await page.locator(".book-overlay").getAttribute("data-page"), "1");
    }, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  }

  for (const test of ["notes", "pagination"]) {
    await check(`existing ${test} browser suite`, async (page) => {
      await page.goto(origin + `tests/${test}.html`);
      await page.waitForFunction(() => document.body.dataset.failed !== undefined || document.body.dataset.testStatus !== undefined);
      const failed = await page.locator("body").getAttribute("data-failed");
      const status = await page.locator("body").getAttribute("data-test-status");
      assert.ok(failed === "0" || status === "passed", await page.locator("#results").innerText());
    });
  }
} finally {
  await browser?.close();
  server.close();
  await rm(scratch, { force: true, recursive: true });
}
if (failures) process.exitCode = 1;
