"use client";

import { useEffect, useRef, useState } from "react";
import { Send, ShieldCheck, Sparkles } from "lucide-react";
import { useStore, postCommand } from "@/lib/store";
import type { Convoy, KillChainStep, ActionStreamCard } from "@/lib/types";
import { toast } from "sonner";

export function BottomDock() {
  const snap = useStore((s) => s.snapshot);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const convoy = snap?.convoys.at(-1);
  const actions = snap?.actions ?? [];

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault(); inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  async function submit() {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const r: { reply?: string } = await postCommand("nl", { text });
      if (r?.reply) toast.message("Mayor", { description: r.reply });
    } finally { setBusy(false); setText(""); }
  }

  async function quickInvestigate() {
    setBusy(true);
    try {
      await postCommand("investigate", {});
      toast.success("Convoy opened — Mayor is tasking the crew.");
    } finally { setBusy(false); }
  }

  return (
    <footer className="h-[200px] panel rounded-none border-x-0 border-b-0 flex flex-col">
      <KillChain convoy={convoy} />
      <div className="flex-1 flex">
        <ActionStream actions={actions} />
        <CommandBar
          text={text} setText={setText} submit={submit}
          quickInvestigate={quickInvestigate} busy={busy} inputRef={inputRef}
        />
      </div>
    </footer>
  );
}

function getStepClassName(state: string): string {
  if (state === "done") {
    return "text-[var(--green)] border border-[var(--green)]/30";
  }
  if (state === "active") {
    return "text-[var(--amber)] border border-[var(--amber)]/40 pulse-amber";
  }
  if (state === "blocked") {
    return "text-[var(--red)] border border-[var(--red)]/40";
  }
  return "text-[var(--fg-faint)] border border-[var(--line)]";
}

function KillChain({ convoy }: Readonly<{ convoy?: Convoy }>) {
  const steps = convoy?.steps ?? [
    { id: "find", title: "Find", state: "pending" },
    { id: "fix", title: "Fix", state: "pending" },
    { id: "track", title: "Track", state: "pending" },
    { id: "target", title: "Target", state: "pending" },
    { id: "engage", title: "Engage", state: "pending" },
    { id: "assess", title: "Assess", state: "pending" },
  ] as KillChainStep[];

  return (
    <div className="h-9 px-3 flex items-center gap-1 border-b border-[var(--line)] panel-elev">
      <span className="mono text-[10px] uppercase tracking-[0.18em] text-[var(--fg-faint)] mr-2">
        F2T2EA · {convoy?.id ?? "—"}
      </span>
      {steps.map((s, i) => (
        <span key={s.id} className="flex items-center gap-1">
          <span
            className={`mono text-[11px] px-2 py-0.5 ${getStepClassName(s.state)}`}
            title={s.evidence ?? s.title}
          >
            {s.title.toUpperCase()}
          </span>
          {i < steps.length - 1 && <span className="text-[var(--fg-faint)] mono">━</span>}
        </span>
      ))}
    </div>
  );
}

function ActionStream({ actions }: Readonly<{ actions: ActionStreamCard[] }>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [actions]);
  return (
    <div ref={ref} className="flex-1 overflow-y-auto px-2 py-1 flex flex-col gap-1">
      {actions.slice(-15).map((a) => <ActionCard key={a.id} a={a} />)}
      {actions.length === 0 && (
        <div className="px-2 py-3 mono text-[11px] text-[var(--fg-faint)]">No agent activity.</div>
      )}
    </div>
  );
}

function getActionTint(type: string): string {
  if (type === "RECOMMENDED") return "text-[var(--unknown)]";
  if (type === "APPROVED") return "text-[var(--green)]";
  if (type === "ESCALATED") return "text-[var(--red)]";
  if (type === "CORRELATED") return "text-[var(--cyan)]";
  if (type === "TASKED") return "text-[var(--magenta)]";
  if (type === "MAYOR") return "text-[var(--fg)]";
  return "text-[var(--fg-dim)]";
}

function ActionCard({ a }: Readonly<{ a: ActionStreamCard }>) {
  const tint = getActionTint(a.type);
  return (
    <div className="grid grid-cols-[64px_120px_1fr] gap-2 mono text-[11px] leading-relaxed py-0.5">
      <span className="text-[var(--fg-faint)]">{new Date(a.ts).toLocaleTimeString(undefined, { hour12: false })}</span>
      <span className={`${tint} uppercase tracking-[0.14em]`}>{a.type}</span>
      <span className="text-[var(--fg)] truncate">
        <span className="text-[var(--fg-dim)]">{a.actor}</span> · {a.title}
        {a.body && <span className="text-[var(--fg-dim)]"> — {a.body}</span>}
      </span>
    </div>
  );
}

function CommandBar({
  text, setText, submit, quickInvestigate, busy, inputRef,
}: Readonly<{
  text: string;
  setText: (s: string) => void;
  submit: () => void;
  quickInvestigate: () => void;
  busy: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
}>) {
  const setApprovalOpen = useStore((s) => s.setApprovalOpen);
  const snap = useStore((s) => s.snapshot);
  const pending = snap?.convoys.find((c) => c.recommendation?.approval_required && !c.recommendation.approved_ts);
  return (
    <div className="w-[420px] border-l border-[var(--line)] flex flex-col">
      <div className="px-3 py-2 flex items-center gap-2 border-b border-[var(--line)]">
        <Sparkles size={12} className="text-[var(--cyan)]" />
        <span className="mono text-[10px] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
          MAYOR · NATURAL-LANGUAGE TASK
        </span>
        <span className="kbd ml-auto">⌘K</span>
      </div>
      <div className="px-3 py-2 flex items-center gap-2">
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder='e.g. "Investigate the dark vessel near 37.8N 122.5W"'
          className="flex-1 mono text-[12px] bg-transparent outline-none placeholder:text-[var(--fg-faint)]"
          disabled={busy}
        />
        <button
          onClick={submit}
          disabled={busy || !text.trim()}
          className="mono text-[11px] text-[var(--cyan)] disabled:text-[var(--fg-faint)] hover:text-white px-2 py-1 panel-elev"
        >
          <Send size={12} />
        </button>
      </div>
      <div className="px-3 py-2 flex items-center gap-2 border-t border-[var(--line)]">
        <button
          onClick={quickInvestigate}
          disabled={busy}
          className="mono text-[11px] text-[var(--unknown)] hover:text-white px-2 py-1 panel-elev"
        >
          INVESTIGATE DARK VESSEL
        </button>
        {pending && (
          <button
            onClick={() => setApprovalOpen(true)}
            className="mono text-[11px] text-[var(--amber)] hover:text-white px-2 py-1 panel-elev pulse-amber inline-flex items-center gap-1"
          >
            <ShieldCheck size={12} /> APPROVAL PENDING
          </button>
        )}
      </div>
    </div>
  );
}