"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState } from "react";
import { useStore, postCommand } from "@/lib/store";
import { ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";

const HOLD_MS = 1500;

export function ApprovalModal() {
  const open = useStore((s) => s.approvalOpen);
  const setOpen = useStore((s) => s.setApprovalOpen);
  const snap = useStore((s) => s.snapshot);
  const pending = snap?.convoys.find((c) => c.recommendation?.approval_required && !c.recommendation.approved_ts);

  const [holding, setHolding] = useState(0);
  const intRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!open) setHolding(0);
  }, [open]);

  function startHold() {
    const start = Date.now();
    intRef.current && clearInterval(intRef.current);
    intRef.current = setInterval(async () => {
      const t = Date.now() - start;
      const pct = Math.min(1, t / HOLD_MS);
      setHolding(pct);
      if (pct >= 1) {
        clearInterval(intRef.current!);
        intRef.current = null;
        if (pending) {
          await postCommand("approve", { convoy: pending.id, operator: "tloehr" });
          toast.success("Refinery gate cleared — engagement authorized.");
        }
        setOpen(false);
      }
    }, 30);
  }

  function endHold() {
    if (intRef.current) { clearInterval(intRef.current); intRef.current = null; }
    setHolding(0);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] panel p-0 outline-none">
          <div className="px-4 h-10 flex items-center gap-2 border-b border-[var(--line)]">
            <ShieldCheck size={14} className="text-[var(--amber)]" />
            <Dialog.Title className="mono text-[12px] uppercase tracking-[0.18em] text-[var(--fg)]">
              Refinery · Engagement Approval
            </Dialog.Title>
            <Dialog.Close className="ml-auto text-[var(--fg-faint)] hover:text-[var(--fg)]">
              <X size={14} />
            </Dialog.Close>
          </div>

          {!pending ? (
            <div className="p-6 mono text-[12px] text-[var(--fg-dim)]">No convoy is awaiting authorization.</div>
          ) : (
            <div className="p-4 space-y-3 mono text-[12px] leading-relaxed">
              <Section label="convoy">{pending.id}</Section>
              <Section label="recommendation">
                <span className="text-[var(--fg)]">{pending.recommendation!.summary}</span>
              </Section>
              <Section label="posture" tint="text-[var(--unknown)]">
                {pending.recommendation!.posture}
              </Section>
              <Section label="rationale">
                <span className="italic text-[var(--fg-dim)]">{pending.recommendation!.rationale}</span>
              </Section>

              <div className="border-t border-[var(--line)] pt-4">
                <button
                  onMouseDown={startHold}
                  onMouseUp={endHold}
                  onMouseLeave={endHold}
                  onTouchStart={startHold}
                  onTouchEnd={endHold}
                  className="relative w-full h-11 panel-elev mono text-[12px] uppercase tracking-[0.18em] text-[var(--amber)] hover:text-white overflow-hidden"
                >
                  <span
                    className="absolute inset-y-0 left-0 bg-[var(--amber)]/20"
                    style={{ width: `${holding * 100}%` }}
                  />
                  <span className="relative">
                    HOLD TO AUTHORIZE · {(HOLD_MS / 1000).toFixed(1)}s
                  </span>
                </button>
                <div className="mt-2 text-[10px] text-[var(--fg-faint)] uppercase tracking-[0.14em]">
                  Two-key analog · operator decision is logged to the convoy + mirrored to the Wasteland edge cell.
                </div>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Section({ label, children, tint = "text-[var(--fg)]" }: Readonly<{ label: string; children: React.ReactNode; tint?: string }>) {
  return (
    <div>
      <div className="text-[10px] tracking-[0.18em] uppercase text-[var(--fg-faint)]">{label}</div>
      <div className={`mt-0.5 ${tint}`}>{children}</div>
    </div>
  );
}