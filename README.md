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
- `scripts/`: three required build helpers (`build.mjs`, `render.mjs`, `lib.mjs`) and one local preview helper (`serve.mjs`).
- `dist/site/`: generated HTML, CSS, JavaScript and images ready for deployment. This output is ignored by Git and recreated by the build.

`renderPage()` loops through page selections to render cards. `renderProduct()` selects records by slug and applies shared detail/gallery/size templates. All 137 existing HTML URLs remain physical files, so direct navigation, search indexing, and Nginx refreshes work without rewrite rules or JavaScript redirects. The pre-existing desktop-named belts compatibility redirect is also retained. Existing runtime JavaScript continues to provide filtering, sorting, galleries, languages, menus, and the persistent shopping bag.

## Build

```powershell
npm.cmd run build
```

This generates all 137 HTML routes and copies the required CSS, JavaScript and images into `dist/site/`. Keep the three build scripts: the product pages are generated from JSON and shared templates. `serve.mjs` supports `npm.cmd run dev`. The separate audit, test and deployment scripts have been removed.

## GitHub Actions deployment

The workflow runs on pushes to `main` and uses the `production` GitHub Actions environment. Open **Settings → Environments → production** and add these under **Environment variables** before pushing the updated workflow.

| Name | Value |
| --- | --- |
| `SSH_HOST` | `139.180.153.97` |
| `SSH_PORT` | `22` |
| `SSH_USER` | `Meng` |
| `DEPLOY_PATH` | `/var/www/obsidian.threads` |

Keep the existing `SSH_PRIVATE_KEY` and `KNOWN_HOSTS` under **Environment secrets**. The workflow reads configuration variables through `vars` and SSH credentials through `secrets`. Host verification remains mandatory.

The simplified workflow follows the classroom example: checkout, list files, build the website, then deploy directly using SCP inside `deploy.yml`. It uploads only `dist/site/index.html`, `assets/`, `category/`, `item/`, `product/`, and `image/` to `DEPLOY_PATH`. The build runs `npm ci` followed by `npm run build`.

The workflow builds and uploads only, following the screenshot's simple SCP approach. It has no HTTP verification or browser-test step. It keeps SSH host verification enabled through `KNOWN_HOSTS`, removes its temporary SSH key after SCP, and does not delete server files. Check the public website manually after deployment.

SCP copies the complete built website on every deployment. Rsync selection, browser-test inputs and external deployment scripts have been removed for simplicity. There are no server credentials in the repository.

## Commit and publish

Review the complete refactor first:

```powershell
git diff --stat
npm.cmd run build
git add -A
git diff --cached --stat
git commit -m "Generate static storefront from shared data and optimize deployment"
git push origin main
```

The push triggers the `production` deployment. You can also use Actions > Obsidian Threads CI/CD > Run workflow. No commit, push or deployment is performed by the local build.
