# Deploying Parhelion

Parhelion is a static site: an HTML page, one script, MathLive's stylesheet and fonts, and the logo. The
server stores nothing and computes nothing (see `notebooks-and-the-app.md`). Deploying means building
`app/release/` and having a web server serve it. Decision D040 records why it is done this way.

## One-time setup on the VPS (Ubuntu, Caddy already serving sdplearning.com)

1. **Install Node 22 or later**, for example from NodeSource:
   `curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt install -y nodejs`.
   It is needed only to build; Caddy serves the result.
2. **Clone the repository** as your ordinary user, for example into `~/parhelion`. For a private GitHub
   repository, add a read-only deploy key first (GitHub › repository › Settings › Deploy keys).
3. **Make the site folder** and give it to that user:
   `sudo mkdir -p /var/www/parhelion && sudo chown $USER /var/www/parhelion`.
4. **Configure Caddy** from `deploy/Caddyfile.example`. Use option A if the app is the whole site, or
   option B to serve it under a path such as `/notebook/`. Check the file with
   `caddy validate --config /etc/caddy/Caddyfile`, then run `sudo systemctl reload caddy`. Caddy
   already handles HTTPS. HTTPS is required: Open and Save with the browser's file picker only work on
   secure sites.

## Each release

On your computer, commit and push to GitHub. Then, on the VPS:

```
~/parhelion/deploy/deploy.sh
```

The script pulls, installs the exact dependency versions from `package-lock.json`, runs the unit tests,
builds `app/release/`, and copies it into `/var/www/parhelion`. Visitors get the new version on their
next page load; their work in progress is kept (autosave).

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
