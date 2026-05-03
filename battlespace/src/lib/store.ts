"use client";

import { create } from "zustand";
import type { WorldSnapshot } from "./types";

type UI = {
  selectedTrackId: string | null;
  approvalOpen: boolean;
  paletteOpen: boolean;
  density: "tactical" | "briefing";
  snapshot: WorldSnapshot | null;
  setSnapshot: (s: WorldSnapshot) => void;
  selectTrack: (id: string | null) => void;
  setApprovalOpen: (b: boolean) => void;
  setPaletteOpen: (b: boolean) => void;
  setDensity: (d: "tactical" | "briefing") => void;
};

export const useStore = create<UI>((set) => ({
  selectedTrackId: "trk-DARK01",
  approvalOpen: false,
  paletteOpen: false,
  density: "tactical",
  snapshot: null,
  setSnapshot: (s) => set({ snapshot: s }),
  selectTrack: (id) => set({ selectedTrackId: id }),
  setApprovalOpen: (b) => set({ approvalOpen: b }),
  setPaletteOpen: (b) => set({ paletteOpen: b }),
  setDensity: (d) => set({ density: d }),
}));

export async function postCommand<T = unknown>(cmd: string, payload: Record<string, unknown> = {}): Promise<T> {
  const r = await fetch("/api/command", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ cmd, ...payload }),
  });
  return r.json();
}
