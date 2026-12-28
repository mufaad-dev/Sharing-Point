export interface ProxyOptions {
  server: "nginx" | "apache";
  domain: string;
  /** Where the web server finds the app: an address and a port. */
  target: string;
  port: number;
  maxFileMb: number;
  /** Paths to an existing certificate. Without them the file is plain HTTP, ready for certbot to upgrade. */
  certificate?: { cert: string; key: string };
}

export interface ProxyFile {
  /** Where the file goes on the web server. */
  path: string;
  name: string;
  content: string;
  /** Commands that switch it on, in order. */
  commands: string[];
}

export function proxyFile(options: ProxyOptions): ProxyFile {
  return options.server === "nginx" ? nginx(options) : apache(options);
}

const certbot = (server: string, domain: string) => [
  `sudo apt install certbot python3-certbot-${server}`,
  `sudo certbot --${server} -d ${domain}`,
];

/** In MB. Voice messages and logos have to fit too, however small the limit for files is. */
const bodyLimit = (maxFileMb: number) => Math.max(maxFileMb, 10);

function nginx({ domain, target, port, maxFileMb, certificate }: ProxyOptions): ProxyFile {
  const name = `${domain}.conf`;
  const upstream = `http://${target}:${port}`;
  const forward = `proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;`;
  const body = `server_name ${domain};

    # Files are checked against the limit in the admin panel. Keep this at least as high.
    client_max_body_size ${bodyLimit(maxFileMb)}m;

    # Live chat (Socket.IO) stays connected through here.
    location /socket.io/ {
        proxy_pass ${upstream};
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        ${forward}
        proxy_buffering off;
        proxy_read_timeout 1h;
        proxy_send_timeout 1h;
    }

    location / {
        proxy_pass ${upstream};
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        ${forward}
        # Pass uploads and downloads straight through instead of storing them here first.
        proxy_request_buffering off;
        proxy_buffering off;
        proxy_read_timeout 10m;
        proxy_send_timeout 10m;
    }`;
  const content = certificate
    ? `server {
    listen 80;
    listen [::]:80; # IPv6. Remove this line if nginx says the address family isn't supported.
    server_name ${domain};
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl; # IPv6, as above.
    ssl_certificate ${certificate.cert};
    ssl_certificate_key ${certificate.key};
    ${body}
}
`
    : `server {
    listen 80;
    listen [::]:80; # IPv6. Remove this line if nginx says the address family isn't supported.
    ${body}
}
`;
  return {
    name,
    path: `/etc/nginx/sites-available/${name}`,
    content,
    commands: [
      `sudo ln -s /etc/nginx/sites-available/${name} /etc/nginx/sites-enabled/`,
      "sudo nginx -t && sudo systemctl reload nginx",
      ...(certificate ? [] : certbot("nginx", domain)),
    ],
  };
}

function apache({ domain, target, port, maxFileMb, certificate }: ProxyOptions): ProxyFile {
  const name = `${domain}.conf`;
  const body = `ServerName ${domain}

    ProxyPreserveHost On
    ProxyRequests Off
    ProxyTimeout 3600
    RequestHeader set X-Forwarded-Proto expr=%{REQUEST_SCHEME}

    # Files are checked against the limit in the admin panel. Keep this at least as high.
    LimitRequestBody ${bodyLimit(maxFileMb) * 1024 * 1024}

    # Live chat (Socket.IO) stays connected through here.
    RewriteEngine On
    RewriteCond %{HTTP:Upgrade} =websocket [NC]
    RewriteRule ^/socket\\.io/(.*) ws://${target}:${port}/socket.io/$1 [P,L]

    ProxyPass / http://${target}:${port}/ retry=0
    ProxyPassReverse / http://${target}:${port}/`;
  const content = certificate
    ? `<VirtualHost *:80>
    ServerName ${domain}
    Redirect permanent / https://${domain}/
</VirtualHost>

<VirtualHost *:443>
    SSLEngine on
    SSLCertificateFile ${certificate.cert}
    SSLCertificateKeyFile ${certificate.key}
    ${body}
</VirtualHost>
`
    : `<VirtualHost *:80>
    ${body}
</VirtualHost>
`;
  return {
    name,
    path: `/etc/apache2/sites-available/${name}`,
    content,
    commands: [
      `sudo a2enmod proxy proxy_http proxy_wstunnel rewrite headers${certificate ? " ssl" : ""}`,
      `sudo a2ensite ${name}`,
      "sudo apache2ctl configtest && sudo systemctl restart apache2",
      ...(certificate ? [] : certbot("apache", domain)),
    ],
  };
}
