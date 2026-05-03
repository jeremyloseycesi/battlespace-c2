"use client";

import { ChevronRight, Crosshair, Bot, Wifi } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Track, CrewMember } from "@/lib/types";

const ORDER = { HOSTILE: 0, UNKNOWN: 1, FRIENDLY: 2, NEUTRAL: 3 } as const;

export function LeftRail() {
  const snap = useStore((s) => s.snapshot);
  const selected = useStore((s) => s.selectedTrackId);
  const select = useStore((s) => s.selectTrack);

  const tracks = (snap?.tracks ?? []).slice().sort(
    (a, b) => (ORDER[a.affiliation] - ORDER[b.affiliation]) || (b.confidence - a.confidence)
  );
  const crew = snap?.crew ?? [];

  return (
    <aside className="h-full w-[280px] panel rounded-none border-y-0 border-l-0 flex flex-col">
      <Section title="TRACKS" count={tracks.length} icon={<Crosshair size={11} />}>
        <ul className="flex-1 overflow-y-auto">
          {tracks.map((t) => (
            <TrackRow key={t.id} t={t} active={t.id === selected} onClick={() => select(t.id)} />
          ))}
          {tracks.length === 0 && (
            <li className="px-3 py-6 mono text-[11px] text-[var(--fg-faint)]">No tracks observed.</li>
          )}
        </ul>
      </Section>
      <Section title="CREW" count={crew.length} icon={<Bot size={11} />}>
        <ul>
          {crew.map((c) => <CrewRow key={c.id} c={c} />)}
        </ul>
      </Section>
      <Section title="LINKS" count={snap?.edge_link.online ? 1 : 0} icon={<Wifi size={11} />}>
        <div className="px-3 py-2 mono text-[11px] flex items-center gap-2">
          <span className={`dot ${snap?.edge_link.online ? "online" : "offline"}`} />
          <span className="text-[var(--fg-dim)]">WASTELAND · gt-edge</span>
          <span className="ml-auto text-[var(--fg-faint)]">{snap?.edge_link.latency_ms ?? "--"}ms</span>
        </div>
      </Section>
    </aside>
  );
}

function Section({
  title, count, icon, children,
}: Readonly<{ title: string; count?: number; icon?: React.ReactNode; children: React.ReactNode }>) {
  return (
    <section className="flex flex-col flex-1 min-h-0 border-b border-[var(--line)]">
      <header className="h-7 px-3 flex items-center gap-2 text-[10px] tracking-[0.18em] text-[var(--fg-faint)] uppercase">
        {icon}
        <span>{title}</span>
        {typeof count === "number" && <span className="mono">· {count}</span>}
      </header>
      <div className="flex flex-col flex-1 min-h-0 overflow-hidden">{children}</div>
    </section>
  );
}

function TrackRow({ t, active, onClick }: Readonly<{ t: Track; active: boolean; onClick: () => void }>) {
  let accent: string;
  if (t.affiliation === "HOSTILE") {
    accent = "var(--hostile)";
  } else if (t.affiliation === "FRIENDLY") {
    accent = "var(--friendly)";
  } else if (t.affiliation === "UNKNOWN") {
    accent = "var(--unknown)";
  } else {
    accent = "var(--neutral)";
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <li
      onClick={onClick}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
      className={`relative cursor-pointer px-3 py-2 group hover:bg-[var(--bg-elev-2)] ${active ? "bg-[var(--bg-elev-2)]" : ""}`}
    >
      <span style={{ background: accent }} className="absolute left-0 top-0 bottom-0 w-[2px] opacity-90" />
      <div className="flex items-center gap-2">
        <span className="dot" style={{ background: accent, boxShadow: `0 0 8px ${accent}` }} />
        <span className="mono text-[11px] text-[var(--fg)] truncate">{t.label ?? t.id}</span>
        <span className="ml-auto mono text-[10px] text-[var(--fg-faint)]">{(t.confidence * 100).toFixed(0)}%</span>
        <ChevronRight size={12} className={`text-[var(--fg-faint)] ${active ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`} />
      </div>
      <div className="mt-0.5 mono text-[10px] text-[var(--fg-dim)] flex gap-2">
        <span>{t.lat.toFixed(2)},{t.lon.toFixed(2)}</span>
        <span>{t.speed_kn.toFixed(1)}kn</span>
        <span>{Math.round(t.course_deg).toString().padStart(3, "0")}°</span>
        <span className="ml-auto text-[var(--fg-faint)]">{t.contributing_sensors.join("/")}</span>
      </div>
    </li>
  );
}

function CrewRow({ c }: Readonly<{ c: CrewMember }>) {
  const displayTask = c.current_task ?? "idle";
  
  return (
    <li className="px-3 py-1.5 flex items-center gap-2 hover:bg-[var(--bg-elev-2)]">
      <span className={`dot ${c.status}`} />
      <span className="mono text-[11px] text-[var(--fg)]">{c.role}</span>
      <span className="mono text-[10px] text-[var(--fg-faint)] ml-auto truncate max-w-[110px]">{displayTask}</span>
    </li>
  );
}