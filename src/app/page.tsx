import { Dial } from "@/components/dial";
import { EnterCode } from "@/components/enter-code";
import { StartSharing } from "@/components/start-sharing";
import { TopBar } from "@/components/top-bar";
import { minutesLabel } from "@/lib/format";
import { DEFAULT_DESCRIPTION, defaultHeadline } from "@/lib/site-text";
import { config, limits } from "@/server/config";
import { settings } from "@/server/settings";

export const dynamic = "force-dynamic";

export default function Home() {
  const { roomMinutes, fileMinutes } = limits();
  const { shortDescription, description } = settings();
  const room = minutesLabel(roomMinutes);
  const file = minutesLabel(fileMinutes);

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <main className="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-x-16 gap-y-14 px-5 pt-6 pb-14 sm:px-8 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <h1 className="max-w-[16ch] text-[clamp(2.35rem,6vw,4rem)] leading-[1.06] font-extrabold tracking-[-0.02em] text-balance">
            {shortDescription || defaultHeadline(roomMinutes)}
          </h1>
          <p className="mt-5 max-w-[46ch] text-lg leading-relaxed text-pretty text-muted">
            {description || DEFAULT_DESCRIPTION}
          </p>
          <div className="mt-9 flex flex-col gap-4 sm:flex-row sm:items-start">
            <StartSharing siteKey={config.recaptcha.siteKey} host={config.recaptcha.host} />
            <EnterCode />
          </div>
        </div>

        <figure className="mx-auto w-full max-w-md">
          <Dial minutes={roomMinutes} fileMinutes={fileMinutes} value={roomMinutes} animate />
          <figcaption className="mt-2 space-y-3 text-[0.975rem] leading-relaxed text-pretty text-muted">
            <p>
              <strong className="font-semibold text-text">Outer ring, the room.</strong> After {room} it closes and the whole chat is
              deleted. Whoever opened it can renew the time.
            </p>
            <p>
              <strong className="font-semibold text-text">Inner ring, each file.</strong> It leaves the server after {file}, or as soon as
              everyone else in the room has downloaded it.
            </p>
          </figcaption>
        </figure>
      </main>
    </div>
  );
}
