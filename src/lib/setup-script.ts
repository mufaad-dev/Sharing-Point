import { proxyFile, type ProxyOptions } from "./proxy-config";

/** Paths go into the script as they are, so they can only have characters that mean nothing to a shell. */
export const cleanPath = (path: string) => path.replace(/[^\w./@+-]/g, "");

export const scriptName = (domain: string) => `setup-${domain}.sh`;

/**
 * A bash script that puts nginx or Apache in front of the app and adds HTTPS, for Ubuntu and Debian.
 * It tests each step before the next one and can run again at any time, for example after a port change.
 */
export function setupScript(options: ProxyOptions): string {
  const { domain, target, port, certificate } = options;
  const live = `/etc/letsencrypt/live/${domain}`;
  const withHttps = proxyFile({ ...options, certificate: certificate ?? { cert: `${live}/fullchain.pem`, key: `${live}/privkey.pem` } });
  const plain = proxyFile({ ...options, certificate: undefined });
  const web = options.server === "nginx" ? nginx(domain) : apache(domain);

  return `#!/usr/bin/env bash
# Connects ${domain} to the app: ${web.title} in front of it, with HTTPS.
# Made by the admin panel, for Ubuntu and Debian. It can run again at any time,
# for example after the port or the largest file size changes.
#
#   sudo bash ${scriptName(domain)}          asks before it changes anything
#   sudo bash ${scriptName(domain)} --yes    doesn't ask
set -euo pipefail

DOMAIN='${domain}'
APP='http://${target}:${port}'
CERT='${certificate?.cert ?? `${live}/fullchain.pem`}'
${certificate ? `KEY='${certificate.key}'\n` : ""}BACKUP=''

say() { printf '\\n== %s\\n' "$*"; }
note() { printf 'Note: %s\\n' "$*"; }
stop() { printf '\\nStopped. %s\\n' "$*" >&2; exit 1; }
has() { command -v "$1" >/dev/null 2>&1; }
installed() { [[ "$(dpkg-query -W -f='\${Status}' "$1" 2>/dev/null)" == 'install ok installed' ]]; }
with_systemd() { [[ -d /run/systemd/system ]]; }

install() {
  local missing=() package
  for package in "$@"; do installed "$package" || missing+=("$package"); done
  (( \${#missing[@]} )) || return 0
  echo "Installing \${missing[*]}"
  export DEBIAN_FRONTEND=noninteractive
  apt-get -qq -o DPkg::Lock::Timeout=120 update || note "The package list couldn't be refreshed. Trying with the old one."
  apt-get -qq -y -o DPkg::Lock::Timeout=120 -o Dpkg::Options::=--force-confold install "\${missing[@]}" >/dev/null || stop "\${missing[*]} couldn't be installed. The message above says why."
}

# The app answers this with a code that only it can make, so the code shows whether an address leads to it.
NONCE="$(od -An -N16 -tx1 /dev/urandom | tr -d ' \\n')"
answer() { curl -sSL -m 15 "\${@:2}" "$1/api/ping?nonce=$NONCE" 2>/dev/null | head -c 200 | tr -d '\\0' || true; }

${web.functions}

# The site without HTTPS. Only used until the certificate is there.
plain_site() {
  cat <<'SITE_FILE'
${plain.content}SITE_FILE
}

https_site() {
  cat <<'SITE_FILE'
${withHttps.content}SITE_FILE
}

# Without IPv6 on this server, ${web.title} refuses to start with an IPv6 line.
site_file() { if [[ -e /proc/net/if_inet6 ]]; then "$1"; else "$1" | sed '/listen \\[::\\]/d'; fi; }

# Writes the site file and switches it on. If ${web.title} doesn't accept it, everything goes back to how it was.
use_site() {
  site_file "$1" > "$SITE"
  switch_on
  if ! test_config; then
    if [[ -n "$BACKUP" ]]; then cp -p "$BACKUP" "$SITE"; else switch_off; rm -f "$SITE"; fi
    stop "${web.title} doesn't accept the new file, for the reason above. The old setup is back."
  fi
  apply
}

main() {
  [[ $EUID -eq 0 ]] || stop "It needs admin rights. Run: sudo bash $0"
  has apt-get || stop "This script is for Ubuntu and Debian. On other systems, follow the steps by hand in the admin panel, and see https://certbot.eff.org for the certificate."

  cat <<EXPLAIN
This connects $DOMAIN to the app at $APP. On this server it will:
  - install ${web.title}${certificate ? "" : " and certbot"} if missing
  - write $SITE
${
  certificate
    ? "  - use your certificate, $CERT"
    : `  - get a free certificate from Let's Encrypt and renew it by itself from then on
  - send visitors from http:// to https://`
}
  - allow ports 80 and 443 if the ufw firewall is on
EXPLAIN
${certificate ? "" : `  echo "By going on you accept the Let's Encrypt terms: https://letsencrypt.org/repository/"\n`}
  if [[ "\${1:-}" != '--yes' ]]; then
    [[ -t 0 ]] || stop "Nobody is here to answer. Add --yes to run it without questions."
    local reply
    read -rp 'Go on? [y/N] ' reply
    [[ "$reply" =~ ^[Yy] ]] || stop "Nothing was changed."
  fi

  say "Checking the app"
  has curl || install curl
  local ours seen
  ours="$(answer "$APP")"
  [[ "$ours" == *'"answer"'* ]] || stop "The app doesn't answer at $APP. Start it with: docker compose up -d"
  echo "It answers at $APP"

  say "Checking the domain"
  local addresses
  addresses="$(getent ahosts "$DOMAIN" | awk '{print $1}' | sort -u | paste -sd ' ' || true)"
  [[ -n "$addresses" ]] || stop "$DOMAIN has no DNS record yet. Add an A record with this server's IP address where you manage the domain, wait a few minutes and run this again."
  echo "$DOMAIN points to $addresses"
${
  certificate
    ? `  [[ -r "$CERT" ]] || stop "There is no certificate at $CERT"
  [[ -r "$KEY" ]] || stop "There is no private key at $KEY"
`
    : ""
}
  say "Setting up ${web.title}"
  port_is_free 80
  port_is_free 443
  install_server
  test_config >/dev/null 2>&1 || { test_config || true; stop "${web.title} already has a mistake in its own setup, shown above. Fix that first, then run this again.${web.hint}"; }
  local other
  other="$(other_site || true)"
  [[ -z "$other" ]] || stop "$other already handles $DOMAIN. Remove $DOMAIN from it, then run this again."
  if [[ -e "$SITE" ]] && ! site_file https_site | cmp -s - "$SITE"; then
    BACKUP="$SITE.before-$(date +%Y%m%d-%H%M%S)"
    cp -p "$SITE" "$BACKUP"
    echo "Kept the old file as $BACKUP"
  fi
  if has ufw && ufw status | grep '^Status: active' >/dev/null; then
    ufw allow 80/tcp >/dev/null
    ufw allow 443/tcp >/dev/null
    echo "The firewall allows ports 80 and 443"
  fi
${
  certificate
    ? "  use_site https_site"
    : `  # With a certificate from an earlier run there is no need to go without HTTPS in between.
  if [[ -r "$CERT" ]]; then use_site https_site; else use_site plain_site; fi`
}
  # An old certificate doesn't matter yet (-k). The code in the answer is proof enough.
  seen="$(answer "http://$DOMAIN" -k)"
  if [[ "$seen" == "$ours" ]]; then
    echo "http://$DOMAIN opens the app"
  elif [[ -n "$seen" ]]; then
    stop "http://$DOMAIN opens something else. It points to $addresses. If that isn't this server, correct the DNS record and run this again."
  else
    note "This server can't open http://$DOMAIN itself. Some networks don't allow that, so this goes on."
  fi
${
  certificate
    ? ""
    : `
  say "Getting the certificate"
  get_certificate
  use_site https_site

  say "Testing the renewal"
  if with_systemd; then
    # Ubuntu and Debian packages use the first timer, the snap version has its own.
    systemctl enable --now certbot.timer >/dev/null 2>&1 || true
    systemctl list-timers --all | grep certbot >/dev/null || note "No timer for certbot was found. Run 'certbot renew' daily with cron."
  fi
  if certbot renew --cert-name "$DOMAIN" --dry-run --no-random-sleep-on-renew; then
    echo "The certificate will renew by itself"
  else
    note "The test renewal failed, for the reason above. The certificate works for now, but fix this before it ends."
  fi
`
}
  say "Checking https://$DOMAIN"
  seen="$(answer "https://$DOMAIN")"
  if [[ "$seen" == "$ours" ]]; then
    echo "https://$DOMAIN works. You're done."
  elif [[ "$(answer "https://$DOMAIN" -k)" == "$ours" ]]; then
    note "https://$DOMAIN opens the app, but this server doesn't trust the certificate, so browsers may show a warning. Press Verify now on the Domain page of the admin panel to see why."
  else
    note "This server can't open https://$DOMAIN itself. Open it in your browser, or press Verify now on the Domain page of the admin panel."
  fi
}
${certificate ? "" : certbot(options.server, domain)}
main "$@"
`;
}

function certbot(server: "nginx" | "apache", domain: string) {
  return `
certbot_ready() { has certbot && certbot plugins 2>/dev/null | grep '^\\* ${server}$' >/dev/null; }

get_certificate() {
  certbot_ready || install certbot python3-certbot-${server}
  certbot_ready || stop "certbot is installed, but not its ${server === "nginx" ? "nginx" : "Apache"} part. Run: apt install python3-certbot-${server}"

  # A certificate from before: renew it if it's due, and keep it otherwise.
  if [[ -e "/etc/letsencrypt/renewal/$DOMAIN.conf" ]] && certbot renew --cert-name "$DOMAIN" --no-random-sleep-on-renew; then
    [[ -r "$CERT" ]] && return
  fi
  certbot certonly --${server} -d "$DOMAIN" --cert-name "$DOMAIN" --non-interactive --agree-tos \\
    --register-unsafely-without-email --keep-until-expiring --renew-with-new-domains \\
    --deploy-hook 'systemctl reload ${server === "nginx" ? "nginx" : "apache2"}' ||
    stop "Let's Encrypt gave no certificate, for the reason above. Most often:
  - ports 80 and 443 are closed in the firewall of your hosting company
  - $DOMAIN points to another server, or also has an AAAA record that does
Run this again when that's fixed. After 5 failed tries, Let's Encrypt makes you wait an hour."
  [[ -r "$CERT" ]] || stop "certbot finished, but there is no certificate at $CERT"
}
`;
}

interface WebServer {
  title: string;
  /** What usually helps when the web server's own setup is broken. */
  hint: string;
  functions: string;
}

/** Both web servers have to be the only one on ports 80 and 443. */
const portIsFree = (own: string, title: string, rival: { process: string; title: string }) => `port_is_free() {
  has ss || return 0
  local holder
  holder="$(ss -Hltnp "sport = :$1" | grep -oP '\\(\\("\\K[^"]+' | grep -vx '${own}' | sort -u | paste -sd ' ' || true)"
  [[ -z "$holder" ]] && return
  [[ "$holder" == '${rival.process}' ]] && stop "${rival.title} already uses port $1 on this server. Choose ${rival.title} in the admin panel and run that script instead."
  stop "$holder already uses port $1 on this server, so ${title} can't. Close it, or add $DOMAIN to it by hand."
}`;

function nginx(domain: string): WebServer {
  return {
    title: "nginx",
    hint: " If it's about [::] and this server has no IPv6, delete that line from /etc/nginx/sites-available/default.",
    functions: `# nginx from Ubuntu or Debian has sites-available and sites-enabled. nginx from nginx.org only has conf.d.
SITE="/etc/nginx/sites-available/$DOMAIN.conf"
LINK="/etc/nginx/sites-enabled/$DOMAIN.conf"
if [[ -d /etc/nginx/conf.d && ! -d /etc/nginx/sites-enabled ]]; then
  SITE="/etc/nginx/conf.d/$DOMAIN.conf"
  LINK=''
fi

${portIsFree("nginx", "nginx", { process: "apache2", title: "Apache" })}
install_server() { has nginx || install nginx; }
test_config() { nginx -t -q; }
switch_on() { [[ -z "$LINK" ]] || ln -sfn "$SITE" "$LINK"; }
switch_off() { [[ -z "$LINK" ]] || rm -f "$LINK"; }
apply() {
  if with_systemd; then
    systemctl enable nginx >/dev/null 2>&1 || true
    systemctl reload-or-restart nginx
  else
    nginx -s reload 2>/dev/null || nginx
  fi
  sleep 1
}
# Another file with the same name in it would compete with ours.
other_site() {
  grep -RlsE '^[^#]*server_name[^;]*[[:space:]]${domain.replaceAll(".", "\\.")}[[:space:];]' /etc/nginx/sites-enabled /etc/nginx/conf.d | grep -vxF -e "$SITE" -e "$LINK" | head -n 1
}`,
  };
}

function apache(domain: string): WebServer {
  return {
    title: "Apache",
    hint: "",
    functions: `SITE="/etc/apache2/sites-available/$DOMAIN.conf"

${portIsFree("apache2", "Apache", { process: "nginx", title: "nginx" })}
install_server() {
  has apache2ctl || install apache2
  a2enmod -q proxy proxy_http proxy_wstunnel rewrite headers ssl >/dev/null
}
test_config() { apache2ctl -t 2>&1 | grep -vE 'Syntax OK|AH00558' >&2; return "\${PIPESTATUS[0]}"; }
switch_on() {
  # certbot --apache makes this second file. Ours has the HTTPS part in it.
  if [[ -e "/etc/apache2/sites-enabled/$DOMAIN-le-ssl.conf" ]]; then a2dissite -q "$DOMAIN-le-ssl" >/dev/null; fi
  a2ensite -q "$DOMAIN" >/dev/null
}
switch_off() { a2dissite -q "$DOMAIN" >/dev/null; }
apply() {
  if with_systemd; then
    systemctl enable apache2 >/dev/null 2>&1 || true
    systemctl restart apache2
  else
    apache2ctl -k restart
  fi
  sleep 1
}
# Another file with the same name in it would compete with ours.
other_site() {
  grep -RlsE '^[^#]*Server(Name|Alias)[[:space:]]+(.*[[:space:]])?${domain.replaceAll(".", "\\.")}([[:space:]]|$)' /etc/apache2/sites-enabled |
    grep -vxF -e "/etc/apache2/sites-enabled/$DOMAIN.conf" -e "/etc/apache2/sites-enabled/$DOMAIN-le-ssl.conf" | head -n 1
}`,
  };
}
