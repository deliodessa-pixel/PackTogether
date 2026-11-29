import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Palette } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';

export default function ForgotPasswordSheet() {
  const params = useLocalSearchParams<{ email?: string }>();
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState(params.email ?? '');
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = /.+@.+\..+/.test(email.trim());

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(email.trim());
      Presets.System.notificationSuccess();
      setSentTo(email.trim());
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(/network/i.test(msg) ? 'No connection. Check your internet and try again.' : 'We couldn’t send the email just now. Try again in a minute.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5">
        {sentTo ? (
          <>
            <View className="size-14 items-center justify-center rounded-full bg-sage">
              <Icon sf="envelope.open" ion="mail-open-outline" size={26} color={Palette.sageInk} />
            </View>
            <View className="gap-2">
              <Text className="font-serif text-[24px] text-foreground">Check your email</Text>
              <Text className="text-[15px] text-muted">
                If {sentTo} has an account with us, a reset link is on its way. Open it on this phone to choose a new password. It can take a minute, and it may land in spam.
              </Text>
            </View>
            <PaperButton label="Back to sign in" onPress={() => router.back()} />
            <PaperButton tone="sage" label="Send it again" onPress={send} busy={busy} />
          </>
        ) : (
          <>
            <View className="gap-2">
              <Text className="font-serif text-[24px] text-foreground">Forgot your password?</Text>
              <Text className="text-[15px] text-muted">Enter the email you signed up with and we’ll send you a link to choose a new one.</Text>
            </View>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="anna@example.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              autoFocus={!email}
              returnKeyType="send"
              onSubmitEditing={ready ? send : undefined}
            />
            <ErrorNote message={error} />
            <PaperButton label="Send reset link" icon={{ sf: 'paperplane', ion: 'paper-plane-outline' }} onPress={send} busy={busy} disabled={!ready} />
          </>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}
