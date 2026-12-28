import type { VoiceView } from "@/lib/types";
import { VoicePlayer } from "./voice-player";

export function VoiceMessage({ code, voice, mine, author }: { code: string; voice: VoiceView; mine: boolean; author: string }) {
  return (
    <div className={`w-full max-w-sm rounded-2xl p-3 ${mine ? "rounded-tr-sm bg-mine" : "rounded-tl-sm bg-surface"}`}>
      {voice.removed ? (
        <p className="px-1 text-muted">An admin deleted this voice message.</p>
      ) : (
        <VoicePlayer
          src={`/api/rooms/${code}/voice/${voice.id}`}
          ms={voice.ms}
          levels={voice.levels}
          label={mine ? "your voice message" : `${author}'s voice message`}
        />
      )}
    </div>
  );
}
