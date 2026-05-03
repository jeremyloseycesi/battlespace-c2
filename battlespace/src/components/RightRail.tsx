"use client";

import { useStore } from "@/lib/store";
import type { Track, Drone, Convoy } from "@/lib/types";
import { Camera, Compass, Gauge, Radar, Satellite } from "lucide-react";

export function RightRail() {
  const snap = useStore((s) => s.snapshot);
  const selectedId = useStore((s) => s.selectedTrackId);
  const setApprovalOpen = useStore((s) => s.setApprovalOpen);

  const track = snap?.tracks.find((t) => t.id === selectedId) ?? null;
  const drone = snap?.drones?.[0];
  const convoy = snap?.convoys.find((c) => c.track_id === track?.id);

  return (
    <aside className="h-full w-[340px] panel rounded-none border-y-0 border-r-0 flex flex-col">
      <header className="h-7 px-3 flex items-center text-[10px] tracking-[0.18em] uppercase text-[var(--fg-faint)] border-b border-[var(--line)]">
        TRACK INSPECTOR
      </header>

      {!track ? (
        <Empty />
      ) : (
        <div className="flex flex-col">
          <TrackHeader t={track} />
          <ConfidenceBar t={track} />
          <KeyValue pairs={[
            ["LAT/LON", `${track.lat.toFixed(4)}, ${track.lon.toFixed(4)}`],
            ["SOG/COG", `${track.speed_kn.toFixed(1)} kn / ${Math.round(track.course_deg).toString().padStart(3, "0")}°`],
            ["AFFIL", track.affiliation],
            ["SENSORS", track.contributing_sensors.map((s) => s.toUpperCase()).join(" + ")],
            ["ID", track.label ?? track.id],
            ["TS", new Date(track.ts).toLocaleTimeString(undefined, { hour12: false })],
          ]} />
          {track.rationale && (
            <div className="px-3 py-2 mono text-[11px] text-[var(--fg-dim)] border-t border-[var(--line)] leading-relaxed">
              <span className="text-[var(--fg-faint)] uppercase tracking-[0.18em] text-[10px]">rationale · </span>
              {track.rationale}
            </div>
          )}
        </div>
      )}

      <div className="border-t border-[var(--line)]">
        <header className="h-7 px-3 flex items-center text-[10px] tracking-[0.18em] uppercase text-[var(--fg-faint)] border-b border-[var(--line)]">
          UAS · TELEMETRY
        </header>
        {drone && <DronePanel d={drone} />}
      </div>

      <div className="border-t border-[var(--line)]">
        <header className="h-7 px-3 flex items-center justify-between text-[10px] tracking-[0.18em] uppercase text-[var(--fg-faint)] border-b border-[var(--line)]">
          <span>CONVOY · KILL-CHAIN</span>
          {convoy?.recommendation?.approval_required && !convoy.recommendation.approved_ts && (
            <button
              onClick={() => setApprovalOpen(true)}
              className="mono text-[11px] text-[var(--amber)] hover:text-white px-2 py-0.5 panel-elev pulse-amber"
            >
              REVIEW
            </button>
          )}
        </header>
        {convoy ? <ConvoyPanel c={convoy} /> : <div className="px-3 py-3 mono text-[11px] text-[var(--fg-faint)]">No active convoy on this track.</div>}
      </div>
    </aside>
  );
}

function Empty() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-2 text-[var(--fg-faint)] mono text-[11px]">
      <Radar size={20} />
      <span>Select a track to inspect.</span>
    </div>
  );
}

function TrackHeader({ t }: { readonly t: Track }) {
  const getAccentColor = (affiliation: string) => {
    if (affiliation === "HOSTILE") return "var(--hostile)";
    if (affiliation === "FRIENDLY") return "var(--friendly)";
    if (affiliation === "UNKNOWN") return "var(--unknown)";
    return "var(--neutral)";
  };
  
  const accent = getAccentColor(t.affiliation);
  
  return (
    <div className="px-3 py-3 flex items-center gap-3 border-b border-[var(--line)]">
      <span className="dot" style={{ background: accent, boxShadow: `0 0 12px ${accent}`, width: 12, height: 12 }} />
      <div className="min-w-0">
        <div className="text-[var(--fg)] text-sm font-semibold truncate">{t.label ?? t.id}</div>
        <div className="mono text-[10px] text-[var(--fg-faint)]">{t.id}</div>
      </div>
      <span
        className="ml-auto mono text-[10px] px-1.5 py-0.5 panel-elev"
        style={{ color: accent, borderColor: accent }}
      >
        {t.affiliation}
      </span>
    </div>
  );
}

function ConfidenceBar({ t }: { readonly t: Track }) {
  const pct = Math.max(0, Math.min(1, t.confidence));
  
  const getAccentColor = (affiliation: string) => {
    if (affiliation === "HOSTILE") return "var(--hostile)";
    if (affiliation === "UNKNOWN") return "var(--unknown)";
    return "var(--friendly)";
  };
  
  const accent = getAccentColor(t.affiliation);
  
  return (
    <div className="px-3 py-2 border-b border-[var(--line)]">
      <div className="flex items-center justify-between mono text-[10px] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
        <span>confidence</span>
        <span className="text-[var(--fg)] mono text-[12px]">{(pct * 100).toFixed(0)}%</span>
      </div>
      <div className="mt-1.5 h-1.5 bg-[var(--bg-elev-2)] overflow-hidden">
        <div className="h-full" style={{ width: `${pct * 100}%`, background: accent }} />
      </div>
    </div>
  );
}

function KeyValue({ pairs }: { readonly pairs: ReadonlyArray<readonly [string, string]> }) {
  return (
    <dl className="grid grid-cols-[90px_1fr] gap-x-2 gap-y-1 px-3 py-2 mono text-[11px] border-b border-[var(--line)]">
      {pairs.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-[var(--fg-faint)] uppercase tracking-[0.14em] text-[10px]">{k}</dt>
          <dd className="text-[var(--fg)] truncate">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function DronePanel({ d }: { readonly d: Drone }) {
  const getStateColor = (state: string) => {
    if (state === "PATTERN" || state === "EN_ROUTE") return "text-[var(--magenta)]";
    if (state === "RTB" || state === "LOITER") return "text-[var(--amber)]";
    return "text-[var(--fg-dim)]";
  };
  
  const stateColor = getStateColor(d.state);
  
  return (
    <div className="grid grid-cols-2">
      <div className="col-span-2 p-3 border-b border-[var(--line)] grid grid-cols-2 gap-2">
        {/* EO frame placeholder */}
        <div className="col-span-2 aspect-[16/9] panel-elev flex items-center justify-center relative overflow-hidden grid-bg">
          <div className="mono text-[10px] text-[var(--fg-faint)] uppercase tracking-[0.18em]">EO · {d.id}</div>
          <div className="absolute left-2 top-2 mono text-[9px] text-[var(--fg-faint)]">REC ●</div>
          <div className="absolute right-2 bottom-2 mono text-[9px] text-[var(--fg-faint)]">{d.alt_m}m AGL</div>
          {(d.state === "PATTERN" || d.state === "EN_ROUTE") && (
            <span className="absolute inset-0 border-2 border-[var(--magenta)]/30 m-3 pointer-events-none" />
          )}
        </div>
      </div>
      <DroneStat icon={<Compass size={11} />} label="HDG"     value={`${Math.round(d.heading_deg).toString().padStart(3, "0")}°`} />
      <DroneStat icon={<Gauge size={11} />}   label="ALT"     value={`${d.alt_m} m`} />
      <DroneStat icon={<Camera size={11} />}  label="STATE" value={d.state} valueClass={stateColor} />
      <DroneStat icon={<Satellite size={11} />} label="BATT" value={`${d.battery_pct.toFixed(0)} %`} />
    </div>
  );
}

function DroneStat({ icon, label, value, valueClass = "text-[var(--fg)]" }: { readonly icon: React.ReactNode; readonly label: string; readonly value: string; readonly valueClass?: string }) {
  return (
    <div className="px-3 py-2 border-r border-b border-[var(--line)] last:border-r-0 flex items-center gap-2">
      <span className="text-[var(--fg-faint)]">{icon}</span>
      <div className="flex flex-col leading-tight">
        <span className="mono text-[9px] uppercase tracking-[0.18em] text-[var(--fg-faint)]">{label}</span>
        <span className={`mono text-[12px] ${valueClass}`}>{value}</span>
      </div>
    </div>
  );
}

function ConvoyPanel({ c }: { readonly c: Convoy }) {
  return (
    <div className="px-3 py-2">
      <div className="mono text-[10px] uppercase tracking-[0.18em] text-[var(--fg-faint)] flex items-center gap-2">
        <span>{c.id}</span>
        {c.edge_mirrored && <span className="text-[var(--cyan)]">⟪ EDGE-MIRRORED ⟫</span>}
      </div>
      {c.recommendation && (
        <div className="mt-2 panel-elev p-2 mono text-[11px] leading-relaxed">
          <div className="text-[var(--unknown)] uppercase tracking-[0.18em] text-[10px]">recommendation</div>
          <div className="text-[var(--fg)] mt-1">{c.recommendation.summary}</div>
          <div className="mt-1 text-[var(--fg-dim)]">posture · <span className="text-[var(--fg)]">{c.recommendation.posture}</span></div>
          <div className="mt-1 text-[var(--fg-faint)] italic">{c.recommendation.rationale}</div>
          {c.recommendation.approved_by && (
            <div className="mt-2 text-[var(--green)]">✓ approved by {c.recommendation.approved_by} at {new Date(c.recommendation.approved_ts!).toLocaleTimeString(undefined, { hour12: false })}Z</div>
          )}
        </div>
      )}
    </div>
  );
}