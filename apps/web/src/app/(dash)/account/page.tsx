'use client';

import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useMe } from '@/lib/queries';
import { Button, Card, ErrorText, Field, Input } from '@/components/ui';

export default function AccountPage() {
  const me = useMe();
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(false);
    if (newPassword !== confirm) return setError('The new passwords do not match');
    try {
      await api('/auth/password', { method: 'POST', body: { currentPassword, newPassword } });
      setDone(true);
      setCurrent('');
      setNew('');
      setConfirm('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-10">
      <div>
        <h1 className="display text-[clamp(48px,12vw,96px)]">account</h1>
        <p className="keep-case mt-3 text-sm tracking-[0.06em] text-dim">{me.data?.email}</p>
      </div>
      <Card title="change password">
        <form onSubmit={submit} className="space-y-5">
          <Field label="current password">
            <Input type="password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrent(e.target.value)} />
          </Field>
          <Field label="new password" hint="At least 12 characters. Other signed-in sessions will be signed out.">
            <Input type="password" autoComplete="new-password" required minLength={12} value={newPassword} onChange={(e) => setNew(e.target.value)} />
          </Field>
          <Field label="confirm new password">
            <Input type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <ErrorText>{error}</ErrorText>
          {done && <p className="notice">password changed.</p>}
          <Button type="submit" variant="solid">change password</Button>
        </form>
      </Card>
    </div>
  );
}
