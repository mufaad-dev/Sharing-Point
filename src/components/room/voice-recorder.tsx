"use client";

import { LoaderCircle, SendHorizontal, Square, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf } from "@/lib/api";
import { clock } from "@/lib/format";
import { startRecording, type Recorder, type Recording } from "@/lib/recorder";
import { makeNonce } from "@/lib/socket";
import { uploadVoice } from "@/lib/transfer";
import { MAX_VOICE_MS, type MessageView } from "@/lib/types";
import { Progress } from "./progress";
import { pausePlayback, VoicePlayer } from "./voice-player";
import { Wave } from "./wave";

const LIMIT = clock(MAX_VOICE_MS);
/** From here on the time left is what matters. */
const NEARLY_FULL = 30_000;
const SHOWN = 56;

/** Takes the place of the message box from the first tap on the microphone until the recording is sent or thrown away. */
export function VoiceRecorder({ code, onSent, onClose }: { code: string; onSent: (message: MessageView) => void; onClose: (problem?: string) => void }) {
  const [recorder, setRecorder] = useState<Recorder | null>(null);
  const [recording, setRecording] = useState<(Recording & { url: string; nonce: string }) | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const sendWhenDone = useRef(false);
  const upload = useRef<AbortController>(null);
  const [, redraw] = useState(0);

  const send = useCallback(
    async (take: Recording & { nonce: string }) => {
      setError("");
      setProgress(0);
      upload.current = new AbortController();
      try {
        onSent(await uploadVoice(code, take, take.nonce, setProgress, upload.current.signal));
        onClose();
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        setError(messageOf(e)); // The recording stays here, ready to send again.
        setProgress(null);
      }
    },
    [code, onSent, onClose],
  );

  const latest = useRef({ send, onClose });
  useEffect(() => {
    latest.current = { send, onClose };
  });

  useEffect(() => {
    const control = new AbortController();
    let url = "";
    pausePlayback();
    (async () => {
      try {
        const started = await startRecording(control.signal);
        setRecorder(started);
        const result = await started.done;
        if (control.signal.aborted) return;
        url = URL.createObjectURL(result.blob);
        const take = { ...result, url, nonce: makeNonce() };
        setRecorder(null);
        setRecording(take);
        if (sendWhenDone.current) void latest.current.send(take);
      } catch (e) {
        if (!control.signal.aborted) latest.current.onClose(messageOf(e));
      }
    })();
    return () => {
      control.abort();
      upload.current?.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  // While recording: keep the ticks moving, and keep the phone's screen on. A phone that locks stops recording.
  useEffect(() => {
    if (!recorder) return;
    const timer = setInterval(() => redraw((n) => n + 1), 100);
    let lock: WakeLockSentinel | undefined;
    let over = false;
    navigator.wakeLock?.request("screen").then(
      (granted) => {
        if (over) void granted.release();
        else lock = granted;
      },
      () => {}, // Low battery, for example. It still records.
    );
    return () => {
      over = true;
      clearInterval(timer);
      void lock?.release();
    };
  }, [recorder]);

  const elapsed = recorder?.elapsed() ?? 0;
  const left = MAX_VOICE_MS - elapsed;
  const recent = recorder?.heard.slice(-SHOWN) ?? [];
  const full = recording && recording.ms >= MAX_VOICE_MS;

  return (
    <div>
      {error && (
        <p role="alert" className="px-1 pb-2 text-flag">
          {error}
        </p>
      )}
      <div className="rounded-2xl border border-tick bg-surface" role="group" aria-label="Voice message">
        <div className="flex min-h-16 flex-col justify-center px-4 pt-3 pb-1">
          {recording ? (
            <>
              <VoicePlayer src={recording.url} ms={recording.ms} levels={recording.levels} label="your recording" />
              {full && progress === null && (
                <p role="status" className="mt-2 text-sm">
                  That&apos;s {LIMIT}, the longest a voice message can be. Listen to it or send it.
                </p>
              )}
            </>
          ) : recorder ? (
            <div className="flex items-center gap-4">
              <Wave levels={[...Array(SHOWN - recent.length).fill(0), ...recent]} played={1} className="h-10 min-w-0 flex-1" />
              <p role="timer" className={`shrink-0 text-right tabular-nums ${left <= NEARLY_FULL ? "text-flag" : ""}`}>
                <span className="text-lg font-bold">{clock(left <= NEARLY_FULL ? left : Math.floor(elapsed / 1000) * 1000)}</span>{" "}
                <span className="text-sm">{left <= NEARLY_FULL ? "left" : `of ${LIMIT}`}</span>
              </p>
            </div>
          ) : (
            <p role="status" className="flex items-center gap-3">
              <LoaderCircle className="size-5 animate-spin" aria-hidden />
              Waiting for the microphone. Allow it if your browser asks.
            </p>
          )}
          {progress !== null && <Progress value={progress} label={progress < 1 ? `Sending, ${Math.floor(progress * 100)}%` : "Finishing"} />}
        </div>
        <div className="flex items-center gap-2 p-1.5">
          <button type="button" className="btn-icon w-auto gap-2 px-3 font-semibold" onClick={() => onClose()}>
            <Trash2 className="size-5" aria-hidden />
            <span className="translate-y-px">{recording || recorder ? "Delete" : "Cancel"}</span>
          </button>
          <span className="flex-1" />
          {recorder && (
            <button type="button" className="btn-quiet px-3 sm:px-4" onClick={recorder.stop}>
              <Square className="size-4 fill-current" aria-hidden />
              <span className="translate-y-px">Stop</span>
            </button>
          )}
          <button
            type="button"
            className="btn-action px-3 sm:px-4"
            disabled={(!recorder && !recording) || progress !== null}
            onClick={() => {
              if (recording) return void send(recording);
              sendWhenDone.current = true;
              recorder?.stop();
            }}
          >
            <SendHorizontal className="size-5" aria-hidden />
            <span className="translate-y-px">Send</span>
          </button>
        </div>
      </div>
      <p role="status" className="sr-only">
        {recorder ? "Recording" : recording ? "Recording stopped" : ""}
      </p>
    </div>
  );
}
