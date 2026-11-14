'use client';

import { useParams } from 'next/navigation';
import { VenueCode } from '@/components/venue-code';

/** The rotating check-in code on its own screen, sized for a tablet or laptop at the door. */
export default function DoorPage() {
  const { eventId } = useParams<{ eventId: string }>();
  return <VenueCode eventId={eventId} />;
}
