import type { FastifyInstance } from 'fastify';
import type { AppContext } from '../context';
import { AppError } from '../errors';
import { requireOrganizer } from '../http/auth';
import { requireEventAccess } from '../services/events';

/** Server-Sent Events feed for organizer dashboards. Messages are hints to refetch, not data. */
export async function streamRoutes(app: FastifyInstance, ctx: AppContext) {
  app.get<{ Params: { eventId: string } }>('/events/:eventId/stream', async (req, reply) => {
    const event = await requireEventAccess(ctx.db, requireOrganizer(req), req.params.eventId);
    if (!ctx.realtime) throw new AppError(503, 'realtime_unavailable', 'Live updates are disabled');

    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n\n');
    res.write(`event: ready\ndata: ${JSON.stringify({ eventId: event.id })}\n\n`);

    const unsubscribe = ctx.realtime.subscribe(event.id, (msg) => {
      res.write(`data: ${JSON.stringify(msg)}\n\n`);
    });
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.raw.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });
}
