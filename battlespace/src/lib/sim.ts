// World simulator — generates synthetic AIS/EO/IR/RF detections, drone telemetry,
// crew heartbeats, and convoy progression so the dashboard feels alive even
// without external API keys. The simulator is deterministic-enough for a demo
// while still feeling organic.

import { nanoid } from "nanoid";
import type {
  ActionStreamCard,
  Affiliation,
  Convoy,
  CrewMember,
  Detection,
  Drone,
  KillChainStep,
  SensorAsset,
  SensorKind,
  Track,
  WorldSnapshot,
} from "./types";

const AOR_CENTER = { lat: 37.78, lon: -122.55 };
const NM_TO_DEG_LAT = 1 / 60;

function rand(min: number, max: number) {
  return Math.random() * (max - min) + min;
}

function nmOffset(lat: number, lon: number, bearing: number, distNm: number) {
  const rad = (bearing * Math.PI) / 180;
  const dLat = distNm * NM_TO_DEG_LAT * Math.cos(rad);
  const dLon =
    (distNm * NM_TO_DEG_LAT * Math.sin(rad)) / Math.cos((lat * Math.PI) / 180);
  return { lat: lat + dLat, lon: lon + dLon };
}

const FRIENDLY_NAMES = [
  "USS HALSEY",
  "USCGC BERTHOLF",
  "USNS GUADALUPE",
  "TEAM-7 RHIB",
];
const NEUTRAL_NAMES = [
  "EVERGREEN ATLAS",
  "MAERSK PINTO",
  "STAR ARIES",
  "CMA CGM JADE",
  "HUNDAI VENUS",
  "NYK ATLAS",
];

export type SimState = {
  startedAt: number;
  tracks: Map<string, Track>;
  drones: Map<string, Drone>;
  sensors: SensorAsset[];
  crew: CrewMember[];
  convoys: Map<string, Convoy>;
  actions: ActionStreamCard[];
  edgeOnline: boolean;
};

export function initSim(): SimState {
  const now = Date.now();
  const sensors: SensorAsset[] = [
    {
      id: "rf-array-A",
      kind: "rf",
      lat: AOR_CENTER.lat + 0.05,
      lon: AOR_CENTER.lon - 0.05,
      bearing_deg: 270,
      fov_deg: 120,
      range_nm: 25,
      active: true,
    },
    {
      id: "radar-pillbox",
      kind: "radar",
      lat: AOR_CENTER.lat - 0.08,
      lon: AOR_CENTER.lon + 0.04,
      bearing_deg: 30,
      fov_deg: 90,
      range_nm: 18,
      active: true,
    },
    {
      id: "eo-tower-1",
      kind: "eo",
      lat: AOR_CENTER.lat + 0.02,
      lon: AOR_CENTER.lon + 0.12,
      bearing_deg: 250,
      fov_deg: 35,
      range_nm: 8,
      active: false,
    },
  ];

  const crew: CrewMember[] = [
    { id: "mayor",          role: "mayor",          status: "online", last_heartbeat: new Date().toISOString(), current_task: "Standing watch" },
    { id: "fusion-agent",   role: "fusion-agent",   status: "online", last_heartbeat: new Date().toISOString(), current_task: "Listening to mailbox" },
    { id: "sensor-tasker",  role: "sensor-tasker",  status: "online", last_heartbeat: new Date().toISOString() },
    { id: "drone-operator", role: "drone-operator", status: "online", last_heartbeat: new Date().toISOString(), current_task: "Drone tello-01 grounded, ready" },
    { id: "intel-analyst",  role: "intel-analyst",  status: "online", last_heartbeat: new Date().toISOString() },
    { id: "deacon",         role: "deacon",         status: "online", last_heartbeat: new Date().toISOString(), current_task: "Watchdog patrol" },
    { id: "witness",        role: "witness",        status: "online", last_heartbeat: new Date().toISOString() },
  ];

  const tracks = new Map<string, Track>();
  // seed neutrals
  for (let i = 0; i < 8; i++) {
    const t = makeNeutralTrack();
    tracks.set(t.id, t);
  }
  // seed friendlies
  for (let i = 0; i < 2; i++) {
    const t = makeFriendlyTrack();
    tracks.set(t.id, t);
  }
  // seed the dark vessel of interest
  const dark = makeDarkVessel();
  tracks.set(dark.id, dark);

  const drones = new Map<string, Drone>();
  drones.set("tello-01", {
    id: "tello-01",
    lat: AOR_CENTER.lat,
    lon: AOR_CENTER.lon,
    alt_m: 0,
    battery_pct: 92,
    heading_deg: 0,
    state: "GROUND",
    history: [],
  });

  const actions: ActionStreamCard[] = [
    {
      id: nanoid(8),
      ts: new Date(now - 8000).toISOString(),
      type: "MAYOR",
      actor: "mayor",
      title: "Watch on station",
      body: "BattleSpace nominal. AOR PACIFIC. 11 tracks observed; 1 of interest under custody.",
    },
  ];

  return {
    startedAt: now,
    tracks,
    drones,
    sensors,
    crew,
    convoys: new Map(),
    actions,
    edgeOnline: true,
  };
}

function makeNeutralTrack(): Track {
  const bearing = rand(0, 360);
  const dist = rand(2, 14);
  const { lat, lon } = nmOffset(AOR_CENTER.lat, AOR_CENTER.lon, bearing, dist);
  return {
    id: `trk-${nanoid(6)}`,
    ts: new Date().toISOString(),
    lat,
    lon,
    speed_kn: rand(8, 18),
    course_deg: rand(0, 360),
    confidence: rand(0.85, 0.99),
    affiliation: "NEUTRAL",
    contributing_sensors: ["ais"] as SensorKind[],
    label: NEUTRAL_NAMES[Math.floor(Math.random() * NEUTRAL_NAMES.length)] +
      "/" +
      Math.floor(rand(100000000, 999999999)),
    history: [],
  };
}

function makeFriendlyTrack(): Track {
  const bearing = rand(0, 360);
  const dist = rand(1, 8);
  const { lat, lon } = nmOffset(AOR_CENTER.lat, AOR_CENTER.lon, bearing, dist);
  return {
    id: `trk-${nanoid(6)}`,
    ts: new Date().toISOString(),
    lat,
    lon,
    speed_kn: rand(10, 22),
    course_deg: rand(0, 360),
    confidence: 0.99,
    affiliation: "FRIENDLY",
    contributing_sensors: ["ais", "rf"] as SensorKind[],
    label: FRIENDLY_NAMES[Math.floor(Math.random() * FRIENDLY_NAMES.length)],
    history: [],
  };
}

function makeDarkVessel(): Track {
  const { lat, lon } = nmOffset(AOR_CENTER.lat, AOR_CENTER.lon, 95, 6.5);
  return {
    id: "trk-DARK01",
    ts: new Date().toISOString(),
    lat,
    lon,
    speed_kn: 11.4,
    course_deg: 290,
    confidence: 0.42,
    affiliation: "UNKNOWN",
    contributing_sensors: ["radar"] as SensorKind[],
    label: "UNK CONTACT 01 (AIS-DARK)",
    history: [],
    rationale: "Initial radar return; AIS silent; transit course concerning.",
  };
}

function updateTrackPosition(t: Track, dt: number): void {
  const distNm = (t.speed_kn * dt) / 3600;
  const next = nmOffset(t.lat, t.lon, t.course_deg, distNm);
  t.lat = next.lat;
  t.lon = next.lon;
  t.ts = new Date().toISOString();
}

function updateTrackHistory(t: Track): void {
  if (t.history.length === 0 || Math.random() < 0.25) {
    t.history.push({ lat: t.lat, lon: t.lon, ts: t.ts });
    if (t.history.length > 80) t.history.shift();
  }
}

function maybeAdjustTrackCourse(t: Track): void {
  if (t.affiliation !== "UNKNOWN" && Math.random() < 0.02) {
    t.course_deg = (t.course_deg + rand(-15, 15) + 360) % 360;
  }
}

function generateAISDetection(t: Track): Detection | null {
  if (t.contributing_sensors.includes("ais") && Math.random() < 0.4) {
    return {
      id: `det-${nanoid(6)}`,
      ts: t.ts,
      sensor: "ais",
      lat: t.lat,
      lon: t.lon,
      speed_kn: t.speed_kn,
      course_deg: t.course_deg,
      raw: { mmsi: t.label?.split("/")?.[1] },
    };
  }
  return null;
}

function processTrackUpdates(state: SimState, dt: number, detections: Detection[]): void {
  for (const t of state.tracks.values()) {
    updateTrackPosition(t, dt);
    updateTrackHistory(t);
    maybeAdjustTrackCourse(t);
    
    const detection = generateAISDetection(t);
    if (detection) {
      detections.push(detection);
    }
  }
}

function updateDronePosition(d: Drone, dt: number): void {
  const moveNm = (10 * dt) / 3600; // 10 kn cruise
  const next = nmOffset(d.lat, d.lon, d.heading_deg, moveNm);
  d.lat = next.lat;
  d.lon = next.lon;
  d.heading_deg = (d.heading_deg + (Math.random() < 0.3 ? 30 : 0)) % 360;
  d.battery_pct = Math.max(15, d.battery_pct - dt * 0.2);
  d.alt_m = 35;
  d.history.push({ lat: d.lat, lon: d.lon, ts: new Date().toISOString() });
  if (d.history.length > 200) d.history.shift();
}

function generateDroneEODetections(d: Drone, tracks: Map<string, Track>, detections: Detection[]): void {
  for (const t of tracks.values()) {
    const dx = (t.lat - d.lat) * 60;
    const dy = (t.lon - d.lon) * 60 * Math.cos((t.lat * Math.PI) / 180);
    const dist = Math.hypot(dx, dy); // NM
    if (dist < 1.5 && Math.random() < 0.5) {
      detections.push({
        id: `det-${nanoid(6)}`,
        ts: new Date().toISOString(),
        sensor: "eo",
        lat: t.lat + (Math.random() - 0.5) * 0.0008,
        lon: t.lon + (Math.random() - 0.5) * 0.0008,
        raw: { drone: d.id, target_track_hint: t.id, dist_nm: dist },
      });
    }
  }
}

function processDroneUpdates(state: SimState, dt: number, detections: Detection[]): void {
  for (const d of state.drones.values()) {
    if (d.state === "PATTERN" || d.state === "EN_ROUTE") {
      updateDronePosition(d, dt);
      generateDroneEODetections(d, state.tracks, detections);
    }
  }
}

function updateCrewHeartbeats(crew: CrewMember[]): void {
  for (const c of crew) {
    c.last_heartbeat = new Date().toISOString();
  }
}

// Advance the world by `dtMs` milliseconds.
export function tick(state: SimState, dtMs: number): {
  detections: Detection[];
  trackUpdates: Track[];
  droneUpdates: Drone[];
  newActions: ActionStreamCard[];
} {
  const detections: Detection[] = [];
  const newActions: ActionStreamCard[] = [];
  const dt = dtMs / 1000;

  processTrackUpdates(state, dt, detections);
  processDroneUpdates(state, dt, detections);
  updateCrewHeartbeats(state.crew);

  return {
    detections,
    trackUpdates: Array.from(state.tracks.values()),
    droneUpdates: Array.from(state.drones.values()),
    newActions,
  };
}

export function snapshot(state: SimState): WorldSnapshot {
  return {
    dtg: new Date().toISOString(),
    aor: "PACIFIC",
    tracks: Array.from(state.tracks.values()),
    drones: Array.from(state.drones.values()),
    sensors: state.sensors,
    crew: state.crew,
    convoys: Array.from(state.convoys.values()),
    actions: state.actions.slice(-50),
    edge_link: { online: state.edgeOnline, latency_ms: 38 },
  };
}

export function pushAction(state: SimState, card: Omit<ActionStreamCard, "id" | "ts"> & { ts?: string }) {
  const c: ActionStreamCard = {
    id: nanoid(8),
    ts: card.ts ?? new Date().toISOString(),
    ...card,
  } as ActionStreamCard;
  state.actions.push(c);
  if (state.actions.length > 250) state.actions.shift();
  return c;
}

export function defaultKillChain(): KillChainStep[] {
  return [
    { id: "find",   title: "Find",   state: "pending" },
    { id: "fix",    title: "Fix",    state: "pending" },
    { id: "track",  title: "Track",  state: "pending" },
    { id: "target", title: "Target", state: "pending" },
    { id: "engage", title: "Engage", state: "pending" },
    { id: "assess", title: "Assess", state: "pending" },
  ];
}

export function openConvoy(state: SimState, trackId: string, classification: Affiliation = "UNKNOWN"): Convoy {
  const c: Convoy = {
    id: `kc-${nanoid(6)}`,
    track_id: trackId,
    opened_ts: new Date().toISOString(),
    classification,
    steps: defaultKillChain(),
  };
  state.convoys.set(c.id, c);
  return c;
}

export function advance(c: Convoy, stepId: KillChainStep["id"], evidence?: string) {
  const idx = c.steps.findIndex((s) => s.id === stepId);
  if (idx < 0) return;
  c.steps[idx].state = "done";
  c.steps[idx].ts = new Date().toISOString();
  if (evidence) c.steps[idx].evidence = evidence;
  // Mark next as active
  if (idx + 1 < c.steps.length) c.steps[idx + 1].state = "active";
}