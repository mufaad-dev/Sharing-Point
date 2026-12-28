import "server-only";
import { randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import type { TLSSocket } from "node:tls";
import type { Certificate, DomainStatus } from "@/lib/types";
import { pingAnswer } from "./gate";
import { isLocalDomain } from "./host";
import { settings } from "./settings";

/**
 * Does the domain lead here, and safely? The app calls itself through its public name and checks
 * that the answer could only have come from this installation. Some servers can't reach their own
 * public address, so a visit that arrived through the proxy counts as proof too.
 */
interface Memory {
  status?: DomainStatus;
  running?: Promise<DomainStatus>;
  visit?: { at: number; https: boolean };
}
const store = globalThis as unknown as { __spDomain?: Memory };
const memory = (store.__spDomain ??= {});

const DAY = 86_400_000;

export function noteVisit(https: boolean) {
  memory.visit = { at: Date.now(), https: https || (memory.visit?.https ?? false) };
}

/** Call after the domain changes. */
export function forgetDomain() {
  memory.status = memory.visit = undefined;
}

export async function domainStatus(maxAgeMs = 60_000): Promise<DomainStatus> {
  const { status } = memory;
  if (status && status.domain === settings().domain && Date.now() - status.checkedAt < maxAgeMs) return status;
  memory.running ??= check().finally(() => (memory.running = undefined));
  return (memory.status = await memory.running);
}

async function check(): Promise<DomainStatus> {
  const { domain } = settings();
  const base: DomainStatus = { domain, checkedAt: Date.now(), addresses: [], state: "local", https: false, certificate: null, redirects: false, onlyVisitors: false };
  if (isLocalDomain(domain)) return base;

  try {
    base.addresses = [...new Set((await lookup(domain, { all: true })).map((a) => a.address))];
  } catch {
    return { ...base, state: "no-dns" };
  }
  const [secure, plain] = await Promise.all([knock("https", domain), knock("http", domain)]);
  const { certificate } = secure;
  const { redirects } = plain;

  if (secure.answer === "here" || plain.answer === "here") {
    return { ...base, state: "ready", https: secure.answer === "here" && !certificate?.problem, certificate, redirects };
  }
  const { visit } = memory;
  if (visit && Date.now() - visit.at < DAY) return { ...base, state: "ready", https: visit.https, certificate, redirects, onlyVisitors: true };
  return { ...base, state: secure.answer === "elsewhere" || plain.answer === "elsewhere" ? "elsewhere" : "no-answer", certificate, redirects };
}

interface Knock {
  answer: "here" | "elsewhere" | "nothing";
  certificate: Certificate | null;
  redirects: boolean;
}

/** One request to the domain. It accepts any certificate, because the point is to say what's wrong with it. */
function knock(protocol: "http" | "https", domain: string): Promise<Knock> {
  const nonce = randomBytes(16).toString("hex");
  const result: Knock = { answer: "nothing", certificate: null, redirects: false };

  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      request.destroy();
      resolve(result);
    };
    const options = { host: domain, path: `/api/ping?nonce=${nonce}`, agent: false } as const;
    const request =
      protocol === "https" ? https.get({ ...options, servername: domain, rejectUnauthorized: false }) : http.get(options);
    const timer = setTimeout(done, 6_000);

    request.on("error", done);
    request.on("socket", (socket) => {
      if (protocol === "https") socket.once("secureConnect", () => (result.certificate = describe(socket as TLSSocket)));
    });
    request.on("response", (response) => {
      result.answer = "elsewhere";
      result.redirects = protocol === "http" && isRedirect(response.statusCode) && !!response.headers.location?.startsWith(`https://${domain}`);
      let body = "";
      response.setEncoding("utf8").on("data", (part: string) => {
        body += part;
        if (body.length > 1_000) done();
      });
      response.on("end", () => {
        if (body.includes(pingAnswer(nonce))) result.answer = "here";
        done();
      });
      response.on("error", done);
    });
  });
}

const isRedirect = (status = 0) => [301, 302, 307, 308].includes(status);

function describe(socket: TLSSocket): Certificate | null {
  const cert = socket.getPeerCertificate();
  if (!cert?.valid_to) return null;
  const from = Date.parse(cert.valid_from);
  const until = Date.parse(cert.valid_to);
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  return {
    problem: socket.authorized ? null : whatIsWrong(String((socket.authorizationError as Error & { code?: string })?.code ?? socket.authorizationError)),
    issuer: first(cert.issuer?.O) ?? first(cert.issuer?.CN) ?? "an unknown issuer",
    names: (cert.subjectaltname ?? "").split(", ").filter((n) => n.startsWith("DNS:")).map((n) => n.slice(4)),
    until,
    daysLeft: Math.floor((until - Date.now()) / DAY),
    // certbot renews with a third of the time left. Well past that, the renewal must be failing.
    endsSoon: until - Date.now() < Math.min((until - from) / 5, 21 * DAY),
  };
}

function whatIsWrong(code: string): Certificate["problem"] {
  switch (code) {
    case "CERT_HAS_EXPIRED":
      return "expired";
    case "CERT_NOT_YET_VALID":
      return "not-yet";
    case "ERR_TLS_CERT_ALTNAME_INVALID":
      return "wrong-name";
    case "DEPTH_ZERO_SELF_SIGNED_CERT":
      return "self-signed";
    default:
      return "untrusted";
  }
}
