// In-process singleton "world" that the API routes share.
// On first import we kick off the simulator tick and (optionally) the AIS
// WebSocket. The Next.js route handlers read snapshots and accept commands
// against this same instance.

import { initSim, tick, snapshot, pushAction, openConvoy, advance, type SimState } from "./sim";
import { AisStreamClient } from "./ais";
import { getBridge } from "./gastown";
import type { ActionStreamCard, Detection, Track, WorldSnapshot } from "./types";
import { nanoid } from "nanoid";

declare global {
  // eslint-disable-next-line no-var
  var __battlespace_world__: World | undefined;
}

class World {
  state: SimState;
  ais?: AisStreamClient;
  scenarioRunning = false;

  constructor() {
    this.state = initSim();
    this.startTick();
    this.maybeStartAis();
    this.startGtFeed();
  }

  private startTick() {
    let last = Date.now();
    setInterval(() => {
      const now = Date.now();
      const dt = now - last;
      last = now;
      tick(this.state, dt);
    }, 1000);
  }

  private maybeStartAis() {
    const key = process.env.AISSTREAM_API_KEY;
    if (!key) return;
    const bbox = (process.env.NEXT_PUBLIC_AOR_BBOX ?? "37.40,-123.20,38.20,-122.00")
      .split(",").map(Number);
    if (bbox.length !== 4) return;
    this.ais = new AisStreamClient(
      {
        apiKey: key,
        bbox: [[bbox[0], bbox[1]], [bbox[2], bbox[3]]],
      },
      (det) => this.ingestDetection(det)
    );
    this.ais.start();
  }

  private startGtFeed() {
    if (process.env.GT_BRIDGE !== "on") return;
    try {
      const bridge = getBridge();
      if (!bridge.available()) return;
      bridge.startFeed((ev) => {
        pushAction(this.state, {
          type: "MAYOR",
          actor: ev.actor,
          title: ev.kind,
          body: ev.message ?? ev.raw?.slice(0, 200) ?? "",
        });
      });
    } catch {/* noop */}
  }

  ingestDetection(det: Detection) {
    // Materialize a track for live AIS contacts (keyed by MMSI).
    const mmsi = det.raw && (det.raw as Record<string, unknown>).mmsi;
    const key = mmsi ? `ais-${String(mmsi)}` : `det-${det.id}`;
    const existing = this.state.tracks.get(key);
    if (existing) {
      existing.lat = det.lat;
      existing.lon = det.lon;
      existing.speed_kn = det.speed_kn ?? existing.speed_kn;
      existing.course_deg = det.course_deg ?? existing.course_deg;
      existing.ts = det.ts;
      existing.history.push({ lat: det.lat, lon: det.lon, ts: det.ts });
      if (existing.history.length > 80) existing.history.shift();
    } else if (mmsi) {
      this.state.tracks.set(key, {
        id: key,
        ts: det.ts,
        lat: det.lat,
        lon: det.lon,
        speed_kn: det.speed_kn ?? 0,
        course_deg: det.course_deg ?? 0,
        confidence: 0.95,
        affiliation: "NEUTRAL",
        contributing_sensors: ["ais"],
        label: ((det.raw as Record<string, unknown>).ship as string) ?? `MMSI ${String(mmsi)}`,
        history: [{ lat: det.lat, lon: det.lon, ts: det.ts }],
      });
    }
  }

  snapshot(): WorldSnapshot {
    return snapshot(this.state);
  }

  // Operator command: investigate a track of interest. This is the moment
  // the Mayor opens a convoy and slings work to the crew.
  async investigate(targetTrackId?: string) {
    if (this.scenarioRunning) return;
    this.scenarioRunning = true;

    // Pick the dark vessel by default
    const trk = targetTrackId
      ? this.state.tracks.get(targetTrackId) ?? findDark(this.state)
      : findDark(this.state);
    if (!trk) { this.scenarioRunning = false; return; }

    const convoy = openConvoy(this.state, trk.id, trk.affiliation);
    trk.convoy = convoy.id;

    pushAction(this.state, {
      type: "MAYOR",
      actor: "mayor",
      title: `Convoy ${convoy.id} opened`,
      body: `Investigating ${trk.label} at ${trk.lat.toFixed(3)}, ${trk.lon.toFixed(3)}.`,
      convoy: convoy.id,
      track_id: trk.id,
    });

    if (process.env.GT_BRIDGE === "on") {
      try {
        const bridge = getBridge();
        if (bridge.available()) {
          // Persist the open convoy as a project memory so every Gas Town
          // session that primes will know there's an active F2T2EA convoy.
          bridge.remember(
            `convoy-${convoy.id}`,
            `BattleSpace convoy ${convoy.id} opened on track ${trk.id} (${trk.label}) at ${trk.lat.toFixed(3)},${trk.lon.toFixed(3)}.`,
          );
          bridge.broadcast(`CONVOY OPEN ${convoy.id} • track ${trk.id} • investigating ${trk.label}`);
        }
      } catch {/* noop */}
    }

    // FIND step: already done implicitly by initial radar return
    advance(convoy, "find", "Initial radar return at watch start");

    // Sensor-tasker plans the search; takes about 4 seconds.
    pushAction(this.state, {
      type: "TASKED",
      actor: "sensor-tasker",
      title: "Search plan computed",
      body: "Drone tello-01 → expanding-square 0.6 NM legs centered on last known. Passive RF backstop on 156–162 MHz.",
      convoy: convoy.id,
      track_id: trk.id,
      rationale: "Sector size derived from max-speed × time-since-last + 2σ bearing error; EO chosen first due to higher Pd at this range.",
    });

    // Order the drone airborne after a small delay
    setTimeout(() => {
      const d = this.state.drones.get("tello-01");
      if (!d) return;
      d.state = "EN_ROUTE";
      d.heading_deg = 95;
      d.alt_m = 35;
      pushAction(this.state, {
        type: "TELEMETRY",
        actor: "drone-operator",
        title: "tello-01 airborne",
        body: `Cruise at 35m, battery ${d.battery_pct.toFixed(0)}%; en route to AOI.`,
        convoy: convoy.id,
      });
    }, 1500);

    // Move drone toward target after a beat
    setTimeout(() => {
      const d = this.state.drones.get("tello-01");
      const t = this.state.tracks.get(trk.id);
      if (d && t) {
        // Set drone close to track
        d.lat = t.lat - 0.01;
        d.lon = t.lon - 0.01;
        d.state = "PATTERN";
        d.heading_deg = 80;
      }
      pushAction(this.state, {
        type: "OBSERVED",
        actor: "drone-operator",
        title: "EO contact acquired",
        body: "Vessel hull visible in EO frame; gimbal locked.",
        convoy: convoy.id,
      });
    }, 6500);

    // Fusion correlation
    setTimeout(() => {
      trk.contributing_sensors = Array.from(new Set([...(trk.contributing_sensors), "eo", "rf"]));
      trk.confidence = 0.84;
      trk.affiliation = "UNKNOWN";
      trk.rationale = "Radar initial; EO confirms hull; RF passive lights up VHF 162.025 — vessel is transmitting but AIS-suppressed.";
      pushAction(this.state, {
        type: "CORRELATED",
        actor: "fusion-agent",
        title: `Track ${trk.id} fixed`,
        body: `${trk.contributing_sensors.join(" + ").toUpperCase()} → conf ${(trk.confidence * 100).toFixed(0)}%.`,
        convoy: convoy.id,
        track_id: trk.id,
        confidence: trk.confidence,
        rationale: trk.rationale,
      });
      advance(convoy, "fix", `${trk.contributing_sensors.join("/")} confidence ${trk.confidence.toFixed(2)}`);
      advance(convoy, "track", "Custody held by drone tello-01 + RF backstop");
    }, 10000);

    // Intel-analyst recommendation
    setTimeout(() => {
      const summary = `${trk.label}: AIS-suppressed > 8 min, transiting restricted box B-12 at ${trk.speed_kn.toFixed(1)} kn course ${Math.round(trk.course_deg).toString().padStart(3, "0")}°. EO/RF correlation high.`;
      const rationale = "Hostile-intent indicators: AIS-suppression, restricted-zone entry, course consistent with shoreline approach. Civilian density 0.4 NM south recommends standoff posture.";
      convoy.classification = "UNKNOWN";
      convoy.recommendation = {
        summary,
        classification: "HOSTILE",
        posture: "RECON-ONLY shadow at 0.5 NM standoff; EMCON on active radar.",
        rationale,
        approval_required: true,
      };
      pushAction(this.state, {
        type: "RECOMMENDED",
        actor: "intel-analyst",
        title: "Engagement recommendation pending",
        body: summary,
        convoy: convoy.id,
        track_id: trk.id,
        rationale,
      });
      advance(convoy, "target", "RECON-ONLY shadow recommended; awaiting operator approval");
      this.scenarioRunning = false;
    }, 14000);
  }

  approveEngagement(convoyId: string, operator: string) {
    const c = this.state.convoys.get(convoyId);
    if (!c?.recommendation) return false;
    c.recommendation.approved_by = operator;
    c.recommendation.approved_ts = new Date().toISOString();
    advance(c, "engage", `Operator ${operator} authorized RECON-ONLY shadow`);
    pushAction(this.state, {
      type: "APPROVED",
      actor: operator,
      title: "Refinery: engagement authorized",
      body: `Convoy ${c.id} engage step gated through; posture: ${c.recommendation.posture}`,
      convoy: c.id,
      track_id: c.track_id,
    });

    if (process.env.GT_BRIDGE === "on") {
      try {
        const bridge = getBridge();
        if (bridge.available()) {
          bridge.refineryApprove(c.id, `${operator} authorized RECON-ONLY`);
          bridge.wastelandPost(c.id, JSON.stringify({ approved_by: operator, posture: c.recommendation.posture }));
        }
      } catch {/* noop */}
    }
    c.edge_mirrored = true;

    // Schedule assess
    setTimeout(() => {
      pushAction(this.state, {
        type: "OBSERVED",
        actor: "intel-analyst",
        title: "Assessment posted",
        body: "Vessel altered course 45° south, departing restricted box. No engagement required.",
        convoy: c.id,
      });
      advance(c, "assess", "Vessel deterred; departed B-12.");
    }, 6000);

    return true;
  }

  // Operator natural-language command. Without an OpenAI key we still parse a
  // simple subset (investigate / approve / show / status).
  async nl(text: string): Promise<string> {
    const t = text.toLowerCase();
    if (t.includes("approve") || t.includes("authorize")) {
      const last = Array.from(this.state.convoys.values()).at(-1);
      if (last) {
        this.approveEngagement(last.id, "operator");
        return `Approved engagement on ${last.id}.`;
      }
      return "No convoy is awaiting approval.";
    }
    if (t.includes("dark") || t.includes("investigate") || t.includes("unknown")) {
      this.investigate();
      return "Mayor opening convoy and tasking sensor-tasker + drone-operator.";
    }
    if (t.includes("status")) {
      return `${this.state.tracks.size} tracks, ${this.state.convoys.size} convoys, ${this.state.drones.size} drones.`;
    }

    // OpenAI fallback for arbitrary NL
    const key = process.env.OPENAI_API_KEY;
    if (!key) return "NL command not understood; configure OPENAI_API_KEY for free-form Mayor prompts.";
    try {
      const { default: OpenAI } = await import("openai");
      const client = new OpenAI({ apiKey: key });
      const r = await client.chat.completions.create({
        model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
        messages: [
          { role: "system", content: "You are the Mayor of a multi-agent C2 system. Reply in <=2 sentences, plainly." },
          { role: "user", content: text },
        ],
      });
      const reply = r.choices?.[0]?.message?.content ?? "Acknowledged.";
      pushAction(this.state, { type: "MAYOR", actor: "mayor", title: "NL response", body: reply });
      return reply;
    } catch (e) {
      return "Mayor failed to respond: " + (e as Error).message;
    }
  }
}

function findDark(s: SimState) {
  for (const t of s.tracks.values()) if (t.affiliation === "UNKNOWN") return t;
  return undefined;
}

export function world(): World {
  if (!globalThis.__battlespace_world__) {
    globalThis.__battlespace_world__ = new World();
  }
  return globalThis.__battlespace_world__;
}

export type { ActionStreamCard, Track };
export { nanoid };