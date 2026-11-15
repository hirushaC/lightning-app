'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { IMPORT_MAX_ROWS, type ImportResultDto, type OrganizerImportInput } from '@lightning/shared';
import { api, errorMessage } from '@/lib/api';
import { EMAIL_RE } from '@/lib/csv';
import { CsvImport, type ImportField } from '@/components/csv-import';
import { useMe } from '@/lib/queries';
import { Badge, Button, Card, ErrorText, Field, Input, Select } from '@/components/ui';

type OrganiserImportRow = OrganizerImportInput['rows'][number];

const ORGANISER_FIELDS: ImportField[] = [
  { key: 'email', label: 'email', required: true, guess: /e ?mail/ },
  { key: 'name', label: 'name', guess: /name/ },
  { key: 'role', label: 'role', guess: /role|access|admin|type/ },
];

function buildOrganiser(v: Record<string, string>): { ok: OrganiserImportRow } | { error: string } {
  const email = v.email!.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: email ? `"${email}" is not an email address` : 'no email' };
  const r = v.role!.trim().toLowerCase();
  // Anything that says admin is an admin; everything else, including blank, is an organiser.
  const role = /admin|owner|everything/.test(r) ? 'admin' : 'organizer';
  return { ok: { email, name: v.name!.trim() || null, role } };
}

const ORGANISER_TEMPLATE = {
  name: 'lightning-organisers.csv',
  rows: [
    ['email', 'name', 'role'],
    ['marshal@example.com', 'Nimal Silva', 'organiser'],
    ['co-founder@example.com', 'Dilani Perera', 'admin'],
  ],
};

interface OrganiserRow {
  id: string;
  email: string;
  name: string | null;
  role: 'organizer' | 'admin';
  hasPassword: boolean;
  createdAt: string;
}

export default function OrganisersPage() {
  const qc = useQueryClient();
  const me = useMe();
  const isAdmin = me.data?.role === 'admin';
  const list = useQuery({
    queryKey: ['organisers'],
    queryFn: () => api<{ organizers: OrganiserRow[] }>('/admin/organizers').then((r) => r.organizers),
    enabled: isAdmin,
  });
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'organizer' | 'admin'>('organizer');
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ['organisers'] });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (me.data && !isAdmin) {
    return (
      <div className="space-y-6 py-10 text-center">
        <p className="notice">only admins can manage organisers.</p>
        <Link href="/events" className="btn">
          back to events
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <div>
        <Link href="/events" className="btn btn-ghost -ml-2">
          ← events
        </Link>
        <h1 className="display mt-3 text-[clamp(40px,9vw,96px)]">organisers</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed tracking-[0.04em] text-dim">
          people you add here can sign in with the google account for their email. admins see every event. organisers see the
          events they are added to, from that event&apos;s settings.
        </p>
      </div>

      <Card title="add an organiser">
        <form
          className="grid gap-x-8 gap-y-6 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api('/admin/organizers', { method: 'POST', body: { email, name: name || null, role } });
              setEmail('');
              setName('');
            });
          }}
        >
          <Field label="google email">
            <Input required type="email" className="keep-case" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="name (optional)">
            <Input className="keep-case" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="can">
            <Select value={role} onChange={(e) => setRole(e.target.value as 'organizer' | 'admin')}>
              <option value="organizer">run their events</option>
              <option value="admin">do everything</option>
            </Select>
          </Field>
          <div className="sm:col-span-3">
            <Button type="submit" variant="solid">
              add organiser
            </Button>
          </div>
        </form>
      </Card>

      <Card title="import from a csv">
        <CsvImport
          fields={ORGANISER_FIELDS}
          build={buildOrganiser}
          noun="organiser"
          maxRows={Math.min(500, IMPORT_MAX_ROWS)}
          template={ORGANISER_TEMPLATE}
          onImport={async (rows) => {
            const r = await api<ImportResultDto>('/admin/organizers/import', { method: 'POST', body: { rows } });
            await qc.invalidateQueries({ queryKey: ['organisers'] });
            return r;
          }}
        />
        <p className="mt-5 text-sm leading-relaxed text-dim">
          role can be &quot;organiser&quot; or &quot;admin&quot;; blank means organiser. existing admins are never downgraded.
          runners on the list get dashboard access.
        </p>
      </Card>

      <ErrorText>{error}</ErrorText>

      <h2 className="heading text-sm">{list.data?.length ?? 0} people with dashboard access</h2>
      <ul className="rows">
        {list.data?.map((o) => (
          <li key={o.id} className="flex flex-col gap-3 px-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <span className="keep-case block break-words text-[19px] font-medium tracking-[0.04em]">{o.name ?? o.email}</span>
              {o.name && <span className="keep-case block break-words text-sm tracking-[0.04em] text-dim">{o.email}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Badge on={o.role === 'admin'}>{o.role === 'admin' ? 'admin' : 'organiser'}</Badge>
              {o.hasPassword && <Badge>has a password</Badge>}
              {o.id !== me.data?.id && (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => run(() => api(`/admin/organizers/${o.id}`, { method: 'PATCH', body: { role: o.role === 'admin' ? 'organizer' : 'admin' } }))}
                  >
                    {o.role === 'admin' ? 'make organiser' : 'make admin'}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => confirm(`Remove dashboard access for ${o.email}?`) && run(() => api(`/admin/organizers/${o.id}`, { method: 'DELETE' }))}
                  >
                    remove
                  </Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
