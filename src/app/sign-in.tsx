import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Image } from '@/components/image';
import { Pressable } from '@/components/pressable';
import { Segmented } from '@/components/segmented';
import { useAuth } from '@/features/auth/auth-context';
import { SocialButtons } from '@/features/auth/components/social-buttons';
import { BRAND_SLOGAN, BRAND_SLOGAN_2, BrandLockup } from '@/features/trip/components/brand-header';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';

// DRAFT illustration awaiting the owner's approval; swap the file when the final art arrives.
const hero = require('@/assets/images/family-packing-draft.jpg');

function readAuthError(e: unknown, mode: 'in' | 'up') {
  const msg = e instanceof Error ? e.message : String(e);
  if (/exist/i.test(msg)) return 'That email already has an account. Switch to Sign in.';
  if (/invalid|password|credential/i.test(msg) && mode === 'in') return 'That email and password don’t match.';
  if (/password/i.test(msg)) return 'Use a password of at least 8 characters.';
  if (/network/i.test(msg)) return 'No connection. Check your internet and try again.';
  return msg || 'Something went wrong. Try again.';
}

/** The reason Google or Apple sign-in was refused, from the link back to the app. */
function readOAuthError(code?: string) {
  if (!code) return null;
  if (code === 'account_not_linked')
    return 'This email already has a TikYarok account. Sign in with your password this time. To use Google with it, reset your password once from “Forgot password” and Google will connect.';
  if (/access_denied|cancel/i.test(code)) return null;
  return 'Google sign-in didn’t finish. Try again.';
}

export default function SignInScreen() {
  const { signInWithEmail, signUpWithEmail } = useAuth();
  const { oauthError } = useLocalSearchParams<{ oauthError?: string }>();
  const [mode, setMode] = useState<'up' | 'in'>(oauthError === 'account_not_linked' ? 'in' : 'up');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(readOAuthError(oauthError));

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
      <KeyboardAwareScrollView bottomOffset={260} keyboardShouldPersistTaps="handled" contentContainerClassName="pb-safe-offset-4">
        <View className="pt-safe-offset-6 px-5 items-center gap-3">
          <BrandLockup />
          <Text className="font-serif text-[26px] leading-tight text-foreground text-center">{BRAND_SLOGAN}</Text>
        </View>
        <Image source={hero} className="w-full max-w-[560px] self-center aspect-[3/2]" contentFit="contain" accessibilityLabel="A family packing their bags together" />
        <View className="px-5 gap-5 w-full max-w-[560px] self-center">
          <Text className="font-serif-med text-[17px] text-sage-ink text-center">{BRAND_SLOGAN_2}</Text>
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
            {mode === 'in' ? (
              <Pressable
                onPress={() => router.push({ pathname: '/forgot-password', params: { email: email.trim() } })}
                accessibilityRole="link"
                hitSlop={8}
                className="self-end py-1">
                <Text className="text-[14px] font-medium text-sage-ink">Forgot password?</Text>
              </Pressable>
            ) : null}
          </View>
          <ErrorNote message={error} />
          <PaperButton label={mode === 'up' ? 'Create account' : 'Sign in'} onPress={submit} busy={busy} disabled={!ready} />
          <View className="flex-row items-center gap-3">
            <View className="h-px flex-1 bg-border" />
            <Text className="text-[13px] text-muted">or</Text>
            <View className="h-px flex-1 bg-border" />
          </View>
          <SocialButtons onError={setError} />
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}
