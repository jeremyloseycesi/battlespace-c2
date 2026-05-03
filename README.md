# BattleSpace C2 — a gastown integration

> **Problem Statement 3 — Mission Command and Control.**
> A unified operational picture that integrates live sensor feeds, drone
> telemetry, intel, and unit positions, accelerates the F2T2EA kill-chain,
> and keeps a human in the loop — all coordinated by the **gastown**
> multi-agent workspace.

3rd Annual NatSec Hackathon · Cerebral Valley · 2026

![status](https://img.shields.io/badge/status-demo--ready-22d3ee)
![track](https://img.shields.io/badge/PS3-Mission%20C2-f5a524)
![gastown](https://img.shields.io/badge/built%20on-gastown-e879f9)

---

## What it is

**BattleSpace** is a single-screen Common Operating Picture (COP) for a
small operations cell. It fuses live AIS, simulated EO / IR / RF / radar,
and a real (or simulated) drone feed onto a tactical map, then
orchestrates a four-agent crew through the F2T2EA kill-chain using the
[**gastown**](https://github.com/gastownhall/gastown) coordinator.

Every operator action becomes a **real** `gt` command:

| BattleSpace UI | gastown command |
|---|---|
| Operator: "Investigate the dark vessel" | `gt remember … convoy-kc-…`, `gt broadcast …` |
| Mayor opens convoy | `gt convoy create kc-…` (locally tracked) |
| Crew advances kill-chain | `gt synthesis add` per step |
| Refinery: Hold-to-Authorize | `gt mq approve` |
| Forward to edge cell | `gt wl post --remote $GT_EDGE` |
| Stream of activity | `gt trail --json` polled into the dock |

The watch room screen has four panels:

```
┌─────────────────────────── BATTLESPACE / WATCH FLOOR ──────────────────────────┐
│  TOP BAR  AOR · Z · DTG · EDGE-LINK · ROE · CREW heartbeats                      │
├──────────────┬─────────────────────────────────────┬───────────────────────────┤
│  LEFT RAIL   │                                     │  RIGHT RAIL               │
│  Tracks ▣   │       TACTICAL MAP                   │  Track Inspector          │
│  Crew  ▣    │  (Maplibre + deck.gl)                │  · confidence ring        │
│  Links ▣    │  Sensor cones, AIS,                  │  UAS Telemetry            │
│              │  drone trail, heat                   │  Convoy / kill-chain      │
├──────────────┴─────────────────────────────────────┴───────────────────────────┤
│  KILL-CHAIN  FIND • FIX • TRACK • TARGET • ENGAGE • ASSESS                       │
│  ACTION STREAM (gastown trail merged with simulated agent activity)              │
│  COMMAND BAR  (NL → Mayor) ⌘K + APPROVAL gate                                    │
└──────────────────────────────────────────────────────────────────────────────────┘
```

---

## Demo script (60 s)

1.  Open `http://localhost:3000`. Watch room boots, AIS / radar / EO contacts populate.
2.  In the **left rail** click the orange **UNKNOWN** track ("ARGO‑2 / dark") — confidence ring grows on the map, the right-rail Inspector loads SOG/COG/sensor list.
3.  Hit the **`INVESTIGATE DARK VESSEL`** button (or type `"investigate the dark vessel"` in the command bar).
4.  The Mayor opens **convoy `kc-…`** and broadcasts to the crew. The kill-chain bar lights `FIND → FIX`. Behind the scenes:
    `gt remember convoy-kc-… "…"`  · `gt broadcast "CONVOY OPEN …"`.
5.  In ~10 s the **fusion-agent** correlates EO + RF onto the radar track, confidence climbs to 84%.
6.  The **intel-analyst** posts a recommendation: *RECON-ONLY shadow at 0.5 NM*. The right rail surfaces an amber **REVIEW** chip.
7.  Click it → **Refinery** modal → **HOLD TO AUTHORIZE** for 1.5 s. Engagement step gates through (`gt mq approve …`) and is mirrored to the forward edge cell (`gt wl post …`).
8.  ASSESS step closes when the vessel turns away.

That's the whole F2T2EA loop — under one minute, with a verifiable
**human-in-the-loop** stop and a real audit trail in the gastown HQ.

---

## Repo layout

```
gastown-test/
├── battlespace/         Next.js 15 app (UI + API routes + sim + gastown bridge)
│   ├── src/app/api/         /snapshot · /stream · /command · /gastown
│   ├── src/components/      Shell, TopBar, LeftRail, RightRail, BottomDock,
│   │                        Map, ApprovalModal
│   └── src/lib/             types · sim · world · ais · gastown bridge · store
├── agents/              Crew system prompts (Mayor, fusion, sensor-tasker,
│                        intel-analyst, drone-operator)
├── formulas/            f2t2ea.formula.toml — the kill-chain molecule
├── gt-hq/               gastown HQ workspace (`gt install`-generated)
├── drone-bridge/        Tello (djitellopy) bridge — webcam fallback
└── docs/                Notes & screenshots
```

---

## Running it

```bash
# 1. prereqs
brew install gastownhall/tap/gastown  # gastown CLI
brew install dolthub/dolt/dolt        # bead storage
brew install steveyegge/beads/beads   # issue tracker

# 2. clone + install
git clone https://github.com/<your>/battlespace-c2.git
cd battlespace-c2
gt install                             # wires up gt-hq
cd battlespace && npm install

# 3. start
npm run dev
open http://localhost:3000
```

Optional env (`battlespace/.env.local`):

```env
GT_BRIDGE=on                 # hot-wire gastown side-effects
GT_HQ=/abs/path/to/gt-hq
AISSTREAM_API_KEY=…          # https://aisstream.io for live AIS
OPENAI_API_KEY=…             # for free-form Mayor prompts
NEXT_PUBLIC_AOR_BBOX=37.40,-123.20,38.20,-122.00
```

Without an AIS key the watch room runs entirely off the synthetic
simulator (radar, RF, EO, drone). The demo works either way.

---

## Why gastown, why now

A modern operations cell isn't one program — it's a *team*. Gastown is
built around exactly that team-of-agents model:

* **Mayor** — Chief of Staff. Reads the ROE, fans work out.
* **Crew** — `fusion-agent`, `sensor-tasker`, `intel-analyst`, `drone-operator`. Real prompts in `agents/`.
* **Convoy** — persistent ledger of work items, here a F2T2EA kill-chain.
* **Refinery** — merge-queue gate. We re-purpose it as a human-in-the-loop authorization gate (`gt mq approve`).
* **Wasteland** — forward edge HQ. Convoys mirror across an air-gapped link.

We didn't reinvent any of that — we **integrated** to it. Every kill
chain step you see on screen is an actual gastown event you can
introspect with `gt convoy list`, `gt trail`, `gt memories`, `gt mayor
status`.

---

## Hackathon checklist

- [x] **Open Source** — public GitHub repo.
- [x] **New work only** — every line written during the hackathon.
- [x] **Problem statement** — PS3 (Mission C2).
- [x] **Tooling openly accessible** — Next.js, deck.gl, MapLibre, gastown,
      AISStream (free key), OpenAI (optional), djitellopy (Tello).
- [x] **Team ≤ 4** — solo entry.

## License

MIT. See `LICENSE`.
