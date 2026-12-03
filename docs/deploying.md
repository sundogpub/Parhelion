# Deploying Parhelion

Parhelion is a static site: an HTML page, one script, MathLive's stylesheet and fonts, and the logo. The
server stores nothing and computes nothing (see `notebooks-and-the-app.md`). Deploying means building
`app/release/` and having a web server serve it. Decision D040 records why it is done this way.

## One-time setup on the VPS (done 2026-12-03)

The VPS (Ubuntu) runs Caddy **in Docker**: the container `caddy`, defined in `/srv/caddy/docker-compose.yml`.
`/srv/caddy/Caddyfile` imports one file per site from `/srv/caddy/sites/*.caddy`, and the container mounts
`/var/www` from the host. The domain has a wildcard DNS record (`*.sdplearning.com` → the VPS), so a new
subdomain needs no DNS change; Caddy obtains its certificate on the first request.

1. **Node 22 or later.** It is installed through nvm for the deploying user (`node -v`). It is needed only to
   build; Caddy serves the result.
2. **The clone** is `/srv/parhelion`.
3. **The site folder** is `/var/www/parhelion`, owned by the deploying user (`/var/www` is writable by them).
4. **Caddy.** `/srv/caddy/sites/parhelion.caddy` serves `https://parhelion.sdplearning.com` from
   `/var/www/parhelion`, with the cache headers of `deploy/Caddyfile.example` (option A), the usual
   hidden-file block and its own access log, `/srv/caddy/logs/parhelion_access.log`.
   `sites/sdplearning.caddy` redirects `https://sdplearning.com/parhelion` to the subdomain.
   - Each site's `log` block adds a logger (`log0`, `log1`, …). The global `log access_default` in
     `/srv/caddy/Caddyfile` excludes them by name, so adding a site with a log means adding the next
     `http.log.access.logN` to that `exclude` line. fail2ban reads `/srv/caddy/logs/*_access.log`.
   - `/srv/caddy/Caddyfile` is bind-mounted as a single file. Edit it in place: an editor that saves by
     replacing the file leaves the container reading the old copy until it is recreated
     (`docker compose up -d --force-recreate caddy` in `/srv/caddy`). Files in `sites/` don't have this problem.
   - After a change, validate and reload without downtime:
     `docker exec caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile`, then
     `docker exec caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile`.

HTTPS is required: Open and Save with the browser's file picker only work on secure sites.

## Each release

Commit and push to GitHub. Then, on the VPS:

```
/srv/parhelion/deploy/deploy.sh
```

The script pulls, installs the exact dependency versions from `package-lock.json`, runs the unit tests,
builds `app/release/`, and copies it into `/var/www/parhelion`.

The unit tests include three wall-clock limits (100-cell notebook, three 1000-point curves, unit table).
They are deliberately loose (2 s, 5 s, 6 s) so they hold on the VPS, which is slow and shared, and they catch
only gross regressions, not the targets in the specs (300 ms, half a second). `npm test` runs at most three
test files at once: with no limit, CPU contention on the VPS pushed the curves test from about 1.5 s to 8 s.
Measured 2026-12-03. The deployed notebook computes in each visitor's browser, not on the server. Visitors get the new version on their
next page load; their work in progress is kept (autosave).

## Hosting notebooks for links

Notebooks open from links such as `https://parhelion.sdplearning.com/?open=…` (D041).

- **Help notebooks** ship in the build, under `help/`, so every deploy carries them. They are generated from the sources in `app/help-src/` by the build (`app/scripts/help.mjs`, D042); the generated `.smnb` files are not in the repository.
- **Never put other files in `/var/www/parhelion`.** Each deploy replaces that folder with the build.
- **The owner's own exercises** (for example a book's) live on `sdplearning.com`, say in `/srv/sdplearning/static/atmos-rad/hw/`. Parhelion's subdomain counts as another site, so the folder needs a header that lets Parhelion read it. In `/srv/caddy/sites/sdplearning.caddy`, inside the `sdplearning.com { … }` block:

  ```
  header /atmos-rad/hw/* Access-Control-Allow-Origin https://parhelion.sdplearning.com
  ```

  one line per folder of notebooks, then validate and reload Caddy (above). The link is then
  `https://parhelion.sdplearning.com/?open=https://sdplearning.com/atmos-rad/hw/plotting.smnb`.
- **Other sites:** GitHub Pages and files served raw from GitHub work as they are. Many course sites and Google Drive do not; students then get Parhelion's download-and-Open fallback.

## What the build produces

```
release/
  index.html                  the page (never cached long)
  dist/app.<hash>.js          the whole app, minified (≈5 MB, ≈1.5 MB as sent compressed)
  dist/THIRD-PARTY-LICENSES.txt
  vendor/                     MathLive's stylesheet and fonts
  brand/                      Sundog Publishing logo (not MIT licensed; see brand/NOTICE.md)
  LICENSE.txt
```

To try a release build locally: `cd app && npm run release && npx esbuild --servedir=release --serve=8767`,
then open http://localhost:8767/.
