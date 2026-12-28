"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, OFFLINE } from "@/lib/api";
import { syncClock } from "@/lib/server-clock";
import { asker, openChannel, type Ask } from "@/lib/socket";
import type { AdminAction, AdminOverview, AdminRoom, AdminToClient, AdminToServer } from "@/lib/types";

interface Live {
  online: boolean;
  overview: AdminOverview | null;
  /** The room being watched. Undefined while it loads, null once it's gone. */
  room: AdminRoom | null | undefined;
  watch: (roomId: string | null) => void;
  act: (action: AdminAction) => Promise<null>;
}

const Context = createContext<Live | null>(null);
export const useLive = () => useContext(Context)!;

/** One Socket.IO connection for the whole panel. */
export function LiveProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState(true);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [room, setRoom] = useState<AdminRoom | null | undefined>();
  const channel = useRef<ReturnType<typeof openChannel<AdminToClient, AdminToServer>>>(null);
  const asking = useRef<Ask<AdminToServer>>(null);
  const watching = useRef<string | null>(null);

  useEffect(() => {
    const socket = openChannel<AdminToClient, AdminToServer>("/panel");
    let retry: ReturnType<typeof setTimeout>;
    channel.current = socket;
    asking.current = asker(socket);
    socket.on("connect", () => {
      setOnline(true);
      if (watching.current) socket.emit("watch", watching.current);
    });
    socket.on("overview", (next) => {
      syncClock(next.now);
      setOverview(next);
    });
    socket.on("room", (next) => {
      if (!next || next.id === watching.current) setRoom(next);
    });
    socket.on("disconnect", (reason) => {
      setOnline(false);
      if (reason === "io server disconnect") retry = setTimeout(() => socket.connect(), 1_000);
    });
    socket.on("connect_error", (error) => {
      setOnline(false);
      if (socket.active) return;
      // The server said no: this session is over.
      if ((error as Error & { data?: { status?: number } }).data?.status === 401) location.reload();
      else retry = setTimeout(() => socket.connect(), 3_000);
    });
    return () => {
      clearTimeout(retry);
      socket.disconnect();
    };
  }, []);

  const actions = useMemo(
    () => ({
      watch(roomId: string | null) {
        watching.current = roomId;
        setRoom(undefined);
        if (channel.current?.connected) channel.current.emit("watch", roomId);
      },
      async act(action: AdminAction) {
        if (!asking.current) throw new ApiError(0, OFFLINE);
        return asking.current("act", action);
      },
    }),
    [],
  );

  return <Context value={{ online, overview, room, ...actions }}>{children}</Context>;
}
