#!/usr/bin/env bash
# Build and publish Parhelion on the server (D040). Run from anywhere inside the clone:
#   deploy/deploy.sh            pull, build, publish to /var/www/parhelion
#   SITE_DIR=/srv/x deploy/deploy.sh
# Needs git, Node (22 or later) and rsync; SITE_DIR must be writable by the user running this.
set -euo pipefail

SITE_DIR="${SITE_DIR:-/var/www/parhelion}"
REPO="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
cd "$REPO"

git pull --ff-only
cd app
npm ci --no-audit --no-fund
npm test
npm run release

# --delay-updates and --delete-after keep the old version whole until the new one is complete,
# so a visitor never gets a page whose script is missing.
mkdir -p "$SITE_DIR"
rsync -a --delete-after --delay-updates release/ "$SITE_DIR/"
echo "Published $(node -p "require('./package.json').version") ($(git rev-parse --short HEAD)) to $SITE_DIR"
