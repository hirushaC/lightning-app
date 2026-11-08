import { configWarnings, loadConfig } from './config';
import { buildApp } from './app';
import { createDb } from './db/client';
import { runMigrations } from './db/migrate';
import { createMailer } from './auth/mailer';
import { ensureJwtSecret } from './secrets';
import { purgeOldLocations } from './services/privacy';
import { RealtimeHub } from './services/realtime';
import { createGoogleSheetsGateway } from './services/sheets/gateway';
import { SheetsWorker } from './services/sheets/worker';

async function main() {
  const config = loadConfig();
  if (process.env.MIGRATE_ON_START !== 'false') await runMigrations(config.databaseUrl);

  const { db, pool } = createDb(config.databaseUrl);
  const resolved = await ensureJwtSecret(db, config);
  const sheets = config.googleServiceAccountJson ? createGoogleSheetsGateway(config.googleServiceAccountJson) : null;
  for (const w of configWarnings(config)) console.warn(`[config] ${w}`);
  const logs: string[] = [];
  const mailer = createMailer(config.smtpUrl, config.mailFrom, (m) => (app ? app.log.info(m) : logs.push(m)));
  if (config.env === 'production' && !config.smtpUrl && !config.allowConsoleMail) {
    throw new Error('SMTP_URL is required in production (or set ALLOW_CONSOLE_MAIL=true to log codes)');
  }

  let app: Awaited<ReturnType<typeof buildApp>> | undefined;
  const realtime = new RealtimeHub(config.databaseUrl, {
    error: (o, m) => app?.log.error(o, m),
    info: (m) => app?.log.info(m),
  });
  // Location retention: wipe old coordinates now and then once a day.
  const purge = () => purgeOldLocations(db, resolved.retentionDays).catch((err) => app?.log.error(err, 'location purge failed'));
  void purge();
  setInterval(purge, 24 * 3600_000).unref();

  app = await buildApp({ config: resolved, db, mailer, sheets, realtime });
  await realtime.start();

  const worker = new SheetsWorker(db, sheets, config.sheetsWorkerIntervalMs, app.log);
  if (config.sheetsWorkerEnabled) worker.start();
  if (!sheets) app.log.warn('GOOGLE_SERVICE_ACCOUNT_JSON not set: Google Sheets import/export is disabled');

  const shutdown = async () => {
    worker.stop();
    await app!.close();
    await realtime.stop();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  await app.listen({ port: config.port, host: config.host });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
