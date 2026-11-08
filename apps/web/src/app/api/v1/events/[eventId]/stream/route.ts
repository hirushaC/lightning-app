import { handleLiveStream } from '@lightning/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// The stream closes itself shortly before this limit; EventSource reconnects automatically.
export const maxDuration = 300;

export async function GET(req: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  return handleLiveStream(req, eventId, 280_000);
}
