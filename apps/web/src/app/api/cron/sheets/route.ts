import { handleCron } from '@lightning/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export function GET(req: Request) {
  return handleCron(req);
}
