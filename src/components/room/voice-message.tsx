import { clock } from "@/lib/format";
import { useServerNow } from "@/lib/server-clock";
import type { VoiceView } from "@/lib/types";
import { VoicePlayer } from "./voice-player";

export function VoiceMessage({ code, voice, mine, author }: { code: string; voice: VoiceView; mine: boolean; author: string }) {
  const left = voice.expiresAt - useServerNow();
  // The server deletes it within seconds of its time. The player goes away right at that moment.
  const gone = voice.gone ?? (left <= 0 ? "expired" : null);
  return (
    <div className={`w-full max-w-sm rounded-2xl p-3 ${mine ? "rounded-tr-sm bg-mine" : "rounded-tl-sm bg-surface"}`}>
      {gone ? (
        <p className="px-1 text-muted">
          {gone === "expired" ? "This voice message expired and was removed from the server." : "An admin deleted this voice message."}
        </p>
      ) : (
        <>
          <VoicePlayer
            src={`/api/rooms/${code}/voice/${voice.id}`}
            ms={voice.ms}
            levels={voice.levels}
            label={mine ? "your voice message" : `${author}'s voice message`}
          />
          <p className={`mt-1.5 px-1 text-sm tabular-nums ${left < 60_000 ? "text-flag" : "text-muted"}`}>Expires in {clock(left)}</p>
        </>
      )}
    </div>
  );
}
