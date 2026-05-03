"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import DeckGL from "@deck.gl/react";
import { ScatterplotLayer, LineLayer, PolygonLayer, TextLayer } from "@deck.gl/layers";
import { HeatmapLayer } from "@deck.gl/aggregation-layers";
import type { Track, Drone, SensorAsset } from "@/lib/types";
import { useStore } from "@/lib/store";

const DARK_STYLE = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

type Props = {
  readonly tracks: Track[];
  readonly drones: Drone[];
  readonly sensors: SensorAsset[];
};

const VIEW = {
  longitude: -122.55,
  latitude: 37.78,
  zoom: 9.6,
  pitch: 0,
  bearing: 0,
};

const COLOR: Record<string, [number, number, number, number]> = {
  FRIENDLY: [34, 211, 238, 230],
  HOSTILE:  [239, 68, 68, 255],
  UNKNOWN:  [245, 165, 36, 240],
  NEUTRAL:  [138, 161, 178, 200],
};

function sensorCone(s: SensorAsset): [number, number][] {
  // Build a wedge polygon for FOV
  const pts: [number, number][] = [[s.lon, s.lat]];
  const halfFov = s.fov_deg / 2;
  const distDeg = (s.range_nm / 60);
  const cosLat = Math.cos((s.lat * Math.PI) / 180);
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const a = s.bearing_deg - halfFov + (s.fov_deg * i) / steps;
    const rad = (a * Math.PI) / 180;
    const dLat = distDeg * Math.cos(rad);
    const dLon = (distDeg * Math.sin(rad)) / cosLat;
    pts.push([s.lon + dLon, s.lat + dLat]);
  }
  pts.push([s.lon, s.lat]);
  return pts;
}

export function TacticalMap({ tracks, drones, sensors }: Props) {
  const mapRef = useRef<maplibregl.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedId = useStore((s) => s.selectedTrackId);
  const select = useStore((s) => s.selectTrack);
  const [view, setView] = useState(VIEW);

  // Init basemap once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const m = new maplibregl.Map({
      container: containerRef.current,
      style: DARK_STYLE,
      center: [VIEW.longitude, VIEW.latitude],
      zoom: VIEW.zoom,
      attributionControl: false,
      interactive: false,
    });
    mapRef.current = m;
    return () => { m.remove(); mapRef.current = null; };
  }, []);

  // Sync map to deck view
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;
    m.jumpTo({ center: [view.longitude, view.latitude], zoom: view.zoom, bearing: view.bearing, pitch: view.pitch });
  }, [view]);

  const layers = useMemo(() => {
    const trackPoints = tracks.map((t) => ({ ...t, position: [t.lon, t.lat] as [number, number] }));
    const droneItems = drones.map((d) => ({ ...d, position: [d.lon, d.lat] as [number, number] }));

    return [
      new HeatmapLayer({
        id: "uncorrelated-heat",
        data: tracks.filter((t) => t.confidence < 0.6),
        getPosition: (d: Track) => [d.lon, d.lat],
        getWeight: (d: Track) => 1 - d.confidence,
        radiusPixels: 60,
        intensity: 0.8,
        threshold: 0.05,
        opacity: 0.4,
      }),
      new PolygonLayer({
        id: "sensor-cones",
        data: sensors.filter((s) => s.active),
        getPolygon: (s: SensorAsset) => sensorCone(s),
        getFillColor: () => [34, 211, 238, 14],
        getLineColor: () => [34, 211, 238, 80],
        lineWidthMinPixels: 1,
        stroked: true,
        filled: true,
      }),
      new ScatterplotLayer({
        id: "sensors",
        data: sensors,
        getPosition: (s: SensorAsset) => [s.lon, s.lat],
        getRadius: 7,
        radiusUnits: "pixels",
        getFillColor: (s: SensorAsset) => (s.active ? [34, 211, 238, 220] : [120, 130, 140, 160]),
        getLineColor: [34, 211, 238, 255],
        lineWidthMinPixels: 1,
        stroked: true,
      }),
      // Track history trails
      new LineLayer({
        id: "track-trails",
        data: tracks.flatMap((t) => {
          const segs: Array<{ from: [number, number]; to: [number, number]; color: [number, number, number, number]; alpha: number }> = [];
          const arr = t.history.slice(-30);
          for (let i = 1; i < arr.length; i++) {
            segs.push({
              from: [arr[i - 1].lon, arr[i - 1].lat],
              to: [arr[i].lon, arr[i].lat],
              color: COLOR[t.affiliation] ?? COLOR.NEUTRAL,
              alpha: Math.floor((i / arr.length) * 180),
            });
          }
          return segs;
        }),
        getSourcePosition: (d) => d.from,
        getTargetPosition: (d) => d.to,
        getColor: (d) => [d.color[0], d.color[1], d.color[2], d.alpha] as [number, number, number, number],
        getWidth: 1.4,
      }),
      // Drone trails
      new LineLayer({
        id: "drone-trails",
        data: drones.flatMap((dr) => {
          const segs: Array<{ from: [number, number]; to: [number, number]; alpha: number }> = [];
          const arr = dr.history.slice(-200);
          for (let i = 1; i < arr.length; i++) {
            segs.push({
              from: [arr[i - 1].lon, arr[i - 1].lat],
              to: [arr[i].lon, arr[i].lat],
              alpha: Math.floor((i / arr.length) * 200),
            });
          }
          return segs;
        }),
        getSourcePosition: (d) => d.from,
        getTargetPosition: (d) => d.to,
        getColor: (d) => [232, 121, 249, d.alpha] as [number, number, number, number],
        getWidth: 2,
      }),
      // Track ring (selection halo)
      new ScatterplotLayer({
        id: "track-halo",
        data: trackPoints.filter((t) => t.id === selectedId),
        getPosition: (d) => d.position,
        getRadius: 18,
        radiusUnits: "pixels",
        getFillColor: [255, 255, 255, 0],
        getLineColor: (d: Track) => COLOR[d.affiliation] ?? COLOR.UNKNOWN,
        lineWidthMinPixels: 2,
        stroked: true,
        filled: false,
      }),
      // Track confidence ring
      new ScatterplotLayer({
        id: "track-confidence",
        data: trackPoints,
        getPosition: (d) => d.position,
        getRadius: (d: Track) => 7 + d.confidence * 8,
        radiusUnits: "pixels",
        getFillColor: (d: Track) => {
          const c = COLOR[d.affiliation] ?? COLOR.NEUTRAL;
          return [c[0], c[1], c[2], Math.floor(c[3] * d.confidence)];
        },
        getLineColor: (d: Track) => COLOR[d.affiliation] ?? COLOR.NEUTRAL,
        lineWidthMinPixels: 1.2,
        stroked: true,
        pickable: true,
        onClick: ({ object }) => object && select((object as Track).id),
      }),
      // Track labels
      new TextLayer({
        id: "track-labels",
        data: trackPoints,
        getPosition: (d) => d.position,
        getText: (d: Track) => d.label?.split("/")[0]?.slice(0, 22) ?? d.id,
        getColor: (d: Track) => COLOR[d.affiliation] ?? COLOR.NEUTRAL,
        getSize: 11,
        sizeUnits: "pixels",
        getPixelOffset: [14, 0],
        getTextAnchor: "start",
        getAlignmentBaseline: "center",
        fontFamily: "ui-monospace, Menlo, monospace",
        fontSettings: { sdf: true },
        outlineWidth: 2,
        outlineColor: [7, 9, 12, 255],
      }),
      // Drones
      new ScatterplotLayer({
        id: "drones",
        data: droneItems,
        getPosition: (d) => d.position,
        getRadius: 8,
        radiusUnits: "pixels",
        getFillColor: [232, 121, 249, 240],
        getLineColor: [255, 255, 255, 220],
        lineWidthMinPixels: 1.6,
        stroked: true,
      }),
      new TextLayer({
        id: "drone-labels",
        data: droneItems,
        getPosition: (d) => d.position,
        getText: (d: Drone) => `${d.id} ${d.battery_pct.toFixed(0)}% ${d.state}`,
        getColor: [232, 121, 249, 240],
        getSize: 11,
        getPixelOffset: [14, -16],
        getTextAnchor: "start",
        fontFamily: "ui-monospace, Menlo, monospace",
        fontSettings: { sdf: true },
        outlineWidth: 2,
        outlineColor: [7, 9, 12, 255],
      }),
    ];
  }, [tracks, drones, sensors, selectedId, select]);

  return (
    <div className="relative h-full w-full overflow-hidden grid-bg scanlines">
      <div ref={containerRef} className="absolute inset-0" />
      <DeckGL
        layers={layers}
        viewState={view}
        controller={true}
        // @ts-expect-error deck.gl viewState typing
        onViewStateChange={({ viewState }) => setView(viewState)}
        getCursor={({ isHovering }) => (isHovering ? "pointer" : "crosshair")}
      />
      <MapHud view={view} setView={setView} />
    </div>
  );
}

function MapHud({ view, setView }: { readonly view: typeof VIEW; readonly setView: (v: typeof VIEW) => void }) {
  return (
    <>
      <div className="absolute left-3 top-3 panel px-2.5 py-1.5 mono text-[11px] text-[var(--fg-dim)] flex gap-3">
        <span>LAT <span className="text-[var(--fg)]">{view.latitude.toFixed(3)}</span></span>
        <span>LON <span className="text-[var(--fg)]">{view.longitude.toFixed(3)}</span></span>
        <span>Z   <span className="text-[var(--fg)]">{view.zoom.toFixed(2)}</span></span>
      </div>
      <div className="absolute right-3 top-3 panel px-1.5 py-1 flex gap-1">
        {[
          { label: "+", on: () => setView({ ...view, zoom: Math.min(view.zoom + 0.6, 14) }) },
          { label: "−", on: () => setView({ ...view, zoom: Math.max(view.zoom - 0.6, 6) }) },
          { label: "RESET", on: () => setView(VIEW) },
        ].map((b) => (
          <button
            key={b.label}
            onClick={b.on}
            className="mono text-[11px] text-[var(--fg-dim)] hover:text-[var(--fg)] px-2 py-0.5"
          >
            {b.label}
          </button>
        ))}
      </div>
      <div className="absolute right-3 bottom-3 panel px-2.5 py-1.5 mono text-[10px] text-[var(--fg-faint)]">
        BASEMAP CARTO • DECK.GL 9 • MAPLIBRE 5
      </div>
    </>
  );
}