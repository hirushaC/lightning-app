import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal';

export const metadata: Metadata = { title: 'privacy · lightning' };

export default function PrivacyPage() {
  return (
    <LegalPage title="privacy">
      <p>
        Lightning checks runners in at events and sorts them into clans. This page explains what it stores and why. It is written for
        the people running events and the people attending them.
      </p>

      <h2>what we collect</h2>
      <ul>
        <li>The name, email address, phone number and form answers that were imported from the event&apos;s registration form.</li>
        <li>Your Google account email and name, if you sign in with Google. We do not receive your Google password or contacts.</li>
        <li>
          When you check in: your location at that moment, how accurate it was, the time, and what device type sent it. We only read your
          location when you tap check in, or when the phone app is allowed to watch for your arrival.
        </li>
        <li>Which clan you were placed in, and who changed it.</li>
      </ul>

      <h2>why</h2>
      <p>
        To confirm you are at the venue, to give you a clan, and to let the organisers see who has arrived. We do not sell your data or
        use it for advertising.
      </p>

      <h2>who can see it</h2>
      <p>
        The organisers of your event, and the administrators of this Lightning service. Organiser actions on an event are recorded in an
        activity log.
      </p>

      <h2>how long we keep it</h2>
      <ul>
        <li>Precise coordinates from check-in attempts are erased after 90 days. The time and result of the attempt stay.</li>
        <li>Organisers can delete an event&apos;s personal data once the event is closed. Names, emails and phone numbers are then anonymised.</li>
      </ul>

      <h2>your choices</h2>
      <ul>
        <li>You choose whether to share your location. You can instead ask an organiser to check you in by hand.</li>
        <li>After you sign in, the runner home page lets you download everything we hold about you, or delete your account and anonymise your registrations.</li>
        <li>To correct your details, ask the organiser of your event.</li>
      </ul>

      <h2>security</h2>
      <p>
        Connections are encrypted, sign-in sessions are short lived, and repeated wrong attempts are blocked. No service can promise
        perfect security, so please tell the organiser of your event if you think something is wrong.
      </p>

      <h2>contact</h2>
      <p>For questions about your data, contact the organiser of your event. They run the event and decide how long its data is kept.</p>
    </LegalPage>
  );
}
