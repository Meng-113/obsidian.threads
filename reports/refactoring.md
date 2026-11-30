# Obsidian Threads refactoring report

Completed locally on 2026-11-23. The current branch and Git history were preserved. No commit, push, production upload, Nginx change, or server deletion was performed.

## Findings and implementation

The original site maintained 114 separate product implementations and repeated navigation, document heads, footers, category tabs, product cards and prices across 137 HTML routes. The README described deployment scripts and secret names that no longer matched the working workflow. SCP copied every deployable file on every push. Ignored deployment copies and archives existed in `dist/`; none were tracked by Git.

The refactor uses a build-time Node.js generator. It renders ordinary static HTML at every original URL, which preserves deep links, refreshes, SEO text and Nginx compatibility without a backend or rewrite rules. The original 137 HTML source files were removed only after every generated route passed a meaningful DOM comparison against a captured baseline. The seven verified unused local images were removed in the follow-up cleanup. Old deployment snapshots, archives and temporary logs were also removed.

The white theme requested immediately before this task is the baseline. CSS, typography, colors, spacing and responsive rules were retained. Existing product names, prices, images, sizes, contact details and Khmer content were preserved. Source templates are readable; generated HTML removes unnecessary inter-tag whitespace. Secondary product-gallery fallback images now use lazy loading and asynchronous decoding. Product photos were not recompressed or replaced.

## Structure and centralized data

```text
src/
  data/products.json          # 114 product records and 117 listing presentation variants
  data/pages.json             # 23 routes with ordered product/presentation/template IDs
  pages/                     # unique homepage, collection, contact and compatibility compositions
  templates/
    products/                # sized and one-size detail templates
    cards/                   # original card markup variants
    headers/ footers/ heads/  # shared site chrome
    tabs/ menus/             # collection navigation and homepage menus
    galleries/ sizes/        # gallery arrangements and two size presets
assets/css/                  # preserved shared styles
assets/js/                   # existing runtime modules; delegated shopping-bag actions
image/                       # two referenced local assets
scripts/                     # build, validation, audit, test and deployment tools
reports/                     # compact evidence and complete change inventory
dist/site/                   # ignored, reproducible output uploaded to Nginx
```

`renderPage()` loops through page card selections, and `renderCard()` selects a product by its original slug plus a named presentation. `renderProduct()` loops through original image URLs and selects shared detail, gallery and size templates. Three shared tab definitions replace 19 copies; the builder selects the correct active link for each route. Header, footer, menu and card variants retain real differences between the English homepage, storefront, contact page and Khmer homepage.

All product information is in `src/data/products.json`. Page data contains IDs and order rather than copied product fields. The original listings contain 34 regular-price differences and 59 member-price differences across card placements, plus different capitalization, image views and requested image widths. These are preserved in 117 reusable presentation variants instead of silently changing the existing business information. Seven products were not directly included in a main category page in the original site; their existing collection memberships and URLs remain intact rather than inventing a new association. Similar slugs were never merged. Existing pages do not provide product descriptions, so none were invented.

The existing runtime modules already share collection search, sorting, galleries, language switching and drawers. Shopping-bag controls now use one delegated listener rather than recreating three listeners per bag row after every quantity change. Bounded gallery listeners and the CSS cascade were retained: removing them merely because markup or selectors look similar could change functionality or layout. No browser runtime dependencies were added. Locked development dependencies are the HTML parser and browser test tools.

## Measured results

Raw file bytes, without compression:

| Measurement | Before | After |
| --- | ---: | ---: |
| Maintained source files | 162 | 106 |
| Maintained source bytes | 1,335,588 | 377,648 |
| Deployable files | 159 | 152 |
| Deployable bytes | 1,329,309 | 898,308 |
| Product URLs | 114 | 114 |
| All HTML routes | 137 | 137 |

Maintained source is reduced by 71.72%; deployment bytes by 32.42%. Source measurements include templates, original local assets, build/test scripts, package files, README and workflow. They exclude generated audit reports, ignored `dist/`, `node_modules`, Git metadata and IDE files. [metrics.json](metrics.json) also provides totals including the audit reports, so documentation overhead is visible rather than hidden. The baseline used the current working-tree white theme and is recorded in [baseline.json](baseline.json).

A checksum-manifest simulation of one CSS edit changes one file containing 947 bytes; an unchanged build changes zero file contents. The old SCP step copied 1,329,309 bytes of source content each time. The SCP fallback now copies 898,308 bytes. These are content-byte comparisons, not measured SSH wire traffic or actual rsync timings.

An authenticated production SSH session was unavailable during the refactor audit. Before/after production deployment timings and installed server rsync status could not be measured. The next GitHub run checks rsync on both machines and records actual transfer statistics and elapsed seconds in the job summary. Added build and validation time can affect total workflow duration; an end-to-end speedup is not claimed without a real run.

## Deployment behavior

The workflow remains `.github/workflows/deploy.yml`, triggered by pushes to `main`, using `production`, `SSH_PRIVATE_KEY`, `KNOWN_HOSTS`, mandatory host-key verification and `/var/www/obsidian.threads`. Node runs only on the developer machine or GitHub runner; Nginx serves the generated static output on port 81.

A validated SHA-256 manifest allowlists the entire publishable tree. The build excludes development files, reports, credentials, private keys, `.git`, `.vscode`, package dependencies and old deployment archives. Rsync uses content checksums so new checkout/build timestamps do not trigger a complete upload. It keeps existing file ownership and permissions; new files use remote umask 022. It does not use `--delete`. Unrelated server files and old excluded files remain untouched. A separately reviewed cleanup would be needed to remove old unused files from the server.

If rsync is missing on the runner or server, automatic mode falls back to the existing six-root SCP upload. Manual workflow dispatch supports explicit `scp` for the lecturer's assignment, or `rsync` to fail rather than fall back. The assignment-compatible SCP option transfers the full built site; it cannot provide rsync's content-based incremental behavior. After upload, SSH checks every file hash, and HTTP verification checks every manifest URL, exact content and MIME type. No PowerShell deployment script or self-hosted runner is required.

The rsync options follow its [official manual](https://www.samba.org/ftp/rsync/rsync.html). Node provisioning uses the official [setup-node action](https://github.com/actions/setup-node).

## Test evidence

- `npm.cmd test`: passed. All 114 product records and 137 routes built; all 137 pages matched meaningful baseline DOM, allowing nonvisual loading/decoding hints; 3,396 local links, anchors and resources passed; stylesheet/module references and output hashes passed. Duplicate/case-conflicting routes and malformed product data are rejected.
- `npm.cmd run test:deploy`: passed four offline Bash scenarios: available rsync, automatic SCP fallback, explicit assignment SCP, and explicit rsync unavailable. Test doubles block all real SSH/SCP/rsync calls. These test script behavior, not an actual server transfer.
- `node scripts/verify-http.mjs http://127.0.0.1:5515/`: passed 152/152 local HTTP status, MIME and exact-content checks, including every product URL.
- Chromium regression suite: passed 137 direct page visits and 137 refreshes; every product name, price and gallery checked. Search, no-result state, price sorting, size validation, gallery controls, bag quantities, persistence, removal, one-size items, mobile menus, Bootstrap homepage menu and Khmer switching passed. Zero JavaScript page errors and zero local HTTP 404/403 responses were recorded.
- Fourteen full-page screenshot pairs matched exactly at desktop width 1440 and mobile width 390 across home, clothing, shoes, accessories, product, Khmer and contact pages. Photography/font fixtures make these comparisons deterministic; actual Bootstrap JavaScript and CSS were used. Screenshots are in ignored `dist/screenshots/`.
- The original local image audit found nine images, no duplicates and none over 500 KB. Seven verified unused images were subsequently removed. The current audit finds two referenced images and zero unused images. No unverified asset deletion or conversion was performed.
- Read-only network audit: 439 external image/style/script HEAD requests returned 200. A preconnect origin was excluded because it is not an actual resource request. Seven representative requests against the existing public server deployment returned HTTP 200, including all main categories, a product, CSS and JavaScript. These inspect the currently deployed site, not this local refactor.
- Unmocked Chromium: white backgrounds and page JavaScript worked on home, a product and Khmer pages, but the complete image test did **not** pass. Fourteen H&M image requests were blocked by Chromium `net::ERR_BLOCKED_BY_ORB`; broken image counts were 9, 5 and 3 on the three pages, including repeated/hidden gallery images. HTTP HEAD success does not prove browser image delivery. The original photo URLs were retained; an unverified thumbnail-resizing change was withdrawn. See [real-browser.json](real-browser.json).
- Syntax checks passed for every browser JavaScript module and Node script; Bash deployment syntax and Git whitespace checks passed.

## Remaining limitations and next deployment

The original mobile homepage shows horizontal overflow in the deterministic fixture comparison at width 390, before and after the refactor. No new overflow was introduced on the seven representative pages. This original layout behavior was retained to honor the design-preservation requirement. The real CDN image delivery issue requires separate investigation or properly authorized local hosting of the same original photos. No replacement photography or invented product data was introduced.

The full new site has not been uploaded, so new-code refreshes through production Nginx, actual production rsync behavior, ownership/permission outcomes and end-to-end CI timing remain unverified until the next authenticated workflow run. The existing Nginx architecture and URL paths are unchanged. The local HTTP and browser tests cover the generated tree without custom fallback routing.

For the complete added, removed and modified file list, see [file-changes.json](file-changes.json). It records 137 removed legacy source HTML files, the shared sources and tools added, workflow/README/ignore changes, bag delegation, and the earlier white-theme restoration. Git history was preserved. Verified obsolete ignored deployment archives were removed in the follow-up cleanup.

Review and publish from PowerShell:

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run test:deploy
npx.cmd playwright install chromium
npm.cmd run test:browser
git diff --stat
git add -A
git diff --cached --stat
git commit -m "Generate static storefront from shared data and optimize deployment"
git push origin main
```

The push triggers the existing production environment. For an assignment demo, use Actions > Run workflow > `transfer: scp`. Run locally with `npm.cmd run dev`, then open `http://127.0.0.1:5510/`. Source pages are now under `src/pages/`; Live Server should open `dist/site/index.html` after a build.

## Follow-up cleanup

At the user's request, removed seven unreferenced local images, the obsolete one-time baseline/import scripts, the redundant duplicate-favicon head, four old deployment-copy directories, a deployment archive, old audits and temporary logs. The identical document heads now share `heads/storefront.html`. All remaining templates are reachable from the page/product data. The desktop-named belts page remains a working compatibility redirect. Build/deployment checks and all 137 meaningful baseline page comparisons passed again after cleanup. See [cleanup.json](cleanup.json) for counts and reasons. The migration baseline and regression screenshots remain useful test evidence.
