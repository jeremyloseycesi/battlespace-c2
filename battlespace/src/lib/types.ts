// Shared domain types for BattleSpace.

export type SensorKind = "ais" | "eo" | "ir" | "rf" | "radar";

export type Affiliation = "FRIENDLY" | "HOSTILE" | "UNKNOWN" | "NEUTRAL";

export type Detection = {
  id: string;
  ts: string; // ISO
  sensor: SensorKind;
  lat: number;
  lon: number;
  speed_kn?: number;
  course_deg?: number;
  raw?: Record<string, unknown>;
  convoy?: string;
};

export type Track = {
  id: string;
  ts: string;
  lat: number;
  lon: number;
  speed_kn: number;
  course_deg: number;
  confidence: number; // 0..1
  affiliation: Affiliation;
  contributing_sensors: SensorKind[];
  label?: string; // display name like MMSI or call sign
  history: Array<{ lat: number; lon: number; ts: string }>;
  rationale?: string;
  convoy?: string;
};

export type Drone = {
  id: string;
  lat: number;
  lon: number;
  alt_m: number;
  battery_pct: number;
  heading_deg: number;
  state: "GROUND" | "TAKEOFF" | "EN_ROUTE" | "PATTERN" | "LOITER" | "RTB" | "LANDED";
  history: Array<{ lat: number; lon: number; ts: string }>;
};

export type CrewStatus = "online" | "amber" | "offline";

export type CrewMember = {
  id: string;
  role: "mayor" | "fusion-agent" | "sensor-tasker" | "drone-operator" | "intel-analyst" | "deacon" | "witness";
  status: CrewStatus;
  last_heartbeat: string; // ISO
  current_task?: string;
};

export type KillChainStepId = "find" | "fix" | "track" | "target" | "engage" | "assess";

export type KillChainStep = {
  id: KillChainStepId;
  title: string;
  state: "pending" | "active" | "done" | "blocked";
  ts?: string;
  evidence?: string;
};

export type Convoy = {
  id: string;
  track_id: string;
  opened_ts: string;
  classification: Affiliation;
  steps: KillChainStep[];
  edge_mirrored?: boolean;
  recommendation?: {
    summary: string;
    classification: Affiliation;
    posture: string; // e.g. "RECON-ONLY shadow at 0.5NM standoff"
    rationale: string;
    approval_required: boolean;
    approved_by?: string;
    approved_ts?: string;
  };
};

export type ActionStreamCard = {
  id: string;
  ts: string;
  type:
    | "TASKED"
    | "OBSERVED"
    | "CORRELATED"
    | "RECOMMENDED"
    | "APPROVED"
    | "ESCALATED"
    | "TELEMETRY"
    | "MAYOR";
  actor: string;
  convoy?: string;
  track_id?: string;
  title: string;
  body: string;
  rationale?: string;
  confidence?: number;
};

export type SensorAsset = {
  id: string;
  kind: SensorKind | "eo+ir";
  lat: number;
  lon: number;
  bearing_deg: number;
  fov_deg: number;
  range_nm: number;
  active: boolean;
};

export type WireMessage =
  | { kind: "snapshot"; payload: WorldSnapshot }
  | { kind: "detection"; payload: Detection }
  | { kind: "track"; payload: Track }
  | { kind: "drone"; payload: Drone }
  | { kind: "crew"; payload: CrewMember[] }
  | { kind: "convoy"; payload: Convoy }
  | { kind: "action"; payload: ActionStreamCard }
  | { kind: "sensors"; payload: SensorAsset[] }
  | { kind: "edge_link"; payload: { online: boolean; latency_ms?: number } };

export type WorldSnapshot = {
  dtg: string;
  aor: string;
  tracks: Track[];
  drones: Drone[];
  sensors: SensorAsset[];
  crew: CrewMember[];
  convoys: Convoy[];
  actions: ActionStreamCard[];
  edge_link: { online: boolean; latency_ms?: number };
};
