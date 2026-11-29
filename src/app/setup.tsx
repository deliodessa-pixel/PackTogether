import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Image } from '@/components/image';
import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Segmented } from '@/components/segmented';
import { Palette } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';
import { useSharedStore } from '@/features/shared/store';
import { BrandLockup } from '@/features/trip/components/brand-header';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { useTripStore } from '@/features/trip/store/trip-store';

const logo = require('@/assets/images/logo-suitcase.jpg');

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export default function SetupScreen() {
  const { user, signOut } = useAuth();
  const createTrip = useTripStore((s) => s.createTrip);
  const joinTrip = useTripStore((s) => s.joinTrip);
  const myName = user?.name?.trim() || user?.email?.split('@')[0] || 'Me';

  const [mode, setMode] = useState<'new' | 'join'>('new');
  const [name, setName] = useState('Prague & Windsor');
  const [start, setStart] = useState('2026-12-03');
  const [end, setEnd] = useState('2026-12-11');
  const [others, setOthers] = useState('Dima, Olivia, Dominic');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shared = useSharedStore((s) => s.mine);
  const loadShared = useSharedStore((s) => s.loadMine);
  useEffect(() => {
    loadShared();
  }, [loadShared]);

  const submit = async () => {
    setError(null);
    if (mode === 'new' && (!isDate(start) || !isDate(end))) {
      setError('Write the dates like 2026-12-03.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'new') {
        const companions = others.split(',').map((s) => s.trim()).filter(Boolean);
        await createTrip({ name: name.trim() || 'Our trip', startDate: start, endDate: end, displayName: myName, travelers: [myName, ...companions] });
      } else if (code.replace(/[^A-Za-z0-9]/g, '').length === 12) {
        // A travel-companion invite, not a family code.
        router.push({ pathname: '/companion', params: { code } });
      } else {
        await joinTrip(code.trim(), myName);
      }
    } catch (e) {
      setError(e instanceof Error && e.message.includes(' ') && !e.message.startsWith('API error') ? e.message : 'Could not reach the trip. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pt-safe-offset-6 pb-safe-offset-4 gap-6">
        <View className="items-center">
          <BrandLockup />
        </View>
        <View className="gap-1">
          <Text className="font-serif text-[28px] text-foreground">Hi {myName}, where are you off to?</Text>
          <Text className="text-[15px] text-muted">Start your family’s trip, or join one with the code someone shared with you.</Text>
        </View>
        <Segmented values={['new', 'join'] as const} labels={['Start a trip', 'Join with a code']} value={mode} onChange={(m) => { setMode(m); setError(null); }} />

        {mode === 'new' ? (
          <Panel className="gap-3">
            <Field label="Trip name" value={name} onChangeText={setName} />
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Field label="First day" value={start} onChangeText={setStart} placeholder="2026-12-03" keyboardType="numbers-and-punctuation" />
              </View>
              <View className="flex-1">
                <Field label="Last day" value={end} onChangeText={setEnd} placeholder="2026-12-11" keyboardType="numbers-and-punctuation" />
              </View>
            </View>
            <Field label="Who else is packing?" value={others} onChangeText={setOthers} placeholder="Dima, Olivia, Dominic" />
            <Text className="text-xs text-muted">We start you off with a winter packing list for each person and your bookings, ready to tick off.</Text>
          </Panel>
        ) : (
          <Panel className="gap-3 items-center">
            <Image source={logo} className="size-16 rounded-2xl" contentFit="cover" />
            <View className="self-stretch">
              <Field label="Trip code" value={code} onChangeText={(t) => setCode(t.toUpperCase())} placeholder="PRG4K7" autoCapitalize="characters" autoCorrect={false} />
            </View>
            <Text className="text-xs text-muted text-center">Find it on the Family tab of whoever invited you.</Text>
          </Panel>
        )}

        <ErrorNote message={error} />
        <PaperButton label={mode === 'new' ? 'Start packing' : 'Join trip'} onPress={submit} busy={busy} disabled={mode === 'join' && code.trim().length < 4} />
        <Pressable onPress={() => router.push('/companion')} className="flex-row items-center gap-3 rounded-xl bg-dusty px-4 py-3" accessibilityRole="button">
          <Icon sf="person.2" ion="people-outline" size={18} color={Palette.dustyInk} />
          <View className="flex-1">
            <Text className="text-[14px] font-semibold text-dusty-ink">Invited as a travel companion?</Text>
            <Text className="text-xs text-dusty-ink">Join another family’s shared plan without joining their family.</Text>
          </View>
          <Icon sf="chevron.right" ion="chevron-forward" size={12} color={Palette.dustyInk} />
        </Pressable>

        {shared.length ? (
          <View className="gap-2">
            <Text className="text-[13px] font-medium text-muted">Trips shared with you</Text>
            <Panel className="py-1">
              {shared.map((t, i) => (
                <Pressable key={t.tripId} onPress={() => router.push({ pathname: '/shared/[id]', params: { id: t.tripId } })} className={`flex-row items-center gap-3 py-3 ${i ? 'border-t border-separator' : ''}`}>
                  <View className="flex-1">
                    <Text className="text-[15px] text-foreground">{t.name}</Text>
                    <Text className="text-xs text-muted">Shared by {t.host}</Text>
                  </View>
                  <Icon sf="chevron.right" ion="chevron-forward" size={12} color={Palette.muted} />
                </Pressable>
              ))}
            </Panel>
          </View>
        ) : null}

        <Text onPress={signOut} className="text-center text-sm text-muted">
          Not {myName}? Sign out
        </Text>
      </KeyboardAwareScrollView>
    </View>
  );
}
