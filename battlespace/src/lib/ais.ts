// AISStream.io WebSocket client. Subscribes to a bounding box and forwards
// PositionReport messages into the world simulator as live AIS detections.
//
// Free signup: https://aisstream.io
//
// We keep this completely optional — if no API key is present, the simulator
// generates synthetic AIS messages instead.

import WebSocket from "ws";
import type { Detection } from "./types";

export type AisCallback = (det: Detection) => void;

export type AisOptions = {
  apiKey: string;
  // [[lat_min, lon_min], [lat_max, lon_max]]
  bbox: [[number, number], [number, number]];
  shipTypes?: number[];
};

export class AisStreamClient {
  private ws?: WebSocket;
  private cb: AisCallback;
  private opts: AisOptions;
  private retryMs = 2000;
  private stopped = false;

  constructor(opts: AisOptions, cb: AisCallback) {
    this.opts = opts;
    this.cb = cb;
  }

  start() {
    if (!this.opts.apiKey) return;
    this.stopped = false;
    this.connect();
  }

  stop() {
    this.stopped = true;
    this.ws?.close();
    this.ws = undefined;
  }

  private connect() {
    const url = "wss://stream.aisstream.io/v0/stream";
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.on("open", () => {
      ws.send(
        JSON.stringify({
          APIKey: this.opts.apiKey,
          BoundingBoxes: [this.opts.bbox],
          FilterMessageTypes: ["PositionReport", "ShipStaticData"],
        })
      );
      this.retryMs = 2000;
    });
    ws.on("message", (data) => {
      try {
        const obj = JSON.parse(data.toString());
        const m = obj?.Message?.PositionReport;
        if (!m) return;
        const md = obj?.MetaData ?? {};
        const det: Detection = {
          id: `det-ais-${md.MMSI}-${Date.now()}`,
          ts: new Date(md.time_utc ?? Date.now()).toISOString(),
          sensor: "ais",
          lat: m.Latitude,
          lon: m.Longitude,
          speed_kn: m.Sog,
          course_deg: m.Cog,
          raw: { mmsi: md.MMSI, ship: md.ShipName, nav: m.NavigationalStatus },
        };
        this.cb(det);
      } catch {
        // ignore
      }
    });
    const reconnect = () => {
      if (this.stopped) return;
      setTimeout(() => {
        this.retryMs = Math.min(30000, this.retryMs * 2);
        this.connect();
      }, this.retryMs);
    };
    ws.on("close", reconnect);
    ws.on("error", () => ws.close());
  }
}
