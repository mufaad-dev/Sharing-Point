import "server-only";
import { z } from "zod";
import { HEX_COLOR } from "@/lib/theme";
import { MAX_VOICE_MS } from "@/lib/types";
import { cleanDomain } from "./host";
import { MAX_LOGO_BYTES } from "./logo";

/** The rules for every setting, shared by the setup wizard and the admin panel. */

const line = (max: number, what: string) =>
  z
    .string()
    .trim()
    .max(max, `Keep the ${what} under ${max} characters.`)
    .transform((s) => s.replace(/\s+/g, " "));

const whole = (min: number, max: number, what: string) =>
  z.number(`Enter a number for the ${what}.`).int(`Use a whole number for the ${what}.`).min(min, `The ${what} can't be less than ${min}.`).max(max, `The ${what} can't be more than ${max}.`);

const color = z.string().toLowerCase().regex(HEX_COLOR, "Use a color like #ffc845.");

const captchaKey = z.string().trim().max(200).regex(/^[\w-]*$/, "A reCAPTCHA key only has letters, numbers, dashes and underscores.");

/** What's wrong with a pair of reCAPTCHA keys, or null. Both empty means Google's test keys. */
export function captchaKeysProblem(siteKey: string, secretKey: string) {
  if (!siteKey !== !secretKey) return "reCAPTCHA needs both keys. Fill in the site key and the secret key, or clear both.";
  if (siteKey && siteKey === secretKey) return "The reCAPTCHA site key and secret key are the same. Google shows two different ones.";
  return null;
}

/** Addresses the app uses itself. */
const RESERVED = ["api", "brand", "s", "setup", "unlock"];

export const rules = {
  siteName: line(60, "project name").pipe(z.string().min(1, "Enter a project name.")),
  shortDescription: line(90, "short description"),
  description: line(300, "site description"),
  domain: z.string().transform((value, ctx) => {
    const domain = cleanDomain(value);
    if (domain) return domain;
    ctx.addIssue({ code: "custom", message: "Enter a domain name like share.example.com, not an IP address." });
    return z.NEVER;
  }),
  /** base64, or null to remove it. */
  logo: z.string().max(Math.ceil((MAX_LOGO_BYTES * 4) / 3) + 4, "Use a logo under 2 MB.").nullable(),
  /** The logo as a PNG of at most 512 by 512, for the app icon. */
  logoIcon: z.string().max(2_000_000).nullish(),
  showName: z.boolean(),
  accentColor: color,
  baseColor: color,
  defaultTheme: z.enum(["dark", "light"]),
  adminPath: z
    .string()
    .trim()
    .toLowerCase()
    .transform((s) => s.replace(/^\/+|\/+$/g, ""))
    .pipe(
      z
        .string()
        .regex(/^[a-z0-9][a-z0-9_-]{1,39}$/, "Use 2 to 40 letters, numbers, dashes or underscores for the admin address.")
        .refine((s) => !RESERVED.includes(s), "The app already uses that address. Pick another."),
    ),
  roomMinutes: whole(5, 1440, "room time"),
  fileMinutes: whole(1, 1440, "file time"),
  voiceMinutes: whole(MAX_VOICE_MS / 60_000, 1440, "voice message time"),
  maxFileMb: whole(1, 10_000, "file size limit"),
  maxRoomMb: whole(1, 100_000, "room size limit"),
  adminNotice: z.boolean(),
  siteLocked: z.boolean(),
  sitePassword: z.string().min(8, "Use at least 8 characters for the site password.").max(200),
  recaptchaSiteKey: captchaKey,
  recaptchaSecretKey: captchaKey,
  email: z.string().trim().toLowerCase().max(200).pipe(z.email("Enter a valid email address.")),
  password: z.string().min(10, "Use at least 10 characters for the password.").max(200),
};
