import type pg from 'pg';

export type SslMode = 'disable' | 'require' | 'verify-full';

export interface ConnectionOptions {
  /** Defaults to DATABASE_SSL, or verify-full when DATABASE_SSL_CA is set, otherwise disable. */
  ssl?: SslMode;
  /** PEM (or base64 of a PEM) of the server's CA, e.g. Supabase's "prod-ca-2021.crt". */
  ca?: string | null;
  max?: number;
}

const SSL_PARAMS = ['sslmode', 'ssl', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat'];

function decodeCa(raw: string) {
  return raw.includes('BEGIN CERTIFICATE') ? raw : Buffer.from(raw, 'base64').toString('utf8');
}

/**
 * Builds a node-postgres config. TLS settings are taken from options/env rather than the URL,
 * because pg lets URL parameters override the `ssl` object, and its handling of sslmode values
 * differs from libpq. Hosted Postgres such as Supabase should use verify-full with the provider CA.
 */
export function pgConfig(databaseUrl: string, opts: ConnectionOptions = {}, env: NodeJS.ProcessEnv = process.env): pg.PoolConfig {
  const url = new URL(databaseUrl);
  for (const p of SSL_PARAMS) url.searchParams.delete(p);
  const caRaw = opts.ca ?? env.DATABASE_SSL_CA ?? null;
  const mode = (opts.ssl ?? (env.DATABASE_SSL as SslMode | undefined) ?? (caRaw ? 'verify-full' : 'disable')) as SslMode;

  let ssl: pg.PoolConfig['ssl'] = false;
  if (mode === 'require') ssl = { rejectUnauthorized: false };
  if (mode === 'verify-full') ssl = { rejectUnauthorized: true, ...(caRaw ? { ca: decodeCa(caRaw) } : {}) };
  if (!['disable', 'require', 'verify-full'].includes(mode)) throw new Error(`Unsupported DATABASE_SSL value: ${mode}`);

  return { connectionString: url.toString(), ssl, max: opts.max };
}
