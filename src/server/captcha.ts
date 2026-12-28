import "server-only";
import { config } from "./config";
import { HttpError } from "./http";

/** Which secret key Google refused last, so the admin panel can say so. */
const store = globalThis as unknown as { __spRefusedSecret?: string };
export const captchaRefused = () => store.__spRefusedSecret === config.recaptcha.secretKey;

/** Asks Google whether the token from the checkbox is real. Any doubt means no room. */
export async function verifyCaptcha(token: string) {
  const { secretKey, host } = config.recaptcha;

  let result: { success?: boolean; "error-codes"?: string[] };
  try {
    const response = await fetch(`${host}/recaptcha/api/siteverify`, {
      method: "POST",
      body: new URLSearchParams({ secret: secretKey, response: token }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    result = await response.json();
  } catch (error) {
    console.error("[captcha] could not reach Google:", error);
    throw new HttpError(502, "Couldn't reach Google to confirm the check. Try again.");
  }
  if (!result.success) {
    const codes = result["error-codes"] ?? [];
    if (codes.some((c) => c.includes("secret"))) {
      store.__spRefusedSecret = secretKey;
      console.error("[captcha] Google refused the reCAPTCHA secret key. Correct it in the admin panel, under Sharing.");
    }
    throw new HttpError(403, "Google didn't accept that check. Tick the box again.");
  }
  store.__spRefusedSecret = undefined;
}
