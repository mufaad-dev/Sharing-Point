"use client";

import { useState } from "react";
import type { Limits } from "@/lib/types";
import { Closed } from "./closed";
import { JoinRoom } from "./join-room";
import { Room } from "./room/room";
import type { Ending } from "./room/use-room";

export interface Me {
  id: string;
  name: string;
  isOwner: boolean;
}

export function SharingPoint({ code, limits, initialMe }: { code: string; limits: Limits; initialMe: Me | null }) {
  const [me, setMe] = useState(initialMe);
  const [ending, setEnding] = useState<Ending | null>(null);

  // Swapping the whole tree out drops every message from the page's memory.
  if (ending) return <Closed code={code} ending={ending} />;
  if (!me) return <JoinRoom code={code} onJoined={setMe} onClosed={() => setEnding("expired")} />;
  return <Room code={code} limits={limits} me={me} onEnd={setEnding} />;
}
