import { NextResponse } from "next/server";
import { getBridge } from "@/lib/gastown";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const b = getBridge();
  const available = b.available();
  const status = available ? b.status().stdout : "";
  const trail = available ? b.run(["trail", "--limit", "8"]).stdout : "";
  const convoys = available ? b.run(["convoy", "list"]).stdout : "";
  return NextResponse.json({
    available,
    hq: b.hq,
    edgeHq: b.edgeHq ?? null,
    status,
    trail,
    convoys,
  });
}
