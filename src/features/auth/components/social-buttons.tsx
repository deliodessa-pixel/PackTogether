import Ionicons from '@expo/vector-icons/Ionicons';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';

import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';

function readSocialError(e: unknown, provider: 'Apple' | 'Google') {
  const msg = e instanceof Error ? e.message : String(e);
  if (/provider not found|not configured|PROVIDER_NOT_FOUND/i.test(msg)) return `Sign in with ${provider} isn’t switched on yet. Use your email for now.`;
  if (/cancel/i.test(msg)) return null;
  if (/network/i.test(msg)) return 'No connection. Check your internet and try again.';
  return `${provider} sign-in didn’t finish. Try again.`;
}

const HEIGHT = 52;

/** Apple first, then Google, the same size on every platform. */
export function SocialButtons({ onError }: { onError: (message: string | null) => void }) {
  const { signInWithApple, signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);

  const run = async (which: 'apple' | 'google') => {
    onError(null);
    setBusy(which);
    try {
      await (which === 'apple' ? signInWithApple() : signInWithGoogle());
    } catch (e) {
      onError(readSocialError(e, which === 'apple' ? 'Apple' : 'Google'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View className="gap-3">
      {Platform.OS === 'ios' ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={HEIGHT / 2}
          style={{ height: HEIGHT, width: '100%', opacity: busy === 'apple' ? 0.6 : 1 }}
          onPress={() => !busy && run('apple')}
        />
      ) : (
        <Pressable
          onPress={() => !busy && run('apple')}
          accessibilityRole="button"
          accessibilityLabel="Continue with Apple"
          style={{ height: HEIGHT }}
          className="flex-row items-center justify-center gap-2 rounded-full bg-black">
          {busy === 'apple' ? <ActivityIndicator color="#fff" /> : <Ionicons name="logo-apple" size={20} color="#fff" />}
          <Text className="text-base font-semibold text-white">Continue with Apple</Text>
        </Pressable>
      )}
      <Pressable
        onPress={() => !busy && run('google')}
        accessibilityRole="button"
        accessibilityLabel="Continue with Google"
        style={{ height: HEIGHT }}
        className="flex-row items-center justify-center gap-2 rounded-full border border-border bg-surface">
        {busy === 'google' ? <ActivityIndicator color={Palette.ink} /> : <Ionicons name="logo-google" size={18} color="#4285F4" />}
        <Text className="text-base font-semibold text-foreground">Continue with Google</Text>
      </Pressable>
    </View>
  );
}
