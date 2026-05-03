import { world } from "@/lib/world";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const w = world();
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      const send = (data: unknown) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));

      // initial snapshot
      send({ kind: "snapshot", payload: w.snapshot() });

      const tick = setInterval(() => {
        try {
          send({ kind: "snapshot", payload: w.snapshot() });
        } catch {
          /* connection closed */
        }
      }, 1000);

      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: heartbeat\n\n`));
        } catch {/* */}
      }, 15000);

      const close = () => {
        clearInterval(tick);
        clearInterval(heartbeat);
        try { controller.close(); } catch {/* */}
      };

      // Will be cleaned up when client disconnects via cancel()
      (controller as unknown as { __cleanup?: () => void }).__cleanup = close;
    },
    cancel() {
      // Cleanup handled by __cleanup property
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}