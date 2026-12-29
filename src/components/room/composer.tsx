"use client";

import { Code, Mic, Paperclip, SendHorizontal } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type MouseEvent } from "react";
import { messageOf } from "@/lib/api";
import { SAVE, useKeepOpen } from "@/lib/app-update";
import { putDraft, takeDraft } from "@/lib/draft";
import { LANGUAGES } from "@/lib/languages";
import { makeNonce, type Ask } from "@/lib/socket";
import type { MessageView, RoomToServer } from "@/lib/types";
import { VoiceRecorder } from "./voice-recorder";

interface Props {
  code: string;
  ask: Ask<RoomToServer>;
  onSent: (m: MessageView) => void;
  onFiles: (files: File[]) => void;
}

/** A button that is pressed takes the focus from the text box, and with it the phone's keyboard. */
const keepKeyboard = (e: MouseEvent) => e.preventDefault();

export function Composer({ code, ask, onSent, onFiles }: Props) {
  const [text, setText] = useState("");
  const [isCode, setIsCode] = useState(false);
  const [language, setLanguage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [speaking, setSpeaking] = useState(false);
  // Sending the same draft again reuses its number, so the server can tell it already has it.
  const draft = useRef({ key: "", nonce: "" });
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const microphone = useRef<HTMLButtonElement>(null);

  const doneSpeaking = useCallback((problem = "") => {
    setSpeaking(false);
    setError(problem);
  }, []);
  // The buttons of the recorder are gone, so put the keyboard back where it came from.
  useEffect(() => {
    if (!speaking) return;
    return () => microphone.current?.focus();
  }, [speaking]);

  useKeepOpen(sending || speaking);
  useEffect(() => {
    const saved = takeDraft(code);
    if (!saved) return;
    setText(saved.text);
    setIsCode(saved.isCode);
    setLanguage(saved.language);
    input.current?.focus();
  }, [code]);
  useEffect(() => {
    if (!text) return;
    const save = () => putDraft(code, { text, isCode, language });
    addEventListener(SAVE, save);
    return () => removeEventListener(SAVE, save);
  }, [code, text, isCode, language]);

  // Grow with the content. The stylesheet sets the limit, from the height that is left above the keyboard.
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text, isCode, speaking]);

  async function send() {
    if (!text.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      const key = JSON.stringify([isCode, language, text]);
      if (draft.current.key !== key) draft.current = { key, nonce: makeNonce() };
      const { nonce } = draft.current;
      onSent(
        await ask(
          "message",
          isCode
            ? { kind: "CODE", body: text.replace(/\s+$/, ""), language: language || null, nonce }
            : { kind: "TEXT", body: text.trim(), nonce },
        ),
      );
      draft.current = { key: "", nonce: "" };
      setText((now) => (now.startsWith(text) ? now.slice(text.length) : now)); // Keeps what was typed while it was sending.
      setIsCode(false);
    } catch (e) {
      setError(messageOf(e)); // The text stays in the box, ready to send again.
    } finally {
      setSending(false);
      input.current?.focus();
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      const touch = matchMedia("(pointer: coarse)").matches;
      // Code needs new lines, and phone keyboards have no Shift+Enter.
      const sends = isCode || touch ? e.ctrlKey || e.metaKey : !e.shiftKey;
      if (sends) {
        e.preventDefault();
        void send();
      }
    }
    if (e.key === "Tab" && isCode && !e.shiftKey && text) {
      e.preventDefault();
      const { selectionStart: from, selectionEnd: to } = e.currentTarget;
      e.currentTarget.setRangeText("  ", from, to, "end");
      setText(e.currentTarget.value);
    }
  }

  function onPaste(e: ClipboardEvent) {
    // A copied screenshot arrives as a file. Copied text sometimes brings a picture of itself along: keep the text.
    const files = [...e.clipboardData.files];
    if (files.length && !e.clipboardData.types.includes("text/plain")) {
      e.preventDefault();
      onFiles(files);
    }
  }

  return (
    <div className="shrink-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-5">
      <div className="mx-auto max-w-3xl">
        {speaking && <VoiceRecorder code={code} onSent={onSent} onClose={doneSpeaking} />}
        {error && (
          <p role="alert" className="px-1 pb-2 text-flag">
            {error}
          </p>
        )}
        <div className={`rounded-2xl border border-line bg-surface focus-within:border-tick ${speaking ? "hidden" : ""}`}>
          <textarea
            ref={input}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            placeholder={isCode ? "Paste or type code" : "Write a message"}
            aria-label={isCode ? "Code" : "Message"}
            spellCheck={!isCode}
            autoCapitalize={isCode ? "none" : undefined}
            className={`block max-h-[40cqh] w-full resize-none bg-transparent px-4 pt-3.5 pb-1 leading-relaxed outline-none placeholder:text-muted ${isCode ? "min-h-[min(7rem,40cqh)] font-mono text-base whitespace-pre sm:text-[0.9rem]" : "text-base"}`}
          />
          <div className="flex items-center gap-1 p-1.5">
            <input
              ref={picker}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                onFiles([...(e.target.files ?? [])]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="btn-icon"
              onClick={() => picker.current?.click()}
              aria-label="Attach files"
              title="Attach files"
            >
              <Paperclip className="size-5" aria-hidden />
            </button>
            <button
              ref={microphone}
              type="button"
              className="btn-icon"
              onClick={() => {
                setError("");
                setSpeaking(true);
              }}
              aria-label="Record a voice message"
              title="Record a voice message"
            >
              <Mic className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              className={`btn-icon w-auto gap-2 px-3 font-semibold ${isCode ? "bg-raised text-text" : ""}`}
              aria-pressed={isCode}
              onMouseDown={keepKeyboard}
              onClick={() => {
                setIsCode(!isCode);
                input.current?.focus();
              }}
            >
              <Code className="size-5" aria-hidden />
              <span className="translate-y-px">Code</span>
            </button>
            {isCode && (
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                aria-label="Language"
                className="min-h-11 min-w-0 rounded-lg bg-transparent px-2 text-text hover:bg-raised [&>option]:bg-surface"
              >
                <option value="">Detect language</option>
                {LANGUAGES.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            )}
            <button type="button" className="btn-action ml-auto px-3 sm:px-4" onMouseDown={keepKeyboard} onClick={send} disabled={!text.trim() || sending}>
              <SendHorizontal className="size-5" aria-hidden />
              <span className="translate-y-px max-sm:sr-only">Send</span>
            </button>
          </div>
        </div>
        {isCode && !speaking && <p className="hidden px-1 pt-2 text-sm text-muted sm:block">Enter adds a line. Ctrl+Enter or ⌘+Enter sends.</p>}
      </div>
    </div>
  );
}
