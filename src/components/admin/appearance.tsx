"use client";

import { useState } from "react";
import { DEFAULT_DESCRIPTION, defaultHeadline } from "@/lib/site-text";
import { HEX_COLOR, PRESETS } from "@/lib/theme";
import { CheckField, Field, TextField } from "../form";
import { LogoPicker, type PickedLogo } from "../logo-picker";
import { SitePreview } from "../site-preview";
import { usePanel } from "./shell";
import { FormSection, PageTitle } from "./ui";

export function Appearance() {
  const { settings, save } = usePanel();
  const [siteName, setSiteName] = useState(settings.siteName);
  const [shortDescription, setShort] = useState(settings.shortDescription);
  const [description, setDescription] = useState(settings.description);
  const [showName, setShowName] = useState(settings.showName);
  /** Undefined until the logo is touched, null when it's removed. */
  const [logo, setLogo] = useState<PickedLogo | null | undefined>();
  const [accent, setAccent] = useState(settings.accentColor);
  const [base, setBase] = useState(settings.baseColor);
  const [defaultTheme, setDefaultTheme] = useState(settings.defaultTheme);

  const shownLogo = logo === undefined ? settings.logoUrl : (logo?.preview ?? null);
  const preview = {
    siteName,
    logo: shownLogo,
    showName,
    headline: shortDescription || defaultHeadline(settings.roomMinutes),
    description: description || DEFAULT_DESCRIPTION,
    accent: HEX_COLOR.test(accent) ? accent : settings.accentColor,
    base: HEX_COLOR.test(base) ? base : settings.baseColor,
    roomMinutes: settings.roomMinutes,
    fileMinutes: settings.fileMinutes,
  };

  return (
    <>
      <PageTitle title="Appearance">Make the site your own. Visitors see changes the next time they load a page.</PageTitle>
      <div className="grid items-start gap-x-12 gap-y-10 xl:grid-cols-[1fr_22rem]">
        <div>
          <FormSection
            title="Name and text"
            onSave={async () => {
              await save({ siteName, shortDescription, description, showName, ...(logo !== undefined && { logo: logo?.base64 ?? null, logoIcon: logo?.icon }) });
              setLogo(undefined);
            }}
          >
            <TextField label="Project name" value={siteName} onChange={setSiteName} maxLength={60} required />
            <Field label="Logo">{() => <LogoPicker current={shownLogo} onPick={setLogo} />}</Field>
            {shownLogo && (
              <CheckField label="Show the name next to the logo" hint="Turn this off if your logo already has the name in it." checked={showName} onChange={setShowName} />
            )}
            <TextField
              label="Short description"
              hint="The headline on the home page."
              value={shortDescription}
              onChange={setShort}
              maxLength={90}
              placeholder={defaultHeadline(settings.roomMinutes)}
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
          </FormSection>

          <FormSection
            title="Colors"
            intro="Pick two colors and the rest of the dark and light themes follow. Text is kept readable whatever you choose."
            onSave={() => save({ accentColor: accent.toLowerCase(), baseColor: base.toLowerCase(), defaultTheme })}
          >
            <div className="flex flex-wrap gap-2" role="group" aria-label="Ready-made color pairs">
              {PRESETS.map((preset) => {
                const active = preset.accent === accent.toLowerCase() && preset.base === base.toLowerCase();
                return (
                  <button
                    key={preset.name}
                    type="button"
                    className={`btn-quiet px-3 ${active ? "border-tick bg-raised" : ""}`}
                    aria-pressed={active}
                    onClick={() => {
                      setAccent(preset.accent);
                      setBase(preset.base);
                    }}
                  >
                    <span className="flex overflow-hidden rounded-full border border-line" aria-hidden>
                      <span className="h-5 w-2.5" style={{ background: preset.base }} />
                      <span className="h-5 w-2.5" style={{ background: preset.accent }} />
                    </span>
                    <span className="translate-y-px">{preset.name}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-6">
              <ColorField label="Accent" hint="Buttons and time left." value={accent} onChange={setAccent} />
              <ColorField label="Background" hint="Tints both themes." value={base} onChange={setBase} />
            </div>
            <fieldset>
              <legend className="mb-1.5 font-semibold">Theme for new visitors</legend>
              <div className="flex gap-6">
                {(["dark", "light"] as const).map((mode) => (
                  <label key={mode} className="flex min-h-11 cursor-pointer items-center gap-2.5">
                    <input type="radio" name="theme" className="size-5 accent-tick" checked={defaultTheme === mode} onChange={() => setDefaultTheme(mode)} />
                    {mode === "dark" ? "Dark" : "Light"}
                  </label>
                ))}
              </div>
              <p className="text-sm text-muted">Anyone can still switch with the button at the top of the page.</p>
            </fieldset>
          </FormSection>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6" aria-label="Preview">
          <SitePreview {...preview} mode="dark" />
          <SitePreview {...preview} mode="light" />
        </aside>
      </div>
    </>
  );
}

function ColorField({ label, hint, value, onChange }: { label: string; hint: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field label={label} hint={hint}>
      {(props) => (
        <span className="flex gap-2">
          <input
            type="color"
            aria-label={`${label}, color picker`}
            className="size-11 shrink-0 cursor-pointer rounded-lg border border-line bg-surface p-1"
            value={HEX_COLOR.test(value.toLowerCase()) ? value.toLowerCase() : "#000000"}
            onChange={(e) => onChange(e.target.value)}
          />
          <input
            {...props}
            className="field w-32 font-mono"
            value={value}
            onChange={(e) => onChange(e.target.value.trim())}
            maxLength={7}
            pattern="#[0-9a-fA-F]{6}"
            title="A color like #ffc845"
            spellCheck={false}
            required
          />
        </span>
      )}
    </Field>
  );
}
