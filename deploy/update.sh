#!/usr/bin/env bash
# Update app + add zinnur.maxsell.uz to Caddy. Usage: bash update.sh /root/app2.tgz
set -euo pipefail
APP_DIR=/opt/meta-budget-flow
systemctl stop meta-budget-flow
rm -rf "$APP_DIR/.output"
tar -xzf "$1" -C "$APP_DIR"
chown -R mbf:mbf "$APP_DIR"
if ! grep -q "zinnur.maxsell.uz" /etc/caddy/Caddyfile; then
  sed -i 's#^maxsell.uz, www.maxsell.uz, erp.maxsell.uz {#maxsell.uz, www.maxsell.uz, erp.maxsell.uz, zinnur.maxsell.uz {#' /etc/caddy/Caddyfile
fi
caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 && systemctl reload caddy
systemctl start meta-budget-flow
sleep 2; systemctl is-active meta-budget-flow; grep -n zinnur /etc/caddy/Caddyfile
