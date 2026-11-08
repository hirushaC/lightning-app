import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { ApiError, type AuthTokensDto } from '@lightning/shared';
import { api, saveSession } from '../session';
import { Button, Card, H1, Input, P, useTheme } from '../ui';

export function LoginScreen() {
  const t = useTheme();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function requestCode() {
    setBusy(true);
    setMessage(null);
    try {
      const r = await api<{ message: string; devCode?: string }>('/auth/otp/request', { method: 'POST', body: { email } });
      setStep('code');
      setMessage(r.devCode ? `${r.message} (dev code: ${r.devCode})` : r.message);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Could not reach the server. Check your connection.');
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    setMessage(null);
    try {
      await saveSession(await api<AuthTokensDto>('/auth/otp/verify', { method: 'POST', body: { email, code } }));
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Could not reach the server.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20, gap: 16 }}>
        <H1>⚡ Lightning</H1>
        <P muted>Sign in with the email address you used to register on the Google Form.</P>
        <Card>
          {step === 'email' ? (
            <View style={{ gap: 12 }}>
              <Input
                placeholder="you@example.com"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
              <Button title="Send code" onPress={requestCode} busy={busy} disabled={!email.includes('@')} />
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <P>Enter the 6-digit code sent to {email}.</P>
              <Input placeholder="123456" keyboardType="number-pad" maxLength={6} value={code} onChangeText={setCode} autoComplete="one-time-code" />
              <Button title="Sign in" onPress={verify} busy={busy} disabled={code.length !== 6} />
              <Button title="Use a different email" variant="secondary" onPress={() => (setStep('email'), setCode(''))} />
            </View>
          )}
          {message && <P muted>{message}</P>}
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
