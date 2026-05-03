// gastown bridge — wraps the real `gt` CLI. The bridge is a *thin* layer:
// every operator action in BattleSpace becomes a real Gas Town invocation
// (broadcast, nudge, remember, sling, convoy create, mq, wl post). When `gt`
// or its HQ aren't available we degrade silently so the demo still flows.

import { spawnSync, type ChildProcess } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { EventEmitter } from "node:events";

export type GtBridgeOptions = {
  hq: string;          // path to gastown HQ (e.g. ./gt-hq)
  bin?: string;        // path to gt binary (defaults to "gt" in PATH)
  edgeHq?: string;     // optional path to a Wasteland-paired forward HQ
};

export type GtTrailEvent = {
  ts: string;
  actor: string;
  kind: string;
  message?: string;
  raw?: string;
};

export class GastownBridge extends EventEmitter {
  readonly hq: string;
  readonly bin: string;
  readonly edgeHq?: string;
  private feedProc?: ChildProcess;

  constructor(opts: GtBridgeOptions) {
    super();
    this.hq = path.resolve(opts.hq);
    this.bin = opts.bin ?? "gt";
    this.edgeHq = opts.edgeHq ? path.resolve(opts.edgeHq) : undefined;
  }

  /** Returns true if gastown is installed and the HQ exists on disk. */
  available(): boolean {
    try {
      const v = spawnSync(this.bin, ["--version"], { encoding: "utf8" });
      if (v.status !== 0) return false;
      return fs.existsSync(path.join(this.hq, ".beads")) ||
             fs.existsSync(path.join(this.hq, "rigs.json"));
    } catch {
      return false;
    }
  }

  /** Run a `gt <cmd>` synchronously inside the HQ, return stdout. */
  run(args: string[], { quiet = true, timeoutMs = 4000 }: { quiet?: boolean; timeoutMs?: number } = {}): { ok: boolean; stdout: string; stderr: string } {
    const r = spawnSync(this.bin, args, {
      cwd: this.hq,
      encoding: "utf8",
      timeout: timeoutMs,
    });
    if (!quiet && r.stderr) console.error(`[gt ${args.join(" ")}] ${r.stderr.slice(0, 400)}`);
    return { ok: r.status === 0, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
  }

  /** Tail `gt trail --json` periodically to feed activity into the UI. */
  startFeed(onEvent: (ev: GtTrailEvent) => void) {
    if (this.feedProc) return;
    let last = "";
    const poll = () => {
      const r = this.run(["trail", "--json", "--limit", "10"]);
      if (!r.ok) return;
      this.processTrailItems(r.stdout, last, onEvent, (newLast) => { last = newLast; });
    };
    const i = setInterval(poll, 5000);
    // store a fake ChildProcess-like object so stop works
    this.feedProc = { kill: () => clearInterval(i) } as unknown as ChildProcess;
  }

  /** Process trail items from JSON output. */
  private processTrailItems(
    stdout: string,
    last: string,
    onEvent: (ev: GtTrailEvent) => void,
    updateLast: (newLast: string) => void
  ) {
    try {
      const items = JSON.parse(stdout || "null");
      if (!Array.isArray(items)) return;
      
      for (const obj of items) {
        const event = this.createTrailEvent(obj, last);
        if (event) {
          updateLast(event.signature);
          onEvent(event.data);
        }
      }
    } catch {/* noop */}
  }

  /** Create a trail event from a raw object. */
  private createTrailEvent(obj: any, last: string): { signature: string; data: GtTrailEvent } | null {
    const sig = `${obj.ts ?? ""}|${obj.subject ?? obj.message ?? ""}`;
    if (sig === last) return null;
    
    return {
      signature: sig,
      data: {
        ts: obj.ts ?? new Date().toISOString(),
        actor: obj.author ?? obj.actor ?? "gastown",
        kind: obj.kind ?? obj.type ?? "trail",
        message: obj.subject ?? obj.message,
        raw: JSON.stringify(obj).slice(0, 400),
      }
    };
  }

  stopFeed() {
    this.feedProc?.kill?.();
    this.feedProc = undefined;
  }

  // ---------------------------------------------------------------------
  // High-level operations mapped onto BattleSpace concepts
  // ---------------------------------------------------------------------

  /** Send a one-line mailbox message to a crew member (gastown nudge, queue mode). */
  nudge(target: string, message: string) {
    return this.run(["nudge", target, message, "--mode", "queue"]);
  }

  /** Broadcast to all crew (used for AOR-wide alerts). */
  broadcast(message: string) {
    return this.run(["broadcast", message]);
  }

  /** Persist a project memory (visible to every agent at session start). */
  remember(key: string, body: string, type: "project" | "feedback" | "user" | "reference" = "project") {
    return this.run(["remember", "--type", type, "--key", key, body]);
  }

  /** Open a convoy. We tag with the BattleSpace convoy ID inside the name. */
  openConvoy(name: string, description?: string) {
    const args = ["convoy", "create", name];
    if (description) args.push("--notify", "mayor/");
    return this.run(args);
  }

  /** Sling a payload onto an agent's hook (real work dispatch). */
  sling(target: string, payload: string) {
    return this.run(["sling", target, payload, "--no-convoy"]);
  }

  /** Post a synthesis step on a convoy (kill-chain advancement evidence). */
  synthesisAdd(convoy: string, step: string, body: string) {
    return this.run(["synthesis", "add", convoy, step, "--body", body]);
  }

  /** Mark merge-queue gate as approved (Refinery analog). */
  refineryApprove(convoy: string, note: string) {
    return this.run(["mq", "approve", convoy, "--note", note]);
  }

  /** Wasteland federation: forward a record to the edge HQ. */
  wastelandPost(convoyId: string, body: string) {
    if (!this.edgeHq) return { ok: false, stdout: "", stderr: "no edge hq configured" };
    return this.run(["wl", "post", "--remote", this.edgeHq, "--ref", convoyId, "--body", body]);
  }

  /** Light-weight liveness check. */
  status() {
    return this.run(["mayor", "status"]);
  }
}

/** Singleton for the request-scoped Next.js runtime. */
let _bridge: GastownBridge | null = null;
export function getBridge(): GastownBridge {
  if (_bridge) return _bridge;
  const hq = process.env.GT_HQ ?? path.resolve(process.cwd(), "..", "gt-hq");
  const edge = process.env.GT_EDGE ?? path.resolve(process.cwd(), "..", "gt-edge");
  _bridge = new GastownBridge({ hq, edgeHq: fs.existsSync(edge) ? edge : undefined });
  return _bridge;
}