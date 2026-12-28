"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { Field, PasswordField, TextField } from "../form";
import { usePanel } from "./shell";
import { FormSection, PageTitle } from "./ui";

export function Account() {
  const { settings, save, email: savedEmail, setEmail: setSavedEmail } = usePanel();
  const [email, setEmail] = useState(savedEmail);
  const [newPassword, setNewPassword] = useState("");
  const [currentPassword, setCurrent] = useState("");
  const [adminPath, setAdminPath] = useState(settings.adminPath);

  return (
    <>
      <PageTitle title="Account" />
      <FormSection
        title="Sign-in"
        intro="A new password signs out every other device."
        onSave={async () => {
          const saved = await api<{ email: string }>("/api/admin/account", "PATCH", {
            email,
            currentPassword,
            ...(newPassword && { newPassword }),
          });
          setSavedEmail(saved.email);
          setEmail(saved.email);
          setNewPassword("");
          setCurrent("");
        }}
      >
        <div className="max-w-md space-y-6">
          <TextField label="Email" type="email" value={email} onChange={setEmail} autoComplete="username" required />
          <PasswordField
            label="New password"
            hint="At least 10 characters. Leave it empty to keep the one you have."
            value={newPassword}
            onChange={setNewPassword}
            autoComplete="new-password"
            minLength={10}
          />
          <PasswordField
            label="Current password"
            hint="Needed for any change here."
            value={currentPassword}
            onChange={setCurrent}
            autoComplete="current-password"
            required
          />
        </div>
      </FormSection>

      <FormSection
        title="Admin address"
        intro="The page where you sign in. A name nobody would guess keeps strangers away from the sign-in form. The old address stops working at once."
        onSave={async () => setAdminPath((await save({ adminPath })).adminPath)}
      >
        <Field label="Address" hint="Letters, numbers, dashes and underscores.">
          {(props) => (
            <span className="flex max-w-md items-center gap-2">
              <span className="font-mono text-lg text-muted">/</span>
              <input
                {...props}
                className="field font-mono"
                value={adminPath}
                onChange={(e) => setAdminPath(e.target.value)}
                minLength={2}
                maxLength={40}
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                required
              />
            </span>
          )}
        </Field>
      </FormSection>
    </>
  );
}
