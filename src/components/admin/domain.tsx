"use client";

import { ChevronDown, Download } from "lucide-react";
import { useState } from "react";
import { api, messageOf } from "@/lib/api";
import type { AdminSettings } from "@/lib/types";
import { Alert, CheckField, CopyButton, Field, NumberField, TextField } from "../form";
import { Code, download, RunScript, ServerPicker, useProxyChoice, type ProxyChoice } from "./proxy-choice";
import { usePanel } from "./shell";
import { FormSection, PageTitle } from "./ui";
import { VerifyDomain } from "./verify-domain";

export function Domain() {
  const { settings, save, domain: status } = usePanel();
  const [domain, setDomain] = useState(settings.domain);
  const choice = useProxyChoice();

  return (
    <>
      <PageTitle title="Domain">
        Visitors can only use the site through its domain. The server&apos;s IP address and port open this admin panel and nothing else.
      </PageTitle>
      <VerifyDomain choice={choice} />
      <FormSection title="Primary domain" onSave={async () => setDomain((await save({ domain })).domain)}>
        <div className="max-w-md">
          <TextField
            label="Domain"
            hint="Rooms that are open now stop working on the old domain."
            value={domain}
            onChange={setDomain}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            required
          />
        </div>
      </FormSection>
      {status?.state !== "local" && <Connect choice={choice} />}
      <Port />
    </>
  );
}

function Connect({ choice }: { choice: ProxyChoice }) {
  const { settings } = usePanel();
  const { server, sameServer, ownCertificate, serverIp, file } = choice;

  return (
    <section id="connect" className="scroll-mt-6 border-t border-line py-8" aria-labelledby="connect-title">
      <h2 id="connect-title" className="text-xl font-bold">
        Connect the domain
      </h2>
      <p className="mt-1.5 max-w-[62ch] leading-relaxed text-pretty text-muted">
        nginx or Apache receives visitors on the domain and passes them to the app on port {settings.port}. A script made for your settings does
        that for you.
      </p>

      <ol className="mt-6 space-y-8">
        <Step number={1} title="Point the domain at the server">
          <p className="leading-relaxed">
            Where you manage the domain&apos;s DNS, add an A record for <strong className="font-semibold">{settings.domain}</strong> with{" "}
            {serverIp ? (
              <>
                the server&apos;s address, <span className="font-mono">{serverIp}</span>.
              </>
            ) : (
              "the server's IP address."
            )}
          </p>
        </Step>

        <Step number={2} title="Say what the server has">
          <div className="space-y-5">
            <ServerPicker choice={choice} />
            <CheckField label="It runs on the same server as this app" checked={sameServer} onChange={choice.setSameServer} />
            {!sameServer && (
              <div className="max-w-sm">
                <TextField
                  label="Address of the server with this app"
                  value={choice.target}
                  onChange={choice.setTarget}
                  placeholder="10.0.0.5"
                  hint="The web server has to be on the same private network. Otherwise the app can't tell visitors apart."
                />
              </div>
            )}
            <CheckField
              label="I already have an SSL certificate"
              hint="Leave this off to get a free one from Let's Encrypt, which renews by itself."
              checked={ownCertificate}
              onChange={choice.setOwnCertificate}
            />
            {ownCertificate && (
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Certificate file" value={choice.cert} onChange={choice.setCert} placeholder={`/etc/ssl/${settings.domain}.crt`} spellCheck={false} />
                <TextField label="Private key file" value={choice.certKey} onChange={choice.setCertKey} placeholder={`/etc/ssl/${settings.domain}.key`} spellCheck={false} />
              </div>
            )}
          </div>
        </Step>

        <Step number={3} title="Run the script">
          <RunScript choice={choice} />
          <details className="group mt-6">
            <summary className="flex w-fit cursor-pointer items-center gap-2 font-semibold underline-offset-4 hover:underline">
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
              Do it by hand instead
            </summary>
            <div className="mt-5 space-y-6">
              <div>
                <p className="leading-relaxed">
                  Save this on the web server as <span className="font-mono break-all">{file.path}</span>
                </p>
                <Code className="mt-3">{file.content}</Code>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className="btn-quiet" onClick={() => download(file.name, file.content)}>
                    <Download className="size-4" aria-hidden />
                    <span className="translate-y-px">Download the {server === "nginx" ? "nginx" : "Apache"} file</span>
                  </button>
                  <CopyButton text={file.content} label="Copy the text" />
                </div>
              </div>
              <div>
                <p className="leading-relaxed">
                  Then switch it on. These are for Ubuntu and Debian{ownCertificate ? "." : ", and the last two get a free certificate."}
                </p>
                <Code className="mt-3">{file.commands.join("\n")}</Code>
                <div className="mt-3">
                  <CopyButton text={file.commands.join("\n")} label="Copy the commands" />
                </div>
              </div>
            </div>
          </details>
        </Step>
      </ol>
    </section>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[2.25rem_1fr] gap-x-3">
      <span className="grid size-8 place-items-center rounded-lg bg-raised font-bold" aria-hidden>
        <span className="translate-y-px">{number}</span>
      </span>
      <div className="min-w-0">
        <h3 className="mb-3 pt-0.5 text-lg font-bold">{title}</h3>
        {children}
      </div>
    </li>
  );
}

function Port() {
  const { settings, setSettings } = usePanel();
  const [port, setPort] = useState(settings.port);
  const [error, setError] = useState("");
  const { previousPort } = settings;

  if (settings.portIsFixed) {
    return (
      <section id="port" className="border-t border-line py-8">
        <h2 className="text-xl font-bold">Port</h2>
        <p className="mt-1.5 max-w-[62ch] leading-relaxed text-muted">
          The app is on port {settings.port}. In this Docker setup the port is set outside the app: change{" "}
          <span className="font-mono">APP_PORT</span> in the <span className="font-mono">.env</span> file and start Docker again.
        </p>
      </section>
    );
  }

  const newAddress = (to: number) => `${location.protocol}//${location.hostname}:${to}/${settings.adminPath}/domain#port`;

  return (
    <>
      <FormSection
        id="port"
        title="Port"
        intro={`The app is on port ${settings.port}. A change works at once, and the old port stays open until you close it, so nothing breaks on the way.`}
        action="Change port"
        done="Changed"
        onSave={async () => setSettings(await api<AdminSettings>("/api/admin/port", "POST", { port }))}
      >
        <NumberField label="Port number" unit="between 1024 and 65535" value={port} onChange={setPort} min={1024} max={65535} required />
      </FormSection>
      {previousPort && (
        <div className="rounded-xl bg-surface p-5">
          <h3 className="text-lg font-bold">
            Finish moving from port {previousPort} to {settings.port}
          </h3>
          <ol className="mt-3 list-decimal space-y-2 pl-5 leading-relaxed">
            <li>If the server has a firewall, allow port {settings.port}.</li>
            <li>Run the script above again. It puts the new port in the nginx or Apache file.</li>
            <li>
              Open the panel{" "}
              <a className="font-semibold underline underline-offset-4" href={typeof location === "undefined" ? undefined : newAddress(settings.port)}>
                on port {settings.port}
              </a>{" "}
              and close the old one from there.
            </li>
          </ol>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <button
              type="button"
              className="btn-quiet"
              onClick={async () => {
                setError("");
                try {
                  setSettings(await api<AdminSettings>("/api/admin/port", "DELETE"));
                } catch (e) {
                  setError(messageOf(e));
                }
              }}
            >
              Close port {previousPort}
            </button>
            <Alert>{error}</Alert>
          </div>
        </div>
      )}
    </>
  );
}
