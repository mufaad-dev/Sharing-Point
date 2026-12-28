"use client";

import { ChevronDown, CircleCheck, CircleDashed, CircleX, RefreshCw, TriangleAlert } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Certificate, DomainStatus } from "@/lib/types";
import { CopyButton } from "../form";
import { Code, RunScript, ServerPicker, type ProxyChoice } from "./proxy-choice";
import { usePanel } from "./shell";

type Level = "ok" | "warn" | "bad" | "waiting";
interface Check {
  id: "dns" | "connection" | "ssl" | "redirect";
  title: string;
  level: Level;
  text: string;
}

const ICONS = {
  ok: { icon: CircleCheck, color: "text-ok", label: "Works" },
  warn: { icon: TriangleAlert, color: "text-tick", label: "Needs attention" },
  bad: { icon: CircleX, color: "text-flag", label: "Doesn't work" },
  waiting: { icon: CircleDashed, color: "text-muted", label: "Not checked" },
};

const day = (time: number) => new Date(time).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);

/** Goes from the domain name to the padlock, one link at a time, and helps with the one that's broken. */
export function VerifyDomain({ choice }: { choice: ProxyChoice }) {
  const { domain: status, checkDomain, settings } = usePanel();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Check["id"] | null>(null);
  const current = status?.domain === settings.domain ? status : null;

  async function verify() {
    setBusy(true);
    await checkDomain().catch(() => {});
    setBusy(false);
  }

  if (current?.state === "local") {
    return (
      <section className="mb-8 rounded-xl bg-surface p-5">
        <h2 className="text-xl font-bold">Running on this computer only</h2>
        <p className="mt-1 leading-relaxed text-muted">Enter a real domain below when you put the site online. This page then checks it and helps with the certificate.</p>
      </section>
    );
  }

  const checks = checksOf(current, settings.domain, choice.serverIp);
  const allGood = checks.every((check) => check.level === "ok");

  return (
    <section className="mb-8 rounded-xl bg-surface p-5 sm:p-6" aria-labelledby="verify-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-64">
          <h2 id="verify-title" className="text-xl font-bold">
            Verify domain
          </h2>
          <p className="mt-1 leading-relaxed text-pretty text-muted" role="status">
            {!current || busy ? `Checking ${settings.domain}` : allGood ? `${settings.domain} works, and visitors have a secure connection.` : summary(current)}
          </p>
        </div>
        <button type="button" className="btn-quiet" disabled={busy || !current} onClick={verify}>
          <RefreshCw className={`size-4 ${busy || !current ? "animate-spin" : ""}`} aria-hidden />
          <span className="translate-y-px">Verify now</span>
        </button>
      </div>

      <ul className="mt-5 divide-y divide-line border-t border-line">
        {checks.map(({ id, title, level, text }) => {
          const { icon: Icon, color, label } = ICONS[level];
          const broken = level === "bad" || level === "warn";
          return (
            <li key={id} className="py-4 last:pb-0">
              <div className="flex flex-wrap items-start gap-x-3 gap-y-3">
                <Icon className={`mt-px size-6 shrink-0 ${color}`} role="img" aria-label={label} />
                <div className="min-w-0 flex-1 basis-56">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-0.5 leading-relaxed text-pretty text-muted">{text}</p>
                </div>
                {broken &&
                  (id === "connection" ? (
                    <a href="#connect" className="btn-quiet">
                      <span className="translate-y-px">How to set it up</span>
                    </a>
                  ) : (
                    <button type="button" className="btn-quiet" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
                      <span className="translate-y-px">{open === id ? "Close" : "How to set it up"}</span>
                      <ChevronDown className={`size-4 transition-transform ${open === id ? "rotate-180" : ""}`} aria-hidden />
                    </button>
                  ))}
              </div>
              {broken && open === id && (
                <div className="mt-5 border-l-2 border-tick pl-5 sm:ml-9">
                  {id === "dns" ? <DnsRecord ip={choice.serverIp} /> : <CertificateHelp choice={choice} certificate={current?.certificate ?? null} />}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function checksOf(status: DomainStatus | null, domain: string, serverIp: string): Check[] {
  const waiting = "Waits for the step before it.";
  const checks: Check[] = [
    { id: "dns", title: "DNS record", level: "waiting", text: "Checking." },
    { id: "connection", title: "Connection to this app", level: "waiting", text: waiting },
    { id: "ssl", title: "SSL certificate", level: "waiting", text: waiting },
    { id: "redirect", title: "Redirect to HTTPS", level: "waiting", text: waiting },
  ];
  if (!status) return checks;
  const [dns, connection, ssl, redirect] = checks;
  const set = (check: Check, level: Level, text: string) => Object.assign(check, { level, text });
  const where = status.addresses.join(" and ");

  if (status.state === "no-dns") {
    set(dns, "bad", `${domain} has no DNS record yet. A new one can take a few minutes to show up.`);
    return checks;
  }
  set(dns, "ok", `${domain} points to ${where}.`);

  if (status.state !== "ready") {
    const wrongPlace = serverIp && !status.addresses.includes(serverIp) ? ` You opened this panel on ${serverIp}, so check that the DNS record has the right address.` : "";
    set(connection, "bad", (status.state === "no-answer" ? `Nothing answers at ${where}.` : `Something answers at ${where}, but it isn't this app.`) + wrongPlace);
  } else {
    set(
      connection,
      "ok",
      status.onlyVisitors ? "Visitors come in through the domain. This server can't open its own public address, which some networks don't allow." : `${domain} opens this app.`,
    );
  }

  const { certificate } = status;
  if (certificate) set(ssl, ...certificateText(certificate, domain));
  else if (status.onlyVisitors) {
    if (status.https) set(ssl, "ok", "Visitors come in over HTTPS. This server can't look at the certificate itself, so keep an eye on when it ends.");
    else set(ssl, "bad", "Visitors come in without HTTPS.");
  } else if (status.state === "ready") set(ssl, "bad", "There is none yet. Browsers mark the site as not secure, and what people share travels unencrypted.");

  if (status.state === "ready" && certificate && !certificate.problem && !status.https) {
    set(ssl, "bad", `The certificate is fine, but https://${domain} doesn't open this app.`);
  }
  if (status.https) {
    if (status.redirects) set(redirect, "ok", `http://${domain} sends visitors on to https://${domain}.`);
    else if (status.onlyVisitors) set(redirect, "waiting", "This server can't check it from here. Open the domain with http:// in your browser and see whether it changes to https://.");
    else set(redirect, "warn", `http://${domain} opens without encryption instead of going on to https://.`);
  }
  return checks;
}

function certificateText({ problem, issuer, names, until, daysLeft, endsSoon }: Certificate, domain: string): [Level, string] {
  switch (problem) {
    case "expired":
      return ["bad", `It ended on ${day(until)}. Browsers show a warning instead of the site.`];
    case "not-yet":
      return ["bad", "It isn't valid yet. Check that the server's clock is right."];
    case "wrong-name":
      return ["bad", `It's for ${names.slice(0, 3).join(", ") || "another name"}, not for ${domain}. Browsers show a warning instead of the site.`];
    case "self-signed":
      return ["bad", "It's self-signed, so no browser trusts it. Visitors get a warning instead of the site."];
    case "untrusted":
      return ["bad", `It's from ${issuer}, and it can't be confirmed. Either browsers don't know that issuer, or the web server only sends part of the certificate. With certbot, the right file is fullchain.pem.`];
  }
  const ends = daysLeft < 1 ? "ends today" : `ends in ${days(daysLeft)}, on ${day(until)}`;
  return endsSoon ? ["warn", `It's from ${issuer} and ${ends}. It should have been renewed by now.`] : ["ok", `It's from ${issuer}, trusted by browsers, and ${ends}.`];
}

function summary(status: DomainStatus) {
  if (status.state !== "ready") return "Visitors can't open the site yet. Start with the first step that has a problem.";
  if (!status.https) return "Visitors can reach the site, but without a secure connection.";
  return status.certificate?.endsSoon ? "The site works now, but the certificate is about to end." : "The site works. One thing could be better.";
}

function DnsRecord({ ip }: { ip: string }) {
  const { settings } = usePanel();
  const rows = [
    ["Type", "A"],
    ["Name", settings.domain],
    ["Value", ip || "The server's public IP address"],
  ];
  return (
    <>
      <p className="max-w-[62ch] leading-relaxed text-pretty">Sign in where you manage the domain, usually the company you bought it from, and add this DNS record.</p>
      <dl className="mt-3 grid w-fit grid-cols-[auto_1fr] gap-x-6 gap-y-1 rounded-xl border border-line bg-code px-4 py-3">
        {rows.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-muted">{name}</dt>
            <dd className="font-mono break-all">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 max-w-[62ch] text-sm leading-relaxed text-muted">
        Some companies only want the part before your main domain as the name. For share.example.com, that is share.
      </p>
    </>
  );
}

function CertificateHelp({ choice, certificate }: { choice: ProxyChoice; certificate: Certificate | null }) {
  const { settings } = usePanel();
  const { server } = choice;
  // certbot made this one, so it needs a push rather than a new certificate.
  const renew = /let.?s encrypt/i.test(certificate?.issuer ?? "") && (certificate?.problem === "expired" || (!certificate?.problem && certificate?.endsSoon));
  const commands = renew
    ? [
        ["Renew it now", `sudo certbot renew --cert-name ${settings.domain}\nsudo systemctl reload ${server === "nginx" ? "nginx" : "apache2"}`],
        ["Turn the automatic renewal on again", "sudo systemctl enable --now certbot.timer"],
        ["Test the automatic renewal", "sudo certbot renew --dry-run"],
      ]
    : [
        ["Install certbot", `sudo apt update\nsudo apt install certbot python3-certbot-${server}`],
        ["Get the certificate and send visitors to HTTPS", `sudo certbot --${server} --redirect -d ${settings.domain}`],
        ["Test the automatic renewal", "sudo certbot renew --dry-run"],
      ];

  return (
    <div className="space-y-7">
      <p className="max-w-[62ch] leading-relaxed text-pretty">
        certbot gets a free certificate from Let&apos;s Encrypt and renews it by itself. Let&apos;s Encrypt has to reach the server from outside, so
        ports 80 and 443 must be open, also in the firewall of your hosting company.
      </p>
      <ServerPicker choice={choice} />
      <Way title="Let the script do it">
        <RunScript choice={choice} />
        <p className="mt-3 max-w-[62ch] text-sm leading-relaxed text-muted">
          It sets up {server === "nginx" ? "nginx" : "Apache"} for {settings.domain}, installs certbot, gets the certificate, sends http:// to
          https:// and tests the renewal. You can run it again at any time. It&apos;s for Ubuntu and Debian.
        </p>
      </Way>
      <Way title="Or run the commands yourself">
        <ol className="space-y-4">
          {commands.map(([title, command], i) => (
            <li key={title}>
              <p>
                {i + 1}. {title}
              </p>
              <Code className="mt-1.5">{command}</Code>
            </li>
          ))}
        </ol>
        <div className="mt-3">
          <CopyButton text={commands.map(([, command]) => command).join("\n")} label="Copy all commands" />
        </div>
      </Way>
      <p className="leading-relaxed">When it&apos;s done, press Verify now.</p>
    </div>
  );
}

function Way({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h4 className="mb-2 text-lg font-bold">{title}</h4>
      {children}
    </div>
  );
}
