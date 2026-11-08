import { after } from 'next/server';
import { attachDatabasePool } from '@vercel/functions';
import { getRuntime, handleApiRequest } from '@lightning/api';

// The whole backend (apps/api) runs inside this route when the dashboard is deployed on its own.
// Set API_URL instead to proxy to a separately hosted API (see next.config.ts).
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

let attached = false;
async function handler(req: Request) {
  if (!attached) {
    attachDatabasePool((await getRuntime()).pool);
    attached = true;
  }
  return handleApiRequest(req, { waitUntil: (task) => after(() => task.catch((err) => console.error('background task failed', err))) });
}

export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE, handler as HEAD, handler as OPTIONS };
