import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { ApiError, type AuthTokensDto } from '@lightning/shared';
import { api, saveSession } from '../session';
import { Bolt, Button, H1, Input, Label, P, brand, fonts } from '../ui';

export function LoginScreen() {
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
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: brand.bg }}>
      <Text style={{ textAlign: 'center', color: brand.fg, fontFamily: fonts.medium, fontSize: 20, letterSpacing: 5.6, marginTop: 12 }}>
        lightning
      </Text>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 28, gap: 22 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 28 }}>
          <Bolt size={50} />
        </View>
        <View style={{ alignItems: 'center' }}>
          <H1 size={52}>{step === 'email' ? 'check in' : 'your code'}</H1>
        </View>
        {step === 'email' ? (
          <>
            <P muted style={{ textAlign: 'center' }}>
              sign in with the email you registered with on the google form.
            </P>
            <Input
              placeholder="email"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              style={{ textTransform: 'none' }}
            />
            <View style={{ alignItems: 'center' }}>
              <Button title="enter" variant="secondary" onPress={requestCode} busy={busy} disabled={!email.includes('@')} />
            </View>
          </>
        ) : (
          <>
            <P muted style={{ textAlign: 'center' }}>
              enter the 6-digit code sent to {email}.
            </P>
            <Input
              placeholder="code"
              keyboardType="number-pad"
              maxLength={6}
              value={code}
              onChangeText={setCode}
              autoComplete="one-time-code"
              style={{ fontSize: 28, letterSpacing: 10 }}
            />
            <Button title="sign in" onPress={verify} busy={busy} disabled={code.length !== 6} />
            <Pressable onPress={() => (setStep('email'), setCode(''))} style={{ alignItems: 'center', padding: 8 }}>
              <Label>use a different email</Label>
            </Pressable>
          </>
        )}
        {message && <P style={{ textAlign: 'center', fontWeight: '500' }}>{message}</P>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
