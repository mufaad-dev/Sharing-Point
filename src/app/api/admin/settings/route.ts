import { z } from "zod";
import { hashPassword } from "../../../../../bin/password.mjs";
import { requireAdmin } from "@/server/admin-auth";
import { adminSettings } from "@/server/admin-views";
import { forgetDomain } from "@/server/domain";
import { HttpError, readJson, route } from "@/server/http";
import { deleteLogo, storeLogo } from "@/server/logo";
import { sendOutLocked } from "@/server/realtime";
import { captchaKeysProblem, rules } from "@/server/setting-rules";
import { saveSettings, settings } from "@/server/settings";

const Body = z
  .object({
    siteName: rules.siteName,
    shortDescription: rules.shortDescription,
    description: rules.description,
    logo: rules.logo,
    logoIcon: rules.logoIcon,
    showName: rules.showName,
    accentColor: rules.accentColor,
    baseColor: rules.baseColor,
    defaultTheme: rules.defaultTheme,
    domain: rules.domain,
    adminPath: rules.adminPath,
    roomMinutes: rules.roomMinutes,
    fileMinutes: rules.fileMinutes,
    voiceMinutes: rules.voiceMinutes,
    maxFileMb: rules.maxFileMb,
    maxRoomMb: rules.maxRoomMb,
    adminNotice: rules.adminNotice,
    siteLocked: rules.siteLocked,
    sitePassword: rules.sitePassword,
    recaptchaSiteKey: rules.recaptchaSiteKey,
    recaptchaSecretKey: rules.recaptchaSecretKey,
  })
  .partial();

/** Saves whichever settings are sent and returns them all. */
export const PATCH = route(async (request: Request) => {
  await requireAdmin(request);
  const { logo, logoIcon, sitePassword, ...data } = await readJson(request, Body);

  const next = { ...settings(), ...data };
  if (next.maxRoomMb < next.maxFileMb) throw new HttpError(400, "A room has to hold at least one file of the largest size.");
  const keysProblem = data.recaptchaSiteKey !== undefined && captchaKeysProblem(next.recaptchaSiteKey, next.recaptchaSecretKey);
  if (keysProblem) throw new HttpError(400, keysProblem);

  if (data.siteLocked && !sitePassword && !next.sitePasswordHash) throw new HttpError(400, "Choose a password before you lock the site.");

  const oldLogo = settings().logoFile;
  const logoFile = logo ? await storeLogo(logo, logoIcon) : logo;
  const domainChanged = next.domain !== settings().domain;
  await saveSettings({
    ...data,
    ...(logoFile !== undefined && { logoFile }),
    ...(sitePassword && { sitePasswordHash: await hashPassword(sitePassword) }),
  });
  if (data.siteLocked || sitePassword) sendOutLocked();
  await deleteLogo(oldLogo);
  if (domainChanged) forgetDomain();
  return Response.json(adminSettings());
});
