# Obsidian Threads

A static HTML/CSS/JavaScript storefront. Node.js generates the publishable website from shared templates and product data; Nginx serves the result without Node or a backend.

## Run locally

Use Node.js 24 LTS (22 or newer is supported):

```powershell
npm.cmd ci
npm.cmd run dev
```

Open http://127.0.0.1:5510/. On Windows, `npm.cmd` avoids PowerShell execution-policy restrictions. On macOS/Linux or Git Bash, use `npm`. The server publishes only `dist/site`, with correct module MIME types and ordinary file-based URLs. Rebuild and restart after source edits; this server does not watch files.

For VS Code Live Server, first run `npm.cmd run build`, then open `dist/site/index.html` with Live Server. The old root HTML files are now generated output.

## Edit products and pages

- `src/data/products.json`: 114 distinct product records, keyed by the original URL slug. Names, decimal price strings, member prices, original photos, categories, collections, gallery layout, size preset, and listing presentation variants live here. Similar filenames remain distinct records. No product descriptions were invented.
- `src/data/pages.json`: route, title, ordered product-card IDs, card template, and presentation IDs. All product information lives in `products.json`. Existing listings sometimes use a different photo, capitalization, or price; named `presentations` preserve those differences there. Change a product's base details, then review any presentation variants for that product.
- `src/templates/products/`: shared sized and one-size product-detail layouts.
- `src/templates/`: shared document heads, headers, footers, category tabs, homepage menus, card variants, gallery arrangements, and size presets. Numbered variants preserve real differences in the original markup.
- `src/pages/`: 23 unique homepage, collection, contact, language, and compatibility page compositions. `{{> path.html}}` includes a shared template; `{{card0}}` selects a card from the page data.
- `assets/css/` and `assets/js/`: responsive styling and browser interactions. The white theme is preserved.
- `image/`: the two referenced local assets. Seven verified unused originals were removed during cleanup; the builder also excludes any future unreferenced images.
- `scripts/`: build, validation, audit, server, browser, and deployment tools.
- `reports/`: compact audit evidence, measurements, and the full file-change list.
- `dist/site/`: reproducible publishable output. Old deployment copies and archives were removed. The migration baseline, regression screenshots and test fixtures are ignored and never uploaded.

`renderPage()` loops through page selections to render cards. `renderProduct()` selects records by slug and applies shared detail/gallery/size templates. All 137 existing HTML URLs remain physical files, so direct navigation, search indexing, and Nginx refreshes work without rewrite rules or JavaScript redirects. The pre-existing desktop-named belts compatibility redirect is also retained. Existing runtime JavaScript continues to provide filtering, sorting, galleries, languages, menus, and the persistent shopping bag.

## Validate

```powershell
npm.cmd test
npm.cmd run test:deploy
npx.cmd playwright install chromium
npm.cmd run test:browser
node scripts/browser-real.mjs
npm.cmd run audit:assets
npm.cmd run audit:network
node scripts/measure.mjs
```

`test:deploy` needs Git Bash on Windows or Bash on Linux. It uses exported test doubles and makes no server connections. `test:browser` uses real Chromium with deterministic external image/font fixtures and the actual Bootstrap script/styles for comparisons. When `dist/baseline` exists, it compares 14 desktop/mobile screenshots and all page structures against the pre-migration site. `browser-real.mjs` separately checks representative pages with unmocked CDN photos and fonts. Detailed screenshots and large audit inventories stay in ignored `dist/`.

`npm test` builds every route, checks local links, anchors, stylesheet/module dependencies, template fields, and manifest integrity. Structural comparison deliberately allows nonvisual image loading/decoding hints. For deliberate future catalog or design edits, `npm.cmd test -- --skip-baseline` skips the migration snapshot comparison while retaining link, schema, and manifest checks. The optional network audit performs read-only HTTP requests; it is not a production deployment.

## GitHub Actions deployment

The workflow runs on pushes to `main` and uses the `production` GitHub Actions environment. Open **Settings → Environments → production** and add these under **Environment variables** before pushing the updated workflow.

| Name | Value |
| --- | --- |
| `SSH_HOST` | `139.180.153.97` |
| `SSH_PORT` | `22` |
| `SSH_USER` | `Meng` |
| `DEPLOY_PATH` | `/var/www/obsidian.threads` |
| `SITE_URL` | `http://139.180.153.97:81/` |

Keep the existing `SSH_PRIVATE_KEY` and `KNOWN_HOSTS` under **Environment secrets**. The workflow reads configuration variables through `vars` and SSH credentials through `secrets`. Host verification remains mandatory.

The workflow installs locked development dependencies, builds and validates the complete output, and uploads only the validated `dist/site` manifest. It checks for rsync on both the runner and production server before selecting it. Checksums avoid resending unchanged files when fresh checkouts or builds change timestamps. Existing ownership and permissions are retained; new rsync files use server umask 022. There is no `--delete` or automatic server cleanup. Files excluded from the new manifest can remain on the existing server harmlessly until separately reviewed.

If rsync is unavailable, the workflow falls back to the existing full SCP approach. In Actions > Run workflow, choose `transfer: scp` when the assignment requires SCP, or `rsync` to require rsync explicitly. The optional `browser_tests` input runs the comprehensive Chromium suite before SSH configuration. Routine pushes run the local link/data/manifest checks and offline deployment tests.

Real transfer statistics and elapsed seconds are written to the GitHub job summary. After upload, SSH verifies the SHA-256 of every published file, and HTTP verification checks every deployed URL, MIME type and exact file content. Authentication, transfer, checksum, and HTTP failures fail the job. No `deploy.ps1`, Nginx change, self-hosted runner, database, or application server is required.

## Commit and publish

Review the complete refactor first:

```powershell
git diff --stat
npm.cmd test
npm.cmd run test:deploy
git add -A
git diff --cached --stat
git commit -m "Generate static storefront from shared data and optimize deployment"
git push origin main
```

The push triggers production deployment. No commit or push is performed by the refactoring tools. For a manual deployment from a trusted Bash environment with the existing SSH identity and known-host entry, build and validate first, then export the values from the table above and run:

```bash
bash scripts/deploy.sh auto
node scripts/verify-http.mjs "$SITE_URL"
```

See [the refactoring report](reports/refactoring.md), [measurements](reports/metrics.json), and [file changes](reports/file-changes.json) for results and limitations.
