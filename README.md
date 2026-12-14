# Theorama

Theorama is a field guide to big ideas. The catalog, subject pages, and full articles are generated as HTML. The animated book, search, appearance controls, and local notes load in the browser.

## Preview and verify

- Use Node.js 20 or newer. `npm run dev` builds the site and serves it at [127.0.0.1:5173](http://127.0.0.1:5173). Run `npm run build` again after content or code changes.
- Run `npm run check` for source and content validation, and `npm test` for static output, invalid content, and catalog scaling checks.
- Run `npm run test:browser` with Playwright installed. Set `PLAYWRIGHT_MODULE` if it is installed outside this project and `TEST_BROWSER` to select Chromium, Firefox, or WebKit. The GitHub workflow runs all three.
- Open [the pagination checks](http://127.0.0.1:5173/tests/pagination.html) and [the notes checks](http://127.0.0.1:5173/tests/notes.html) directly in the development preview.

## Read and browse

- Use the catalog, subject links, and numbered pages with any connection. Search and **Hide read** use a compact catalog index when requested. **Draw an idea** respects the active filters. The subject index lists the number of ideas in each subject and folds away on small screens. Switch between cards and a compact list in the collection toolbar. The site remembers your choice.
- The animated book is the initial default. Choose **Book** or **Article** under **The style** in Appearance. Style changes apply when the panel closes and keep the reading passage. Reading style, lettering, and text size are changed only in Appearance, available from the reader’s theme icon. The Clean, Bookish, and Cursive names use their actual fonts; the animated style tiles preview the selected font and 15–24 px text size. The settings interface keeps the system font. Cursive uses the self-hosted Caveat font.
- Both views share reading controls. On desktop, a red Close button leads the rail and the book keeps a bounded page proportion. On mobile, tap the chevron at the right of the title to open the controls below it. The book fills the space beneath the title. Swipe left for the next page or right for the previous page, or use the page arrows. Use your device’s Back gesture or button to return to the collection.
- Clicking outside the book or pressing Escape leaves it open. Use Close or browser Back to leave; selecting Article in Appearance deliberately changes the reading style.
- **Read aloud** uses the browser’s speech service and prefers an enhanced or natural voice when available. Pause, resume, and stop work across both reading views. Available voices and their quality depend on your device. The button appears only when the browser supports speech synthesis.
- The book shows its opening screen while it loads. **Read as text** is available immediately. If startup fails, the full article and a retry are available. The book keeps the cover and its credit together, remembers the reading passage in this browser tab, and puts references on a dedicated final page.
- The homepage uses the device's calendar date to shuffle tiles and their palettes. The **Daily draw** is the first illustrated card in the collection. Its **Read this idea** link opens your chosen reading style. It walks through every idea once before repeating. Adding or removing ideas recalculates the cycle. The static catalog stays available when daily data cannot load.
- Illustrated animations play automatically while visible, except with reduced motion or data saving enabled. The circular play/pause button follows the reading theme. Pause holds the current frame; Play restarts raster motion. Hidden pages stop animating, and a failed animation leaves its poster readable.
- The main navigation opens Collection, Notebook, About, and Appearance in the workspace beside the desktop rail or above the phone dock. Reader controls open Notebook and Appearance over your current passage.
- The Notebook supports up to ten sheets. On desktop, tabs sit to the right of the writing area. The book's Notebook opens on the first sheet and shows the other sheets in its header dropdown. Phones keep the horizontal tab strip. Tabs use the first line of each note as their label. Use × to delete a sheet or clear the first sheet while keeping its tab. Other empty sheets drop away when you switch tabs. The main Notebook remembers your last selected sheet, and selected passages from the book go into the default sheet. Each sheet supports simple Markdown, plain-text paste, its own appearance, and up to 20,000 characters. **Export** downloads the current sheet as Markdown or the whole notebook as a ZIP with the Markdown files and a settings manifest.
- Notes save as you type. A storage failure or conflict shows recovery controls. Clearing site data can remove notes. Read marks and site appearance also stay in this browser.

## Build for production

```sh
SITE_URL=https://theorama.example/ npm run build:production
```

- Set `SITE_URL` to the real public HTTPS address. Include the public subdirectory in that address when deploying under one. Local builds without `SITE_URL` discourage indexing.
- Publish only `dist/` on a static host. Serve directory index files, forward HTTP to HTTPS, and return `404.html` with status 404 for unknown routes. The output includes `sitemap.xml`, `robots.txt`, and canonical article URLs.
- Apply the generated `_headers` rules or translate them to the host’s configuration. Versioned assets use immutable caching. The release manifest bypasses caches so an open page can offer **Load update**. Enable gzip or Brotli on the host.
- Enable atomic deployments and retain the last good deployment. On GitHub, setting the repository variable `SITE_URL` enables a production artifact on verified main builds. Publishing the Cloudflare Worker uses the tag-only release workflow below.
- After deployment, check the public homepage, a direct article link, a missing URL, cache headers, and `sitemap.xml`. Verify the domain and submit the sitemap in Search Console.
- Before enabling ads, reserve layout space and confirm publisher and consent requirements. Keep notes isolated from third-party scripts that run with access to same-origin storage.

## Cloudflare releases

Production address: <https://theorama.karplabs.in/>. The `theorama` Worker serves the generated `dist/` as static assets, including custom 404 responses and the generated cache and security headers. Manage the custom domain in the Cloudflare dashboard; the Wrangler configuration deliberately omits routes and disables `workers.dev` and preview URLs so releases preserve that dashboard-managed domain.

The `.github/workflows/deploy.yml` workflow runs only when a tag is pushed. It checks that the tagged commit belongs to `main`, validates the source, runs the build tests, builds with the production address, and deploys that exact commit. Ordinary branch commits and pull requests do not deploy. The separate verification workflow can still run on commits and pull requests.

Before the first release, create the Worker and attach its custom domain in the Cloudflare dashboard. Disable Cloudflare's automatic production and preview builds so that GitHub Actions is the only release trigger. Add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` as GitHub Actions repository secrets, scoped to the owning Cloudflare account and the deployment permissions needed by this static Worker. Keep their values out of source and documentation.

After those settings are verified, create an annotated tag on the approved `main` commit and push that tag:

```sh
git tag -a v0.1.0 -m "Theorama v0.1.0"
git push origin refs/tags/v0.1.0
```

Use a new tag for each release and do not move a published tag. Wait for **Deploy Theorama release** to succeed, then check the homepage, a direct article URL, a missing URL, `sitemap.xml`, and cache headers. A failed validation or deployment leaves the last successful release live.

## Source files

- `content/ideas/<slug>/` contains each idea’s `idea.json` and its optional `media/` directory. See [CONTRIBUTING.md](CONTRIBUTING.md) for the format and the agent review workflow.
- `scripts/build.mjs` generates pages, the searchable catalog, per-idea reader data, and a versioned public release. Development and production use the same content validator.
- `src/js/` contains the catalog, article controls, overlay manager, notifications, reader, and local notes. `page-turner.js` adapts the vendored StPageFlip engine.
- `src/styles/` contains the base site styles and shared themes, with separate book and notes styles. `assets/fonts/` contains WOFF2 fonts and their open licenses.
