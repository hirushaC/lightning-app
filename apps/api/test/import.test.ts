import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { participants, users } from '../src/db/schema';
import { addParticipant, bearer, createEvent, createHarness, createOrganizer, login, type Harness } from './helpers';

let h: Harness;
beforeEach(async () => {
  await h?.close();
  h = await createHarness();
});
afterAll(() => h?.close());

describe('CSV import of runners', () => {
  it('adds new emails, leaves registered ones alone and drops repeats in the file', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'kept@example.com', 'Original Name');
    const token = await login(h, org.email);

    const res = await h.app.inject({
      method: 'POST',
      url: `/api/v1/events/${event.id}/participants/import`,
      headers: bearer(token),
      payload: {
        rows: [
          { email: 'New@Example.com', fullName: 'New Runner', phone: '+94 77 123 4567', formData: { distance: '10k' } },
          { email: 'kept@example.com', fullName: 'Changed Name' },
          { email: 'new@example.com', fullName: 'Repeat Row' },
        ],
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ added: 1, existing: 1, duplicates: 1 });

    const rows = await h.db.select().from(participants).where(eq(participants.eventId, event.id));
    const added = rows.find((r) => r.email === 'new@example.com')!;
    expect(added.fullName).toBe('New Runner');
    expect(added.formData).toEqual({ distance: '10k' });
    expect(rows.find((r) => r.email === 'kept@example.com')!.fullName).toBe('Original Name');

    // Importing the same file again changes nothing.
    const again = await h.app.inject({
      method: 'POST',
      url: `/api/v1/events/${event.id}/participants/import`,
      headers: bearer(token),
      payload: { rows: [{ email: 'new@example.com', fullName: 'New Runner' }] },
    });
    expect(again.json()).toEqual({ added: 0, existing: 1, duplicates: 0 });
  });

  it('rejects invalid rows and hides the event from organisers of other events', async () => {
    const org = await createOrganizer(h);
    const other = await createOrganizer(h, 'other@example.com');
    const event = await createEvent(h, org.id);
    const token = await login(h, org.email);
    const bad = await h.app.inject({
      method: 'POST',
      url: `/api/v1/events/${event.id}/participants/import`,
      headers: bearer(token),
      payload: { rows: [{ email: 'not-an-email', fullName: 'X' }] },
    });
    expect(bad.statusCode).toBe(400);

    const outsider = await h.app.inject({
      method: 'POST',
      url: `/api/v1/events/${event.id}/participants/import`,
      headers: bearer(await login(h, other.email)),
      payload: { rows: [{ email: 'a@example.com', fullName: 'A' }] },
    });
    // 404, not 403, so organisers cannot probe for events they are not on.
    expect(outsider.statusCode).toBe(404);
  });
});

describe('CSV import of organisers', () => {
  it('lets only admins import, promotes runners and never downgrades an admin', async () => {
    const admin = await createOrganizer(h, 'admin@example.com', 'admin');
    const organiser = await createOrganizer(h, 'org@example.com');
    await h.db.insert(users).values({ email: 'runner@example.com', role: 'participant' });
    const payload = {
      rows: [
        { email: 'fresh@example.com', name: 'Fresh' },
        { email: 'runner@example.com', role: 'organizer' },
        { email: 'admin@example.com', role: 'organizer' },
        { email: 'boss@example.com', role: 'admin' },
      ],
    };

    const denied = await h.app.inject({ method: 'POST', url: '/api/v1/admin/organizers/import', headers: bearer(await login(h, organiser.email)), payload });
    expect(denied.statusCode).toBe(403);

    const res = await h.app.inject({ method: 'POST', url: '/api/v1/admin/organizers/import', headers: bearer(await login(h, admin.email)), payload });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ added: 2, existing: 2, duplicates: 0 });

    const roles = Object.fromEntries((await h.db.select({ email: users.email, role: users.role }).from(users)).map((u) => [u.email, u.role]));
    expect(roles).toMatchObject({
      'fresh@example.com': 'organizer',
      'runner@example.com': 'organizer',
      'admin@example.com': 'admin',
      'boss@example.com': 'admin',
    });
  });
});
