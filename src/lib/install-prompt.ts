/** Chrome, Edge and Samsung Internet hand this over when the site can be installed as an app. */
export interface InstallPrompt extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Fires on the window when an offer comes in, or when the app has been installed. */
export const PROMPT_CHANGED = "installpromptchange";

type Holder = { __installPrompt?: InstallPrompt | null };
const holder = () => window as unknown as Holder;

/** Runs at the top of every page. The browser makes its offer once and doesn't wait for the app to load. */
export const catchInstallPrompt = `(function(){function keep(e){window.__installPrompt=e;dispatchEvent(new Event("${PROMPT_CHANGED}"))}addEventListener("beforeinstallprompt",function(e){e.preventDefault();keep(e)});addEventListener("appinstalled",function(){keep(null)})})();`;

export const hasInstallPrompt = () => !!holder().__installPrompt;

/** Asks the person. An offer works once: after a no, the browser makes a new one some other time. */
export async function askToInstall() {
  const offer = holder().__installPrompt;
  holder().__installPrompt = null;
  await offer?.prompt();
}
