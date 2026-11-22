# Obsidian Threads

Obsidian Threads is a static fashion storefront built with HTML, CSS, and JavaScript. It needs no build step or package installation.

## Run locally

1. Open the repository folder in VS Code.
2. Start **Live Server** from `index.html` or click **Go Live**.
3. Open [http://127.0.0.1:5500/index.html](http://127.0.0.1:5500/index.html) if a browser tab doesn't open. Use the port shown in VS Code if Live Server chooses another one.

Serve the site over HTTP so the browser can load its JavaScript modules.

## Deploy to Vultr

From the project folder in a PowerShell terminal on Windows, with Node.js 20+ and OpenSSH installed:

```powershell
& (Get-Process -Id $PID).Path -NoProfile -ExecutionPolicy RemoteSigned -File .\deploy.ps1
```

Use the existing SSH identity and trusted host entry for `Meng@139.180.153.97`. The script uses SCP to upload a clean staging directory, then publishes the staged files into `/var/www/obsidian.threads`. It sets the site directories to `0755`, publishes files as `0644`, and verifies the status, MIME type, and bytes of every deployed file at [the live site](http://139.180.153.97:81/). It leaves unrelated files and Nginx configuration alone. Add `-PrepareOnly` to stage a clean directory without connecting.

The original upload set the asset and page directories to `0500`. Nginx's `www-data` workers could read the homepage but could not traverse those directories. The existing port 81 server block, website root, and `try_files $uri $uri/ =404` are appropriate for this site. Keep the normal Nginx MIME mappings enabled in the `http` configuration. The script attempts `nginx -t` and does not reload Nginx for static file updates.

Nginx also reported a duplicate port 81 server name because `obsidian-threads~` is in `/etc/nginx/sites-enabled/` alongside the intended configuration. If you clean up that warning, keep the backup outside `sites-enabled`, run `sudo /usr/sbin/nginx -t`, then reload Nginx only after the test passes.

If the SSH user needs to enter a sudo password for the configuration test, run it interactively:

```powershell
ssh -t -p 22 Meng@139.180.153.97 "sudo /usr/sbin/nginx -t"
```

Pass `-RequireNginxTest` when the deployment account can run that test without prompting and you want it to block deployment on failure. If using a manual upload instead, keep the full staged directory structure and set the published directories and files to the modes above.

## GitHub Actions

Commit the source, including `assets/`, `deploy.ps1`, `scripts/`, and `.github/workflows/deploy-vultr.yml`. The workflow runs on pushes to `main` and uses the same upload and verification steps. In the repository's `production` environment, configure:

- `VULTR_SSH_PRIVATE_KEY` — the private key for an authorized deployment identity. Keep it in the secret store.
- `VULTR_KNOWN_HOSTS` — the server's verified OpenSSH known-host entry. Obtain it from an already trusted connection or verify it against the host key fingerprint in the Vultr console.

The workflow requires the webroot and existing site files to be owned by the deployment user. Restrict the production environment to `main`. Do not commit keys or copy them into the website directory.

## Project layout

| Path | Purpose |
| --- | --- |
| `index.html` | English homepage |
| `category/` | Main collections, Khmer homepage, and contact page |
| `item/` | Collection listings and featured products |
| `product/` | Product details, prices, sizes, and photos |
| `assets/css/` | Shared storefront styles and contact page styles |
| `assets/js/` | Shared interface helpers, navigation, catalog interactions, and bag logic |
| `image/` | Local photos and icons |

Edit product details in `product/` and update any corresponding cards in `index.html`, `category/`, or `item/`. The bag saves to browser storage. The contact form opens a draft in the visitor's email app.
