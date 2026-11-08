import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal';

export const metadata: Metadata = { title: 'terms · lightning' };

export default function TermsPage() {
  return (
    <LegalPage title="terms">
      <p>By using Lightning you agree to these terms. They are short on purpose.</p>

      <h2>using lightning</h2>
      <ul>
        <li>Check in only for yourself, and only when you are at the venue.</li>
        <li>Do not fake your location, share your sign-in, or try to get around the limits on sign-in attempts.</li>
        <li>Organisers must only use participant details to run the event.</li>
      </ul>

      <h2>checking in</h2>
      <p>
        Phone location is not exact, especially indoors. If check-in does not work, ask an organiser. Their decision on attendance is
        final. Check-ins that look unusual may be reviewed by organisers.
      </p>

      <h2>availability</h2>
      <p>The service is provided as is. We try to keep it running during events but cannot promise it will always be available.</p>

      <h2>your data</h2>
      <p>See the privacy page for what is stored, how long it is kept, and how to download or delete it.</p>

      <h2>changes</h2>
      <p>We may update these terms. Continuing to use Lightning after a change means you accept it.</p>
    </LegalPage>
  );
}
