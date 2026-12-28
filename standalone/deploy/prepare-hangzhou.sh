#!/usr/bin/env bash
# Validate a candidate without enabling a virtual host or reloading Nginx.
set -euo pipefail
umask 077
template="$(dirname "$0")/deepocean.nginx.conf"
stage=/opt/deepocean/stage/ingress
main=/etc/nginx/nginx.conf
cert=/etc/letsencrypt/live/deepocean.fun
test "$(id -u)" = 0
test -f "$template"
test -r "$cert/privkey.pem"
openssl x509 -in "$cert/cert.pem" -noout -checkend 0
openssl verify -verify_hostname deepocean.fun -untrusted "$cert/chain.pem" "$cert/cert.pem"
if [[ -e /etc/nginx/conf.d/deepocean.fun.conf || -L /etc/nginx/conf.d/deepocean.fun.conf ]]; then
  echo 'Existing live virtual host: use nginx -t instead.' >&2
  exit 1
fi
install -d -m 0700 "$stage"
tmp=$(mktemp -d "$stage/check.XXXXXXXX")
trap 'rm -f -- "$tmp/site.conf" "$tmp/main.conf" "$tmp/test.log"; rmdir -- "$tmp"' EXIT
sed -e '1c# deepocean.fun - enable only after ICP approval' \
    -e 's/deepocean\.example\.com/deepocean.fun/g' \
    -e "s|/etc/nginx/ssl/deepocean/|$cert/|g" \
    -e 's/listen 443 ssl;/listen 443 ssl http2;/' \
    "$template" > "$tmp/site.conf"
test "$(grep -c 'server_name deepocean.fun;' "$tmp/site.conf")" = 2
awk -v site="$tmp/site.conf" '
  { print }
  $1 == "include" && $2 == "/etc/nginx/conf.d/*.conf;" {
    print "    include " site ";"
    seen++
  }
  END { if (seen != 1) exit 1 }
' "$main" > "$tmp/main.conf"
nginx -t -p /etc/nginx/ -c "$tmp/main.conf" 2>&1 | tee "$tmp/test.log"
if grep -Eqi 'conflicting server name|duplicate|ignored|\[warn\]' "$tmp/test.log"; then
  echo 'Nginx warnings need review before staging.' >&2
  exit 1
fi
mv -T "$tmp/site.conf" "$stage/deepocean.fun.conf"
echo "Checked $stage/deepocean.fun.conf (inactive)"
