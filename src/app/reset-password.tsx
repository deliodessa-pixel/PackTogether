import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Palette } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';
import { BrandLockup } from '@/features/trip/components/brand-header';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';

/** Opened from the reset email: TikYarok's own link carries ?token=… (or ?error=… when it expired). */
export default function ResetPasswordScreen() {
  const { token, error: linkError } = useLocalSearchParams<{ token?: string; error?: string }>();
  const { user, resetPassword } = useAuth();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leave = () => router.replace(user ? '/' : '/sign-in');
  const badLink = !token || !!linkError;
  const mismatch = again.length > 0 && again !== password;
  const ready = password.length >= 8 && again === password;

  const save = async () => {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await resetPassword(token, password);
      Presets.System.notificationSuccess();
      setDone(true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(/token|expired|invalid/i.test(msg) ? 'This link has expired. Ask for a new one from the sign-in screen.' : 'We couldn’t change it just now. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pt-safe-offset-6 pb-safe-offset-4 gap-5">
        <View className="items-center">
          <BrandLockup />
        </View>
        {done ? (
          <>
            <View className="size-14 items-center justify-center rounded-full bg-sage">
              <Icon sf="checkmark.seal.fill" ion="checkmark-done-circle" size={28} color={Palette.sageInk} />
            </View>
            <View className="gap-2">
              <Text className="font-serif text-[26px] text-foreground">Password changed</Text>
              <Text className="text-[15px] text-muted">{user ? 'Use the new one next time you sign in.' : 'Sign in with your new password and you’re back with the family list.'}</Text>
            </View>
            <PaperButton label={user ? 'Back to the trip' : 'Sign in'} onPress={leave} />
          </>
        ) : badLink ? (
          <>
            <View className="gap-2">
              <Text className="font-serif text-[26px] text-foreground">This link has expired</Text>
              <Text className="text-[15px] text-muted">Reset links work once and only for an hour. Ask for a fresh one from the sign-in screen.</Text>
            </View>
            <PaperButton label={user ? 'Back to the trip' : 'Back to sign in'} onPress={leave} />
          </>
        ) : (
          <>
            <View className="gap-2">
              <Text className="font-serif text-[26px] text-foreground">Choose a new password</Text>
              <Text className="text-[15px] text-muted">At least 8 characters. You’ll use it on every phone.</Text>
            </View>
            <View className="gap-3">
              <Field label="New password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry autoComplete="new-password" textContentType="newPassword" autoFocus />
              <Field label="Type it again" value={again} onChangeText={setAgain} placeholder="The same password" secureTextEntry autoComplete="new-password" textContentType="newPassword" onSubmitEditing={ready ? save : undefined} />
              {mismatch ? <Text className="text-[13px] text-peach-ink">The two passwords don’t match yet.</Text> : null}
            </View>
            <ErrorNote message={error} />
            <PaperButton label="Save new password" onPress={save} busy={busy} disabled={!ready} />
            <PaperButton tone="sage" label="Cancel" onPress={leave} />
          </>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}
