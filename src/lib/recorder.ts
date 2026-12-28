"use client";

import { MAX_VOICE_MS } from "./types";

export interface Recording {
  blob: Blob;
  ms: number;
  /** How loud it is from start to end, one hex digit per tick. Empty if this browser can't tell. */
  levels: string;
}

export interface Recorder {
  elapsed: () => number;
  /** One number from 0 to 1 for every tenth of a second so far. */
  heard: readonly number[];
  stop: () => void;
  /** Settles when recording ends: by stop(), at the time limit, or because the phone took the microphone away. */
  done: Promise<Recording>;
}

/** The first one this browser can make. AAC plays everywhere. Opus is for browsers that can't make AAC, like Firefox. */
const FORMATS = ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];
const BITS_PER_SECOND = 64_000;
const LISTEN_EVERY = 100;
export const TICKS = 48;

/** Asks for the microphone and starts recording. Has to be called from a tap or a click. */
export async function startRecording(signal: AbortSignal): Promise<Recorder> {
  if (!window.isSecureContext) throw new Error("Browsers only allow the microphone over HTTPS. Open this site with https:// to record.");
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error("This browser can't record. Update it, or try another one.");

  // Made before the question about the microphone: afterwards an iPhone no longer counts the tap, and keeps it silent.
  const context = window.AudioContext && new AudioContext();
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (error) {
    void context?.close();
    throw new Error(explain(error as DOMException));
  }

  const release = () => {
    stream.getTracks().forEach((track) => track.stop());
    if (context?.state !== "closed") void context?.close();
  };
  try {
    signal.throwIfAborted();
    return begin(stream, context, signal, release);
  } catch (error) {
    release();
    throw error;
  }
}

function begin(stream: MediaStream, context: AudioContext | undefined, signal: AbortSignal, release: () => void): Recorder {
  const mimeType = FORMATS.find((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: BITS_PER_SECOND });
  const loudness = context && meter(context, stream);
  const heard: number[] = [];
  const chunks: Blob[] = [];
  const startedAt = performance.now();
  let ms = 0;
  const elapsed = () => Math.min(MAX_VOICE_MS, ms || performance.now() - startedAt);
  const stop = () => {
    if (recorder.state === "inactive") return;
    ms = elapsed();
    recorder.stop();
  };

  const done = new Promise<Recording>((resolve, reject) => {
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.onerror = stop;
    recorder.onstop = () => {
      ms ||= elapsed();
      clearInterval(listening);
      release();
      const blob = new Blob(chunks, { type: (recorder.mimeType || mimeType || "").split(";")[0] });
      if (signal.aborted) reject(signal.reason);
      else if (!blob.size) reject(new Error("Nothing was recorded. Check your microphone and try again."));
      else resolve({ blob, ms, levels: summarize(heard) });
    };
  });
  const listening = setInterval(() => {
    if (loudness) heard.push(loudness());
    if (performance.now() - startedAt >= MAX_VOICE_MS) stop();
  }, LISTEN_EVERY);
  signal.addEventListener("abort", stop);
  recorder.start();
  return { elapsed, heard, stop, done };
}

/** Reads how loud the microphone is right now, on the decibel scale people hear in. */
function meter(context: AudioContext, stream: MediaStream) {
  const analyser = context.createAnalyser();
  context.createMediaStreamSource(stream).connect(analyser);
  void context.resume();
  const wave = new Float32Array(analyser.fftSize);
  return () => {
    analyser.getFloatTimeDomainData(wave);
    const rms = Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length);
    return Math.min(1, Math.max(0, (20 * Math.log10(rms || 1e-6) + 52) / 40));
  };
}

/** Squeezes the whole recording into the ticks of the player. Each one is the average of its part. */
function summarize(heard: number[]) {
  if (!heard.length) return "";
  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const from = Math.floor((i * heard.length) / TICKS);
    const part = heard.slice(from, Math.max(from + 1, Math.floor(((i + 1) * heard.length) / TICKS)));
    return part.reduce((sum, level) => sum + level, 0) / part.length;
  });
  // Someone who speaks softly gets a full-size picture too. Silence stays flat.
  const loudest = Math.max(0.3, ...ticks);
  return ticks.map((level) => Math.round((level / loudest) * 15).toString(16)).join("");
}

function explain(error: DOMException) {
  switch (error.name) {
    case "NotAllowedError":
      return "The microphone is blocked for this site. Allow it in your browser's settings for this site, then try again.";
    case "NotFoundError":
      return "No microphone found. Connect one and try again.";
    case "NotReadableError":
      return "Another app is using the microphone. Close it and try again.";
    default:
      return "The microphone didn't start. Try again.";
  }
}
