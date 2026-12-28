"use client";

import { useState } from "react";
import { CaptchaHelp } from "../captcha-help";
import { CheckField, CopyButton, Field, NumberField, PasswordField, TextField } from "../form";
import { usePanel } from "./shell";
import { FormSection, PageTitle } from "./ui";

export function Sharing() {
  const { settings, save } = usePanel();
  const [roomMinutes, setRoom] = useState(settings.roomMinutes);
  const [fileMinutes, setFile] = useState(settings.fileMinutes);
  const [voiceMinutes, setVoice] = useState(settings.voiceMinutes);
  const [maxFileMb, setMaxFile] = useState(settings.maxFileMb);
  const [maxRoomMb, setMaxRoom] = useState(settings.maxRoomMb);
  const [adminNotice, setNotice] = useState(settings.adminNotice);
  const [siteLocked, setLocked] = useState(settings.siteLocked);
  const [sitePassword, setSitePassword] = useState("");
  const [siteKey, setSiteKey] = useState(settings.recaptchaSiteKey);
  const [secretKey, setSecretKey] = useState("");

  const cron = `* * * * * curl -fsS -H "Authorization: Bearer ${settings.cronSecret}" http://127.0.0.1:${settings.port}/api/cron/all > /dev/null`;

  return (
    <>
      <PageTitle title="Sharing">How long things last, how big they can be, and who gets in.</PageTitle>

      <FormSection
        title="Time and size"
        intro="A new room time applies to rooms opened or renewed from now on. The other two times apply to what people send from now on."
        onSave={() => save({ roomMinutes, fileMinutes, voiceMinutes, maxFileMb, maxRoomMb })}
      >
        <div className="grid gap-6 sm:grid-cols-2">
          <NumberField label="A room stays open for" unit="minutes" value={roomMinutes} onChange={setRoom} min={5} max={1440} required />
          <NumberField
            label="A file stays on the server for"
            unit="minutes"
            hint="It leaves sooner once everyone else in the room has downloaded it."
            value={fileMinutes}
            onChange={setFile}
            min={1}
            max={1440}
            required
          />
          <NumberField
            label="A voice message stays on the server for"
            unit="minutes"
            hint="Played or not. The recording itself can be up to 3 minutes long."
            value={voiceMinutes}
            onChange={setVoice}
            min={3}
            max={1440}
            required
          />
          <NumberField
            label="Largest file"
            unit="MB"
            hint="Raising this? Run the script on the Domain page again, because nginx or Apache has the same limit."
            value={maxFileMb}
            onChange={setMaxFile}
            min={1}
            max={10000}
            required
          />
          <NumberField
            label="Most a room can hold at once"
            unit="MB"
            hint="Files and voice messages together."
            value={maxRoomMb}
            onChange={setMaxRoom}
            min={1}
            max={100000}
            required
          />
        </div>
      </FormSection>

      <FormSection
        id="site-password"
        title="Site password"
        intro={
          settings.siteLocked
            ? "The site is locked. Visitors need the password for the home page, for every room and for the links people share."
            : "Lock the site so that only people with the password can open the home page, a room or a shared link. This admin panel keeps its own sign-in."
        }
        onSave={async () => {
          await save({ siteLocked, ...(sitePassword && { sitePassword }) });
          setSitePassword("");
        }}
      >
        <CheckField
          label="Ask visitors for a password"
          hint="Whoever is in a room when you switch this on has to enter it too. Their room stays."
          checked={siteLocked}
          onChange={setLocked}
        />
        {(siteLocked || settings.hasSitePassword) && (
          <div className="max-w-md">
            <PasswordField
              label="Password for visitors"
              hint="At least 8 characters. A browser remembers it for 7 days. After you change it, everyone has to enter the new one."
              value={sitePassword}
              onChange={setSitePassword}
              autoComplete="new-password"
              minLength={8}
              placeholder={settings.hasSitePassword ? "Saved. Type to replace it." : ""}
              required={siteLocked && !settings.hasSitePassword}
            />
          </div>
        )}
      </FormSection>

      <FormSection title="Privacy" onSave={() => save({ adminNotice })}>
        <CheckField
          label="Tell visitors that the admin can see their room"
          hint="Shows a line under the list of people in every room."
          checked={adminNotice}
          onChange={setNotice}
        />
      </FormSection>

      <FormSection
        id="recaptcha"
        title="reCAPTCHA"
        intro={
          settings.captchaRefused
            ? "Google refused the secret key, so nobody can open a room. Copy it from Google again."
            : settings.usesTestCaptcha
              ? "Visitors tick a box before they open a room. It uses Google's test keys now, which let everyone through, so add your own."
              : "Your own keys are in use, and a change works at once. Clear both fields to go back to Google's test keys."
        }
        onSave={async () => {
          // An empty secret field means "keep the one you have", unless the site key was cleared too.
          const secret = secretKey || !siteKey ? { recaptchaSecretKey: secretKey } : {};
          await save({ recaptchaSiteKey: siteKey, ...secret });
          setSecretKey("");
        }}
      >
        {settings.usesTestCaptcha && <CaptchaHelp domain={settings.domain} />}
        <div className="grid gap-6 sm:grid-cols-2">
          <TextField label="Site key" value={siteKey} onChange={setSiteKey} autoComplete="off" spellCheck={false} />
          <PasswordField
            label="Secret key"
            value={secretKey}
            onChange={setSecretKey}
            autoComplete="new-password"
            placeholder={settings.hasRecaptchaSecret ? "Saved. Type to replace it." : ""}
          />
        </div>
      </FormSection>

      <section className="border-t border-line py-8">
        <h2 className="text-xl font-bold">Cleanup by cron</h2>
        <p className="mt-1.5 max-w-[62ch] leading-relaxed text-pretty text-muted">
          The app removes expired rooms, files and voice messages by itself every 5 seconds. This line for the server&apos;s crontab is a second safety net. It
          contains a secret, so don&apos;t share it.
        </p>
        <div className="mt-5" />
        <Field label="Crontab line">
          {(props) => (
            <pre {...props} className="overflow-x-auto rounded-xl border border-line bg-code px-4 py-3 font-mono text-sm" tabIndex={0}>
              {cron}
            </pre>
          )}
        </Field>
        <div className="mt-3">
          <CopyButton text={cron} label="Copy the line" />
        </div>
      </section>
    </>
  );
}
