import { useState } from 'react';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Image } from '@/components/image';
import { Segmented } from '@/components/segmented';
import { useAuth } from '@/features/auth/auth-context';
import { BrandLockup } from '@/features/trip/components/brand-header';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';

const hero = require('@/assets/images/hero-prague.jpg');

function readAuthError(e: unknown, mode: 'in' | 'up') {
  const msg = e instanceof Error ? e.message : String(e);
  if (/exist/i.test(msg)) return 'That email already has an account. Switch to Sign in.';
  if (/invalid|password|credential/i.test(msg) && mode === 'in') return 'That email and password don’t match.';
  if (/password/i.test(msg)) return 'Use a password of at least 8 characters.';
  if (/network/i.test(msg)) return 'No connection. Check your internet and try again.';
  return msg || 'Something went wrong. Try again.';
}

export default function SignInScreen() {
  const { signInWithEmail, signUpWithEmail } = useAuth();
  const [mode, setMode] = useState<'up' | 'in'>('up');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = email.includes('@') && password.length >= 8 && (mode === 'in' || name.trim().length > 0);

  // The root guard moves on to setup or the tabs as soon as `user` is set.
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'up') await signUpWithEmail(email.trim(), password, name.trim());
      else await signInWithEmail(email.trim(), password);
    } catch (e) {
      setError(readAuthError(e, mode));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={110} keyboardShouldPersistTaps="handled" contentContainerClassName="pb-safe-offset-4">
        <View className="pt-safe-offset-6 items-center">
          <BrandLockup />
        </View>
        <Image source={hero} className="w-full aspect-[3/2] -mt-4" contentFit="cover" />
        <View className="px-5 gap-5 -mt-4">
          <View className="gap-1">
            <Text className="font-serif text-[28px] text-foreground">Pack together, from every phone</Text>
            <Text className="text-[15px] text-muted">One list for the whole family. Everyone sees who packed what, live.</Text>
          </View>
          <Segmented
            values={['up', 'in'] as const}
            labels={['Create account', 'Sign in']}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setError(null);
            }}
          />
          <View className="gap-3">
            {mode === 'up' ? <Field label="Your name" value={name} onChangeText={setName} placeholder="Anna" autoComplete="given-name" autoCorrect={false} textContentType="givenName" /> : null}
            <Field label="Email" value={email} onChangeText={setEmail} placeholder="anna@example.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
            <Field
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="At least 8 characters"
              secureTextEntry
              autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
              textContentType={mode === 'up' ? 'newPassword' : 'password'}
              onSubmitEditing={ready ? submit : undefined}
            />
          </View>
          <ErrorNote message={error} />
          <PaperButton label={mode === 'up' ? 'Create account' : 'Sign in'} onPress={submit} busy={busy} disabled={!ready} />
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}
