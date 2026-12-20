#!/usr/bin/env bash
# One-time setup of meta-budget-flow on an Ubuntu/Debian VPS (run as root).
# Usage: bash setup.sh <domain> <path-to-app-tarball>
set -euo pipefail
DOMAIN="${1:?domain required}"; TARBALL="${2:?tarball required}"
APP_DIR=/opt/meta-budget-flow

# Safety: refuse to run if another web server already owns ports 80/443 (e.g. admin.maxsell.uz on this VPS).
if command -v ss >/dev/null; then
  BUSY=$(ss -ltnp 2>/dev/null | awk '$4 ~ /:(80|443)$/ && $0 !~ /caddy/ {print $0}')
  if [ -n "$BUSY" ]; then echo "Ports 80/443 are used by another service:"; echo "$BUSY"; echo "Add a reverse-proxy rule for $DOMAIN -> 127.0.0.1:3000 there instead, then rerun with SKIP_CADDY=1."; [ "${SKIP_CADDY:-0}" = 1 ] || exit 1; fi
fi
if ss -ltn 2>/dev/null | awk '$4 ~ /:3000$/' | grep -q .; then echo "Port 3000 busy; set PORT in /etc/meta-budget-flow.env and the proxy accordingly" >&2; fi

apt-get update -y
apt-get install -y curl ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
if [ "${SKIP_CADDY:-0}" != 1 ] && ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi

id mbf >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin mbf
mkdir -p "$APP_DIR"
tar -xzf "$TARBALL" -C "$APP_DIR"
chown -R mbf:mbf "$APP_DIR"

if [ ! -f /etc/meta-budget-flow.env ]; then
  cat > /etc/meta-budget-flow.env <<ENV
NODE_ENV=production
PORT=3000
HOST=127.0.0.1
APP_URL=https://$DOMAIN
SUPABASE_URL=https://zgyzubhldbdrcjjdaqsu.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_PcLlSXCYOvYBCdEkpza7yw_NbD72Wn-
SUPABASE_SERVICE_ROLE_KEY=
CRON_SECRET=$(head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 40)
ENV
  chmod 600 /etc/meta-budget-flow.env
  echo ">>> Fill SUPABASE_SERVICE_ROLE_KEY in /etc/meta-budget-flow.env, then: systemctl restart meta-budget-flow"
fi

cat > /etc/systemd/system/meta-budget-flow.service <<UNIT
[Unit]
Description=meta-budget-flow
After=network.target
[Service]
User=mbf
WorkingDirectory=$APP_DIR
EnvironmentFile=/etc/meta-budget-flow.env
ExecStart=/usr/bin/node $APP_DIR/.output/server/index.mjs
Restart=always
[Install]
WantedBy=multi-user.target
UNIT

if [ "${SKIP_CADDY:-0}" != 1 ]; then
  touch /etc/caddy/Caddyfile
  if ! grep -q "^$DOMAIN" /etc/caddy/Caddyfile; then
    printf '\n%s {\n  reverse_proxy 127.0.0.1:3000\n}\n' "$DOMAIN" >> /etc/caddy/Caddyfile   # append, never overwrite
  fi
fi

# Telegram cron: daily PDF 03:30 UTC, branch showcase 05:00 UTC
cat > /etc/cron.d/meta-budget-flow <<CRON
30 3 * * * root . /etc/meta-budget-flow.env; curl -fsS -X POST -H "Authorization: Bearer \$CRON_SECRET" -H "Content-Type: application/json" -d '{"kind":"daily"}' http://127.0.0.1:3000/api/public/telegram/cron >/dev/null
0 5 * * * root . /etc/meta-budget-flow.env; curl -fsS -X POST -H "Authorization: Bearer \$CRON_SECRET" -H "Content-Type: application/json" -d '{"kind":"showcase"}' http://127.0.0.1:3000/api/public/telegram/cron >/dev/null
CRON

systemctl daemon-reload
systemctl enable --now meta-budget-flow
if [ "${SKIP_CADDY:-0}" != 1 ]; then systemctl enable --now caddy; systemctl reload caddy || systemctl restart caddy; fi
echo "Done: https://$DOMAIN"
