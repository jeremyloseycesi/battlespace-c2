"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { TopBar } from "./TopBar";
import { LeftRail } from "./LeftRail";
import { RightRail } from "./RightRail";
import { BottomDock } from "./BottomDock";
import { TacticalMap } from "./Map";
import { ApprovalModal } from "./ApprovalModal";
import type { WorldSnapshot } from "@/lib/types";

export function Shell() {
  const setSnapshot = useStore((s) => s.setSnapshot);
  const snap = useStore((s) => s.snapshot);

  useEffect(() => {
    const es = new EventSource("/api/stream");
    es.onmessage = (e) => {
      try {
        const obj = JSON.parse(e.data);
        if (obj.kind === "snapshot") setSnapshot(obj.payload as WorldSnapshot);
      } catch {/* */}
    };
    es.onerror = () => { /* let browser auto-reconnect */ };
    return () => es.close();
  }, [setSnapshot]);

  return (
    <div className="h-full w-full flex flex-col bg-[var(--bg)] text-[var(--fg)]">
      <TopBar />
      <div className="flex-1 flex min-h-0">
        <LeftRail />
        <main className="flex-1 relative min-w-0">
          {snap ? (
            <TacticalMap tracks={snap.tracks} drones={snap.drones} sensors={snap.sensors} />
          ) : (
            <div className="absolute inset-0 grid-bg flex items-center justify-center mono text-[11px] text-[var(--fg-faint)]">
              CONNECTING TO WATCH ROOM...
            </div>
          )}
        </main>
        <RightRail />
      </div>
      <BottomDock />
      <ApprovalModal />
    </div>
  );
}
