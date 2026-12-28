import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";
import { cookies } from "next/headers";
import { cookieOf, isHttps } from "./client";
import { HttpError } from "./http";
import { settings } from "./settings";

/**
 * The password an admin can put on the whole public site. A browser that entered it gets a signed
 * pass in a cookie. The signature covers the password's hash, so a new password ends every old pass.
 */
const COOKIE = "sp_site";
const DAYS = 7;

export const lockedError = () => new HttpError(423, "This site needs a password. Load the page again to enter it.");

const sign = (until: string) => {
  const { instanceSecret, sitePasswordHash } = settings();
  return createHmac("sha256", instanceSecret).update(`site-pass:${until}:${sitePasswordHash}`).digest();
};

/** May whoever sent these headers use the site? The admin panel doesn't ask. */
export function mayEnter(headers: IncomingHttpHeaders) {
  if (!settings().siteLocked) return true;
  const [until, signature = ""] = cookieOf(headers, COOKIE).split(".");
  if (!/^\d+$/.test(until) || Number(until) < Date.now()) return false;
  const given = Buffer.from(signature, "base64url");
  const right = sign(until);
  return given.length === right.length && timingSafeEqual(given, right);
}

/** Call after the right password. */
export async function letIn(request: Request) {
  const until = String(Date.now() + DAYS * 86_400_000);
  (await cookies()).set(COOKIE, `${until}.${sign(until).toString("base64url")}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps(request),
    path: "/",
    maxAge: DAYS * 86_400,
  });
}
