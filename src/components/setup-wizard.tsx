"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { api, messageOf } from "@/lib/api";
import { DEFAULT_DESCRIPTION, defaultHeadline } from "@/lib/site-text";
import { DEFAULT_ACCENT, DEFAULT_BASE } from "@/lib/theme";
import { Mark } from "./brand";
import { CaptchaHelp } from "./captcha-help";
import { Alert, Field, PasswordField, TextField } from "./form";
import { LogoPicker, type PickedLogo } from "./logo-picker";
import { SitePreview } from "./site-preview";
import { ThemeToggle } from "./theme-toggle";

const STEPS = ["Your site", "Domain", "reCAPTCHA", "Admin sign-in"];
const LAST = STEPS.length - 1;

/** Which step to show when the server objects to a field. Its messages name the thing they're about. */
const stepOf = (message: string) =>
  /reCAPTCHA/.test(message) ? 2 : /domain/i.test(message) ? 1 : /email|password/i.test(message) ? LAST : /name|description|logo/i.test(message) ? 0 : LAST;

/** What was typed, without https:// or a path. The server does the real check. */
const cleanName = (domain: string) => domain.trim().replace(/^https?:\/\//i, "").split("/")[0];

export function SetupWizard({ suggestedDomain, minutes }: { suggestedDomain: string; minutes: { room: number; file: number } }) {
  const [step, setStep] = useState(0);
  const [siteName, setSiteName] = useState("");
  const [logo, setLogo] = useState<PickedLogo | null>(null);
  const [shortDescription, setShort] = useState("");
  const [description, setDescription] = useState("");
  const [domain, setDomain] = useState(suggestedDomain);
  const [recaptchaSiteKey, setSiteKey] = useState("");
  const [recaptchaSecretKey, setSecretKey] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ adminPath: string; domain: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  function go(to: number) {
    setStep(to);
    requestAnimationFrame(() => heading.current?.focus());
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (step === 2 && !recaptchaSiteKey !== !recaptchaSecretKey) return setError("Fill in both keys, or leave both empty.");
    if (step < LAST) return go(step + 1);
    setBusy(true);
    try {
      setDone(
        await api("/api/setup", "POST", {
          siteName,
          logo: logo?.base64 ?? null,
          logoIcon: logo?.icon,
          shortDescription,
          description,
          domain,
          recaptchaSiteKey,
          recaptchaSecretKey,
          email,
          password,
        }),
      );
    } catch (e) {
      const message = messageOf(e);
      setError(message);
      go(stepOf(message));
      setBusy(false);
    }
  }

  if (done) return <Done {...done} />;

  return (
    <Frame step={step}>
      <form onSubmit={submit} className="w-full max-w-xl">
        <h1 ref={heading} tabIndex={-1} className="text-3xl leading-tight font-extrabold text-balance outline-none sm:text-4xl">
          {["What is this site called?", "Where will people find it?", "How do you keep bots out?", "Who runs it?"][step]}
        </h1>
        <p className="mt-3 text-lg leading-relaxed text-pretty text-muted">
          {
            [
              "This is what visitors see. You can change all of it later.",
              "Visitors use the site through one domain. Opening it by IP address and port is only for you, to reach the admin panel.",
              "Visitors tick Google's \"I'm not a robot\" box before they open a room. For that, Google gives you two keys.",
              "You sign in with this to manage the site, its rooms and its settings.",
            ][step]
          }
        </p>

        <div className="mt-8 space-y-6">
          {step === 0 && (
            <>
              <TextField label="Project name" value={siteName} onChange={setSiteName} maxLength={60} required autoFocus />
              <Field label="Logo (optional)">{() => <LogoPicker current={logo?.preview ?? null} onPick={setLogo} />}</Field>
              <TextField
                label="Short description"
                hint="The headline on the home page."
                value={shortDescription}
                onChange={setShort}
                maxLength={90}
                placeholder={defaultHeadline(minutes.room)}
              />
              <Field label="Site description" hint="The text under the headline. Search engines and link previews show it too.">
                {(props) => (
                  <textarea
                    {...props}
                    rows={3}
                    className="field py-2.5 leading-relaxed"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={300}
                    placeholder={DEFAULT_DESCRIPTION}
                  />
                )}
              </Field>
            </>
          )}
          {step === 1 && (
            <TextField
              label="Primary domain"
              hint={
                <>
                  It doesn&apos;t have to work yet. The admin panel helps you connect it. Only trying the app out on your own
                  computer? Enter localhost.
                </>
              }
              value={domain}
              onChange={setDomain}
              placeholder="share.example.com"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              inputMode="url"
              required
              autoFocus
            />
          )}
          {step === 2 && (
            <>
              <CaptchaHelp domain={cleanName(domain)} />
              <TextField
                label="Site key"
                value={recaptchaSiteKey}
                onChange={(value) => setSiteKey(value.trim())}
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                autoFocus
              />
              <PasswordField
                label="Secret key"
                hint="No keys yet? Skip this and add them later in the admin panel, under Sharing. Until then the box is there, but it lets everyone through."
                value={recaptchaSecretKey}
                onChange={(value) => setSecretKey(value.trim())}
                autoComplete="off"
              />
            </>
          )}
          {step === LAST && (
            <>
              <TextField label="Admin email" type="email" value={email} onChange={setEmail} autoComplete="username" required autoFocus />
              <PasswordField
                label="Password"
                hint="At least 10 characters. The app sends no email, so keep it somewhere safe."
                value={password}
                onChange={setPassword}
                autoComplete="new-password"
                minLength={10}
                required
              />
            </>
          )}
          <Alert>{error}</Alert>
        </div>

        <div className="mt-9 flex gap-3">
          {step > 0 && (
            <button type="button" className="btn-quiet min-h-13 px-6 text-lg" onClick={() => {
                setError("");
                go(step - 1);
              }} disabled={busy}>
              Back
            </button>
          )}
          <button type="submit" className="btn-action min-h-13 px-6 text-lg" disabled={busy}>
            {step === 2 && !recaptchaSiteKey && !recaptchaSecretKey ? "Skip for now" : step < LAST ? "Continue" : busy ? "Installing" : "Install"}
          </button>
        </div>
      </form>

      <aside className="w-full max-w-md justify-self-end max-lg:hidden" aria-hidden>
        <SitePreview
          siteName={siteName}
          logo={logo?.preview ?? null}
          showName
          headline={shortDescription || defaultHeadline(minutes.room)}
          description={description || DEFAULT_DESCRIPTION}
          accent={DEFAULT_ACCENT}
          base={DEFAULT_BASE}
          mode="dark"
          roomMinutes={minutes.room}
          fileMinutes={minutes.file}
        />
        <p className="mt-3 text-sm text-muted">{(step > 0 && cleanName(domain)) || "Your home page"}</p>
      </aside>
    </Frame>
  );
}

function Frame({ step, children }: { step: number; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <span className="flex items-center gap-2.5 text-lg font-bold">
          <Mark />
          <span className="translate-y-px">Setup</span>
        </span>
        <ThemeToggle />
      </header>
      <ol className="mx-auto grid w-full max-w-6xl grid-cols-4 gap-2 px-5 sm:px-8">
        {STEPS.map((name, i) => (
          <li key={name} aria-current={i === step ? "step" : undefined}>
            <span className={`block h-2.5 rounded-[2px] ${i <= step ? "bg-tick" : "bg-spent"}`} />
            <span className={`mt-2 block text-sm ${i === step ? "font-semibold" : "text-muted"}`}>{name}</span>
          </li>
        ))}
      </ol>
      <main className="mx-auto grid w-full max-w-6xl flex-1 content-start items-start gap-x-16 px-5 pt-10 pb-16 sm:px-8 sm:pt-14 lg:grid-cols-[1.2fr_1fr]">
        {children}
      </main>
    </div>
  );
}

function Done({ adminPath, domain }: { adminPath: string; domain: string }) {
  const address = `${location.host}/${adminPath}`;
  const local = domain === "localhost" || domain.endsWith(".localhost");
  return (
    <Frame step={STEPS.length}>
      <div className="max-w-xl">
        <h1 className="text-3xl leading-tight font-extrabold text-balance sm:text-4xl">Installed. {local ? "Try it out." : "Now connect the domain."}</h1>
        <p className="mt-3 text-lg leading-relaxed text-pretty text-muted">
          {local
            ? `The site is open at http://${location.host}. Set a real domain in the admin panel when you put it online.`
            : `Visitors can use the site once ${domain} leads to this server. The admin panel has a script that sets that up with an SSL certificate, and checks when it works.`}
        </p>
        <dl className="mt-8 rounded-xl bg-surface p-5">
          <dt className="text-sm text-muted">Your admin panel, worth a bookmark</dt>
          <dd className="mt-1 font-mono text-lg break-all">{address}</dd>
        </dl>
        <a href={`/${adminPath}/${local ? "rooms" : "domain"}`} className="btn-action mt-8 min-h-13 px-6 text-lg">
          Open the admin panel
        </a>
      </div>
    </Frame>
  );
}
