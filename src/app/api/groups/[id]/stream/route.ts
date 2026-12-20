import { requireGroupMember } from '@/src/lib/server/sessionGuard';
import { subscribeToGroupEvents } from '@/src/lib/server/events';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const authResult = await requireGroupMember(req, id);
  if (!authResult.ok) return authResult.response;

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          // Stream closed
        }
      };

      send(`event: connected\ndata: ${JSON.stringify({ groupId: id, ts: Date.now() })}\n\n`);

      const unsubscribe = subscribeToGroupEvents(id, (event) => {
        send(`event: update\ndata: ${JSON.stringify(event)}\n\n`);
      });

      heartbeat = setInterval(() => {
        send(`: heartbeat ${Date.now()}\n\n`);
      }, 25_000);

      const closeStream = () => {
        if (heartbeat) {
          clearInterval(heartbeat);
          heartbeat = null;
        }
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      };

      cleanup = closeStream;
      req.signal.addEventListener('abort', closeStream, { once: true });
    },
    cancel() {
      if (cleanup) {
        cleanup();
        cleanup = null;
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
