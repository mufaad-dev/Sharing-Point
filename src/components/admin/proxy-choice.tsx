"use client";

import { Download } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { proxyFile, type ProxyFile } from "@/lib/proxy-config";
import { cleanPath, scriptName, setupScript } from "@/lib/setup-script";
import { CopyButton } from "../form";
import { usePanel } from "./shell";

const isIp = (host: string) => /^\d+(\.\d+){3}$/.test(host) || host.startsWith("[");

/** What the admin said about their web server. The SSL help and the setup steps on the page share it. */
export interface ProxyChoice {
  server: "nginx" | "apache";
  setServer: (server: "nginx" | "apache") => void;
  sameServer: boolean;
  setSameServer: (same: boolean) => void;
  target: string;
  setTarget: (target: string) => void;
  ownCertificate: boolean;
  setOwnCertificate: (own: boolean) => void;
  cert: string;
  setCert: (path: string) => void;
  certKey: string;
  setCertKey: (path: string) => void;
  /** The server's address, if the panel was opened by it. */
  serverIp: string;
  file: ProxyFile;
  script: string;
  /** Fetches and starts the script on the server that runs the app. Null when the web server is elsewhere. */
  command: string | null;
}

export function useProxyChoice(): ProxyChoice {
  const { settings } = usePanel();
  const { domain, port, maxFileMb, scriptKey } = settings;
  const [server, setServer] = useState<"nginx" | "apache">("nginx");
  const [sameServer, setSameServer] = useState(true);
  const [target, setTarget] = useState("");
  const [ownCertificate, setOwnCertificate] = useState(false);
  const [cert, setCert] = useState("");
  const [certKey, setCertKey] = useState("");
  const [serverIp, setServerIp] = useState("");

  // Opened by IP address? Then that's the address the DNS record and a separate proxy need.
  useEffect(() => {
    if (!isIp(location.hostname) || location.hostname.startsWith("127.")) return;
    setServerIp(location.hostname);
    setTarget(location.hostname);
  }, []);

  const certificate = ownCertificate ? { cert: cert || `/etc/ssl/${domain}.crt`, key: certKey || `/etc/ssl/${domain}.key` } : undefined;
  const options = { server, domain, target: sameServer ? "127.0.0.1" : target || "YOUR-APP-SERVER", port, maxFileMb, certificate };
  const query = new URLSearchParams({ server, key: scriptKey, ...(certificate && { cert: certificate.cert, "cert-key": certificate.key }) });
  const name = scriptName(domain);

  return {
    server,
    setServer,
    sameServer,
    setSameServer,
    target,
    setTarget: (value) => setTarget(value.replace(/[^a-zA-Z0-9.:[\]-]/g, "")),
    ownCertificate,
    setOwnCertificate,
    cert,
    setCert: (value) => setCert(cleanPath(value)),
    certKey,
    setCertKey: (value) => setCertKey(cleanPath(value)),
    serverIp,
    file: proxyFile(options),
    script: setupScript(options),
    command: sameServer ? `curl -fsSo ${name} "http://127.0.0.1:${port}/api/admin/setup-script?${query}" && sudo bash ${name}` : null,
  };
}

export function ServerPicker({ choice }: { choice: ProxyChoice }) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold">Web server</legend>
      <div className="flex gap-2">
        {(["nginx", "apache"] as const).map((name) => (
          <button
            key={name}
            type="button"
            className={`btn-quiet min-w-28 ${choice.server === name ? "border-tick bg-raised" : ""}`}
            aria-pressed={choice.server === name}
            onClick={() => choice.setServer(name)}
          >
            {name === "nginx" ? "nginx" : "Apache"}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** The one command that does everything, or the file to copy over when the web server is another machine. */
export function RunScript({ choice }: { choice: ProxyChoice }) {
  const { settings } = usePanel();
  const name = scriptName(settings.domain);
  const { command } = choice;
  return (
    <>
      <p className="max-w-[62ch] leading-relaxed text-pretty">
        {command
          ? "Sign in to the server with SSH and paste this. The script says what it will do and asks before it starts."
          : "Download the script, copy it to the web server and run it there. It says what it will do and asks before it starts."}
      </p>
      <Code className="mt-3">{command ?? `sudo bash ${name}`}</Code>
      <div className="mt-3 flex flex-wrap gap-2">
        {command && <CopyButton text={command} label="Copy the command" />}
        <button type="button" className="btn-quiet" onClick={() => download(name, choice.script)}>
          <Download className="size-4" aria-hidden />
          <span className="translate-y-px">{command ? "Download the script to read it" : "Download the script"}</span>
        </button>
        {!command && <CopyButton text={`sudo bash ${name}`} label="Copy the command" />}
      </div>
    </>
  );
}

export function Code({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <pre className={`max-h-96 overflow-auto rounded-xl border border-line bg-code px-4 py-3 font-mono text-sm leading-relaxed ${className}`} tabIndex={0}>
      {children}
    </pre>
  );
}

export function download(name: string, content: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], { type: "application/octet-stream" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
