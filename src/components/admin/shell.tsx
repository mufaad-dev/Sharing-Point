"use client";

import { Globe, LayoutGrid, LogOut, Palette, SlidersHorizontal, TriangleAlert, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { useKeepOpen } from "@/lib/app-update";
import type { AdminSettings, DomainStatus } from "@/lib/types";
import { SiteName } from "../brand";
import { ThemeToggle } from "../theme-toggle";
import { LiveProvider, useLive } from "./live";

interface Panel {
  settings: AdminSettings;
  email: string;
  setEmail: (email: string) => void;
  /** Saves some settings and refreshes everything that shows them. */
  save: (changes: Record<string, unknown>) => Promise<AdminSettings>;
  setSettings: (settings: AdminSettings) => void;
  domain: DomainStatus | null;
  checkDomain: () => Promise<void>;
  /** The address of a page in the panel. */
  to: (page: string) => string;
}

const Context = createContext<Panel | null>(null);
export const usePanel = () => useContext(Context)!;

const PAGES = [
  { id: "rooms", label: "Rooms", icon: LayoutGrid },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "domain", label: "Domain", icon: Globe },
  { id: "sharing", label: "Sharing", icon: SlidersHorizontal },
  { id: "account", label: "Account", icon: UserRound },
];

export function Shell({ initial, email: initialEmail, children }: { initial: AdminSettings; email: string; children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [settings, setSettings] = useState(initial);
  const [email, setEmail] = useState(initialEmail);
  const [domain, setDomain] = useState<DomainStatus | null>(null);
  useKeepOpen(true); // There may be changes that aren't saved yet.

  const checkDomain = useCallback(async () => {
    setDomain(await api<DomainStatus>("/api/admin/domain?fresh"));
  }, []);

  const save = useCallback(
    async (changes: Record<string, unknown>) => {
      const next = await api<AdminSettings>("/api/admin/settings", "PATCH", changes);
      if (next.adminPath !== settings.adminPath) {
        // This address no longer exists, so refreshing it would only show an error.
        location.assign(`/${next.adminPath}/account`);
        return next;
      }
      setSettings(next);
      router.refresh();
      return next;
    },
    [router, settings.adminPath],
  );

  // Keep looking until the domain works, then stop.
  const settled = domain?.domain === settings.domain && (domain.state === "local" || (domain.state === "ready" && domain.https));
  useEffect(() => {
    if (settled) return;
    const check = () => void checkDomain().catch(() => {});
    check();
    const timer = setInterval(check, 30_000);
    return () => clearInterval(timer);
  }, [settled, settings.domain, checkDomain]);

  async function signOut() {
    await api("/api/admin/session", "DELETE").catch(() => {});
    location.assign(`/${settings.adminPath}`);
  }

  const to = (page: string) => `/${settings.adminPath}/${page}`;

  return (
    <Context value={{ settings, email, setEmail, save, setSettings, domain, checkDomain, to }}>
      <LiveProvider>
        <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
          <div className="border-line max-lg:border-b lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r lg:px-4 lg:py-5">
            <div className="flex items-center justify-between px-5 pt-3 lg:px-2 lg:pt-0">
              <SiteName wrap />
              <div className="flex lg:hidden">
                <ThemeToggle />
                <button type="button" className="btn-icon" onClick={signOut} aria-label="Sign out">
                  <LogOut className="size-5" aria-hidden />
                </button>
              </div>
            </div>
            <nav aria-label="Admin" className="flex overflow-x-auto px-3 pt-2 pb-2 max-sm:justify-between sm:gap-1 lg:mt-8 lg:flex-col lg:p-0">
              {PAGES.map(({ id, label, icon: Icon }) => {
                const active = path.startsWith(to(id));
                return (
                  <Link
                    key={id}
                    href={to(id)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-2 font-semibold max-sm:text-[0.9375rem] sm:px-3 ${active ? "bg-raised" : "text-muted hover:bg-raised hover:text-text"}`}
                  >
                    <Icon className={`size-5 max-sm:hidden ${active ? "text-tick" : ""}`} aria-hidden />
                    <span className="translate-y-px">{label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="mt-auto flex items-center justify-between max-lg:hidden">
              <button type="button" className="btn-icon w-auto gap-3 px-3 font-semibold" onClick={signOut}>
                <LogOut className="size-5" aria-hidden />
                <span className="translate-y-px">Sign out</span>
              </button>
              <ThemeToggle />
            </div>
          </div>
          <div className="min-w-0">
            <Notices />
            <main className="mx-auto w-full max-w-5xl px-5 pt-8 pb-20 sm:px-8">{children}</main>
          </div>
        </div>
      </LiveProvider>
    </Context>
  );
}

/** Things that need the admin's attention, on every page until they're dealt with. */
function Notices() {
  const { settings, domain, to } = usePanel();
  const { online } = useLive();
  const path = usePathname();
  const notices: { text: string; link?: { label: string; href: string }; urgent?: boolean }[] = [];

  if (!online) notices.push({ text: "Connection lost. Reconnecting.", urgent: true });
  if (domain && domain.domain === settings.domain) {
    const problem = domainProblem(domain);
    if (problem) notices.push({ text: problem.text, urgent: problem.urgent, link: { label: problem.action, href: to("domain") } });
  }
  if (settings.previousPort) {
    notices.push({
      text: `The app moved to port ${settings.port}. Port ${settings.previousPort} is still open for your old proxy file.`,
      link: { label: "Finish the move", href: `${to("domain")}#port` },
    });
  }
  if (settings.captchaRefused) {
    notices.push({ text: "Google refused the reCAPTCHA secret key, so nobody can open a room.", urgent: true, link: { label: "Correct the key", href: `${to("sharing")}#recaptcha` } });
  }
  if (settings.usesTestCaptcha && domain?.state !== "local") {
    notices.push({ text: "reCAPTCHA is using Google's test keys, which let bots through.", link: { label: "Add your keys", href: `${to("sharing")}#recaptcha` } });
  }
  if (!notices.length) return null;

  return (
    <ul className="divide-y divide-line border-b border-line bg-surface">
      {notices.map(({ text, link, urgent }) => (
        <li key={text} className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 sm:px-8" role="status">
          <TriangleAlert className={`size-5 shrink-0 ${urgent ? "text-flag" : "text-tick"}`} aria-hidden />
          <span className="min-w-0 flex-1 basis-60">{text}</span>
          {link && path !== link.href && (
            <Link href={link.href} className="font-semibold underline underline-offset-4">
              {link.label}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

/** What's wrong with the domain, in one line, and what to do about it. Null when all is well. */
function domainProblem({ state, domain, https, certificate }: DomainStatus): { text: string; action: string; urgent: boolean } | null {
  if (state === "local") return null;
  if (state !== "ready") return { text: `${domain} doesn't lead here yet, so visitors can't open the site.`, action: "Connect the domain", urgent: true };
  if (!https) {
    return certificate?.problem
      ? { text: `The SSL certificate for ${domain} doesn't work, so browsers warn visitors away.`, action: "Fix the certificate", urgent: true }
      : { text: `${domain} works, but without HTTPS.`, action: "Add an SSL certificate", urgent: false };
  }
  if (certificate?.endsSoon) return { text: `The SSL certificate for ${domain} is about to end and hasn't been renewed.`, action: "Renew the certificate", urgent: true };
  return null;
}
