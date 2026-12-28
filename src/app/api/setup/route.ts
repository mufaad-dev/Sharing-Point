import { z } from "zod";
import { hashPassword } from "../../../../bin/password.mjs";
import { signIn } from "@/server/admin-auth";
import { forgetDomain } from "@/server/domain";
import { HttpError, readJson, route } from "@/server/http";
import { deleteLogo, storeLogo } from "@/server/logo";
import { captchaKeysProblem, rules } from "@/server/setting-rules";
import { install, isInstalled, settings } from "@/server/settings";

const Body = z.object({
  siteName: rules.siteName,
  shortDescription: rules.shortDescription,
  description: rules.description,
  logo: rules.logo,
  logoIcon: rules.logoIcon,
  domain: rules.domain,
  recaptchaSiteKey: rules.recaptchaSiteKey.default(""),
  recaptchaSecretKey: rules.recaptchaSecretKey.default(""),
  email: rules.email,
  password: rules.password,
});

const finished = () => new HttpError(409, "The setup has already been finished.");

/** The last step of the wizard. Saves everything at once, or nothing. Works a single time. */
export const POST = route(async (request: Request) => {
  if (isInstalled()) throw finished();
  const { email, password, logo, logoIcon, ...site } = await readJson(request, Body);
  const keysProblem = captchaKeysProblem(site.recaptchaSiteKey, site.recaptchaSecretKey);
  if (keysProblem) throw new HttpError(400, keysProblem);

  const logoFile = logo ? await storeLogo(logo, logoIcon) : null;
  const admin = await install({ ...site, logoFile }, { email, passwordHash: await hashPassword(password) });
  if (!admin) {
    await deleteLogo(logoFile);
    throw finished();
  }
  forgetDomain();
  await signIn(request, admin.id);
  return Response.json({ adminPath: settings().adminPath, domain: settings().domain }, { status: 201 });
});
