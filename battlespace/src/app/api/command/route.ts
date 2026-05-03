import { NextResponse } from "next/server";
import { world } from "@/lib/world";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const cmd = String(body?.cmd ?? "");
  const w = world();

  switch (cmd) {
    case "investigate": {
      await w.investigate(body?.track_id);
      return NextResponse.json({ ok: true });
    }
    case "approve": {
      const ok = w.approveEngagement(body?.convoy, body?.operator ?? "operator");
      return NextResponse.json({ ok });
    }
    case "nl": {
      const reply = await w.nl(String(body?.text ?? ""));
      return NextResponse.json({ ok: true, reply });
    }
    default:
      return NextResponse.json({ ok: false, error: "unknown command" }, { status: 400 });
  }
}
