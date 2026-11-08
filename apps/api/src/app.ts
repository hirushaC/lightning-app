import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import { buildContext, type AppDeps } from './context';
import { auditLog } from './db/schema';
import { AppError } from './errors';
import { authenticate } from './http/auth';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { bootstrapRoutes } from './routes/bootstrap';
import { eventRoutes } from './routes/events';
import { privacyRoutes } from './routes/privacy';
import { participantRoutes } from './routes/participants';
import { clanRoutes } from './routes/clans';
import { sheetRoutes } from './routes/sheets';
import { meRoutes } from './routes/me';
import { streamRoutes } from './routes/stream';

const GENERIC_ERRORS: Record<number, { code: string; message: string }> = {
  400: { code: 'bad_request', message: 'The request could not be understood.' },
  401: { code: 'unauthorized', message: 'Authentication required.' },
  403: { code: 'forbidden', message: 'You do not have access to this resource.' },
  404: { code: 'not_found', message: 'Not found.' },
  413: { code: 'payload_too_large', message: 'The request is too large.' },
  415: { code: 'unsupported_media_type', message: 'Unsupported content type.' },
  429: { code: 'too_many_requests', message: 'Too many requests. Please wait a moment and try again.' },
};

export async function buildApp(deps: AppDeps, opts: { logger?: boolean } = {}): Promise<FastifyInstance> {
  const ctx = buildContext(deps);
  const app = Fastify({
    logger: opts.logger ?? deps.config.env !== 'test',
    trustProxy: deps.config.trustProxy,
    bodyLimit: 256 * 1024,
  });

  await app.register(cookie);

  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req) => {
    req.user = await authenticate(ctx, req);
  });

  // Activity log: every successful organiser change, recorded before the response is sent.
  const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
  app.addHook('onSend', async (req, reply, payload) => {
    const u = req.user;
    const pattern = req.routeOptions?.url ?? '';
    if (!u || (u.role !== 'organizer' && u.role !== 'admin') || !MUTATING.has(req.method) || reply.statusCode >= 400) return payload;
    if (!pattern.startsWith('/api/v1/events') && !pattern.startsWith('/api/v1/admin')) return payload;
    const params = (req.params ?? {}) as Record<string, string | undefined>;
    try {
      await ctx.db.insert(auditLog).values({
        eventId: params.eventId && /^[0-9a-f-]{36}$/i.test(params.eventId) ? params.eventId : null,
        actorUserId: u.id,
        actorEmail: u.email,
        action: `${req.method} ${pattern.replace('/api/v1', '')}`,
        targetId: params.participantId ?? params.clanId ?? params.userId ?? null,
      });
    } catch (err) {
      req.log.error(err, 'audit log write failed');
    }
    return payload;
  });

  app.setErrorHandler((err: Error, req, reply) => {
    if (err instanceof AppError) {
      return reply.status(err.statusCode).send({ error: { code: err.code, message: err.message, details: err.details } });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) {
      // Framework errors (bad JSON, oversized body, unsupported type) never echo internal text.
      const known = GENERIC_ERRORS[status] ?? GENERIC_ERRORS[400]!;
      return reply.status(status).send({ error: known });
    }
    req.log.error(err);
    return reply.status(500).send({ error: { code: 'internal', message: 'Internal server error' } });
  });

  app.setNotFoundHandler((_req, reply) => reply.status(404).send({ error: GENERIC_ERRORS[404] }));

  app.get('/healthz', async () => ({ ok: true }));

  await app.register(
    async (api) => {
      await authRoutes(api, ctx);
      await adminRoutes(api, ctx);
      await bootstrapRoutes(api, ctx);
      await eventRoutes(api, ctx);
      await participantRoutes(api, ctx);
      await clanRoutes(api, ctx);
      await sheetRoutes(api, ctx);
      await meRoutes(api, ctx);
      await privacyRoutes(api, ctx);
      await streamRoutes(api, ctx);
    },
    { prefix: '/api/v1' },
  );

  return app;
}
