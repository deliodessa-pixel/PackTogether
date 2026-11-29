import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';
import { pendingInvite, useSharedStore } from '@/features/shared/store';
import { SECTION_INFO, type InvitePreview } from '@/features/shared/types';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';

const tidy = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12).replace(/(.{4})(?=.)/g, '$1-');

export default function CompanionScreen() {
  const params = useLocalSearchParams<{ code?: string }>();
  const { user } = useAuth();
  const mine = useSharedStore((s) => s.mine);
  const loadMine = useSharedStore((s) => s.loadMine);
  const preview = useSharedStore((s) => s.preview);
  const accept = useSharedStore((s) => s.accept);
  const [code, setCode] = useState(tidy(params.code ?? ''));
  const [name, setName] = useState(user?.name ?? '');
  const [found, setFound] = useState<InvitePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const look = async (c = code) => {
    setBusy(true);
    setError(null);
    try {
      setFound(await preview(c));
    } catch (e) {
      setFound(null);
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    pendingInvite.clear();
    loadMine();
    if (tidy(params.code ?? '').length === 14) look(tidy(params.code ?? ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const v = await accept(code, name.trim());
      Presets.System.notificationSuccess();
      router.replace({ pathname: '/shared/[id]', params: { id: v.trip.id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} contentContainerClassName="px-5 pt-safe-offset-2 pb-safe-offset-6 gap-5" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityLabel="Back" hitSlop={8} className="size-9 items-center justify-center rounded-full bg-surface-secondary">
            <Icon sf="chevron.left" ion="chevron-back" size={16} color={Palette.ink} />
          </Pressable>
          <Text className="flex-1 font-serif text-[24px] text-foreground">Join a shared trip</Text>
        </View>
        <Text className="text-[14px] text-muted">
          Another family invited you to plan the parts of a trip you’re doing together. You’ll see only what they share. Your own family and lists stay separate.
        </Text>

        {!found ? (
          <>
            <Field
              label="Invite code"
              value={code}
              onChangeText={(t) => { setCode(tidy(t)); setError(null); }}
              placeholder="ABCD-EFGH-JKMN"
              autoCapitalize="characters"
              autoCorrect={false}
              style={{ writingDirection: 'ltr' }}
            />
            <ErrorNote message={error} />
            <PaperButton label="Find the trip" onPress={() => look()} busy={busy} disabled={code.length !== 14} />
          </>
        ) : (
          <>
            <Panel tone="sage" className="gap-2">
              <Text className="font-serif text-[19px] text-sage-ink">{found.trip.name}</Text>
              <Text className="text-[13px] text-sage-ink">Shared by {found.host}{found.group ? ` with ${found.group}` : ''}</Text>
              {found.sections.map((s) => (
                <View key={s} className="flex-row items-center gap-2">
                  <Icon sf={SECTION_INFO[s].sf} ion={SECTION_INFO[s].ion} size={15} color={Palette.sageInk} />
                  <Text className="text-[14px] text-sage-ink">{SECTION_INFO[s].label}</Text>
                </View>
              ))}
              <Text className="text-[12px] text-sage-ink">{found.permission === 'edit' ? 'You’ll be able to view and edit these.' : 'You’ll be able to view these.'}</Text>
            </Panel>
            {found.full ? (
              <ErrorNote message="This invite has been used by everyone it was meant for. Ask for a new one." />
            ) : (
              <>
                <Field label="Your name, as they’ll see it" value={name} onChangeText={setName} placeholder="Dana" />
                <ErrorNote message={error} />
                <PaperButton label="Join shared trip" onPress={join} busy={busy} disabled={!name.trim()} />
              </>
            )}
            <Pressable onPress={() => { setFound(null); setError(null); }} className="self-center py-1">
              <Text className="text-[13px] text-muted">Use a different code</Text>
            </Pressable>
          </>
        )}

        {mine.length ? (
          <View className="gap-2">
            <Text className="text-[13px] font-medium text-muted">Trips shared with you</Text>
            <Panel className="py-1">
              {mine.map((t, i) => (
                <Pressable
                  key={t.tripId}
                  onPress={() => router.push({ pathname: '/shared/[id]', params: { id: t.tripId } })}
                  className={`flex-row items-center gap-3 py-3 ${i ? 'border-t border-separator' : ''}`}>
                  <Icon sf="person.2" ion="people-outline" size={18} color={Palette.dustyInk} />
                  <View className="flex-1">
                    <Text className="text-[15px] text-foreground">{t.name}</Text>
                    <Text className="text-xs text-muted">Shared by {t.host}</Text>
                  </View>
                  <Icon sf="chevron.right" ion="chevron-forward" size={13} color={Palette.muted} />
                </Pressable>
              ))}
            </Panel>
          </View>
        ) : null}
      </KeyboardAwareScrollView>
    </View>
  );
}
