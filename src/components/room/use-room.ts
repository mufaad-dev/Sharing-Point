"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { api, ApiError, OFFLINE } from "@/lib/api";
import { syncClock } from "@/lib/server-clock";
import { asker, openChannel, type Ask } from "@/lib/socket";
import type { MessageView, PersonView, RoomEvent, RoomToClient, RoomToServer } from "@/lib/types";

/** Why a room ended for this person. */
export type Ending = "expired" | "admin" | "removed";

interface State {
  ready: boolean;
  online: boolean;
  expiresAt: number;
  people: PersonView[];
  messages: MessageView[];
}

type Action = Exclude<RoomEvent, { type: "closed" } | { type: "removed" } | { type: "locked" }> | { type: "offline" };

const withMessage = (messages: MessageView[], message: MessageView) =>
  messages.some((m) => m.id === message.id) ? messages : [...messages, message];

function reduce(state: State, action: Action): State {
  switch (action.type) {
    case "snapshot": {
      const { expiresAt, people, messages } = action.snapshot;
      return { ready: true, online: true, expiresAt, people, messages };
    }
    case "message":
      return { ...state, messages: withMessage(state.messages, action.message) };
    case "file":
      return { ...state, messages: state.messages.map((m) => (m.file?.id === action.file.id ? { ...m, file: action.file } : m)) };
    case "voice":
      return { ...state, messages: state.messages.map((m) => (m.voice?.id === action.voice.id ? { ...m, voice: action.voice } : m)) };
    case "people":
      return { ...state, people: action.people };
    case "renewed":
      return { ...state, expiresAt: action.expiresAt };
    case "offline":
      return { ...state, online: false };
  }
}

const EMPTY: State = { ready: false, online: true, expiresAt: 0, people: [], messages: [] };

export function useRoom(code: string, onEnd: (ending: Ending) => void) {
  const [state, dispatch] = useReducer(reduce, EMPTY);
  const end = useRef(onEnd);
  const asking = useRef<Ask<RoomToServer>>(null);
  useEffect(() => {
    end.current = onEnd;
  });

  useEffect(() => {
    const socket = openChannel<RoomToClient, RoomToServer>("/room", { code });
    asking.current = asker(socket);
    let ended = false;
    let retry: ReturnType<typeof setTimeout>;
    // Events that overtake the snapshot wait here, then go on top of it.
    let early: Action[] | null = [];

    const finish = (ending: Ending) => {
      if (ended) return;
      ended = true;
      socket.disconnect();
      end.current(ending);
    };

    // Loading the page again leads to the password page, and from there back into this room.
    const askPassword = () => {
      ended = true;
      socket.disconnect();
      location.reload();
    };

    socket.on("event", (event) => {
      if (event.type === "closed") return finish(event.reason);
      if (event.type === "removed") return finish("removed");
      if (event.type === "locked") return askPassword();
      if (event.type === "snapshot") {
        syncClock(event.snapshot.now);
        dispatch(event);
        early?.forEach(dispatch);
        early = null;
        return;
      }
      if (event.type === "renewed") syncClock(event.now);
      if (early) early.push(event);
      else dispatch(event);
    });
    socket.on("disconnect", (reason) => {
      if (ended) return;
      early = [];
      dispatch({ type: "offline" });
      // The library reconnects by itself, except when the server hung up on purpose.
      if (reason === "io server disconnect") retry = setTimeout(() => socket.connect(), 1_000);
    });
    socket.on("connect_error", (error) => {
      if (ended) return;
      dispatch({ type: "offline" });
      if (socket.active) return; // Couldn't get through. The library keeps trying.
      // The server answered and said no.
      const { status } = (error as Error & { data?: { status?: number } }).data ?? {};
      if (status === 410) return finish("expired");
      if (status === 403) return finish("removed");
      if (status === 423) return askPassword();
      retry = setTimeout(() => socket.connect(), 3_000);
    });

    return () => {
      ended = true;
      clearTimeout(retry);
      socket.disconnect();
      asking.current = null;
    };
  }, [code]);

  // The server announces the end. This covers a tab that slept through it.
  useEffect(() => {
    if (!state.expiresAt) return;
    const check = () => {
      if (Date.now() < state.expiresAt + 3_000) return;
      api(`/api/rooms/${code}`).catch((error) => error instanceof ApiError && error.status === 410 && end.current("expired"));
    };
    const timer = setInterval(check, 5_000);
    return () => clearInterval(timer);
  }, [code, state.expiresAt]);

  const addMessage = useCallback((message: MessageView) => dispatch({ type: "message", message }), []);
  const ask: Ask<RoomToServer> = useCallback((event, data) => {
    if (!asking.current) throw new ApiError(0, OFFLINE);
    return asking.current(event, data);
  }, []);
  return { ...state, addMessage, ask };
}
