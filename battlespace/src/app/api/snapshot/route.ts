import { NextResponse } from "next/server";
import { world } from "@/lib/world";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(world().snapshot());
}
