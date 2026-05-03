"use client";

import { useEffect, useState } from "react";
import { Activity, Radio, Shield, Zap } from "lucide-react";
import { useStore } from "@/lib/store";

function fmtZ(d: Date) {
  // DDHHMMZ MMM YY  (e.g. 021423Z MAY 26)
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  const dd = pad(d.getUTCDate());
  const hh = pad(d.getUTCHours());
  const mm = pad(d.getUTCMinutes());
  const months = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
  const month = months[d.getUTCMonth()];
  const yy = pad(d.getUTCFullYear() % 100);
  return `${dd}${hh}${mm}Z ${month} ${yy}`;
}

export function TopBar() {
  const snap = useStore((s) => s.snapshot);
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const i = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(i);
  }, []);

  const mayorOnline = snap?.crew.find((c) => c.role === "mayor")?.status === "online";
  const edge = snap?.edge_link;

  return (
    <header className="h-11 panel rounded-none border-x-0 border-t-0 flex items-stretch px-3 select-none">
      <div className="flex items-center gap-2 pr-4 border-r border-[var(--line)]">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-sm bg-[var(--cyan)]/15">
          <Shield size={12} className="text-[var(--cyan)]" />
        </span>
        <span className="font-semibold tracking-[0.18em] text-[12px] text-[var(--fg)]">BATTLESPACE</span>
        <span className="mono text-[10px] text-[var(--fg-faint)] uppercase">v0.1 · alpha</span>
      </div>

      <div className="flex items-center gap-6 px-4 mono text-[11px] text-[var(--fg-dim)]">
        <Stat label="DTG"  value={fmtZ(now)} />
        <Stat label="AOR"  value={snap?.aor ?? "—"} />
        <Stat label="TRK"  value={String(snap?.tracks.length ?? 0)} />
        <Stat label="UAS"  value={String(snap?.drones.length ?? 0)} />
        <Stat label="CONVOYS" value={String(snap?.convoys.length ?? 0)} />
      </div>

      <div className="ml-auto flex items-center gap-3">
        <Pill icon={<Radio size={12} />} on={!!edge?.online} label={edge?.online ? `EDGE-LINK · ${edge?.latency_ms ?? 0}ms` : "EDGE-LINK · DOWN"} />
        <Pill icon={<Zap size={12} />} on={mayorOnline} label={mayorOnline ? "MAYOR ONLINE" : "MAYOR OFFLINE"} />
        <Pill icon={<Activity size={12} />} on label="WATCH ACTIVE" />
        <div className="pl-3 border-l border-[var(--line)] mono text-[11px] text-[var(--fg-dim)]">
          OPR <span className="text-[var(--fg)]">tloehr</span>
        </div>
      </div>
    </header>
  );
}

function Stat({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="text-[var(--fg-faint)] text-[10px] uppercase tracking-wider">{label}</span>
      <span className="text-[var(--fg)]">{value}</span>
    </div>
  );
}

function Pill({ icon, on, label }: Readonly<{ icon: React.ReactNode; on: boolean; label: string }>) {
  return (
    <span className={`mono text-[11px] inline-flex items-center gap-1.5 px-2 py-1 panel ${on ? "text-[var(--fg)]" : "text-[var(--fg-faint)]"}`}>
      <span className={`dot ${on ? "online" : "offline"}`} />
      <span className="opacity-80">{icon}</span>
      <span>{label}</span>
    </span>
  );
}