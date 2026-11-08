import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import { buildContext, type AppDeps } from './context';
import { AppError } from './errors';
import { authenticate } from './http/auth';
import { authRoutes } from './routes/auth';
import { bootstrapRoutes } from './routes/bootstrap';
import { eventRoutes } from './routes/events';
import { participantRoutes } from './routes/participants';
import { clanRoutes } from './routes/clans';
import { sheetRoutes } from './routes/sheets';
import { meRoutes } from './routes/me';
import { streamRoutes } from './routes/stream';

export async function buildApp(deps: AppDeps, opts: { logger?: boolean } = {}): Promise<FastifyInstance> {
  const ctx = buildContext(deps);
  const app = Fastify({
    logger: opts.logger ?? deps.config.env !== 'test',
    trustProxy: deps.config.trustProxy,
    bodyLimit: 256 * 1024,
  });

  await app.register(cookie);
  await app.register(rateLimit, { global: false });

  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req) => {
    req.user = await authenticate(ctx, req);
  });

  app.setErrorHandler((err: Error, req, reply) => {
    if (err instanceof AppError) {
      return reply.status(err.statusCode).send({ error: { code: err.code, message: err.message, details: err.details } });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) {
      const code = status === 429 ? 'too_many_requests' : ((err as { code?: string }).code ?? 'bad_request');
      return reply.status(status).send({ error: { code, message: err.message } });
    }
    req.log.error(err);
    return reply.status(500).send({ error: { code: 'internal', message: 'Internal server error' } });
  });

  app.get('/healthz', async () => ({ ok: true }));

  await app.register(
    async (api) => {
      await authRoutes(api, ctx);
      await bootstrapRoutes(api, ctx);
      await eventRoutes(api, ctx);
      await participantRoutes(api, ctx);
      await clanRoutes(api, ctx);
      await sheetRoutes(api, ctx);
      await meRoutes(api, ctx);
      await streamRoutes(api, ctx);
    },
    { prefix: '/api/v1' },
  );

  return app;
}
