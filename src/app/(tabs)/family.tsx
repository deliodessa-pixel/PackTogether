import { useState } from 'react';
import { Alert, Platform, ScrollView, Share, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Segmented } from '@/components/segmented';
import { Palette } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';
import { TabHeader } from '@/features/trip/components/brand-header';
import { Avatar } from '@/features/trip/components/chips';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { StatusScrim } from '@/features/trip/components/status-scrim';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';
import { useTripStore } from '@/features/trip/store/trip-store';
import type { TravelerKind } from '@/features/trip/types';
import { isOnline, timeLabel, travelerIcon } from '@/features/trip/utils';
import { fadeIn, reflow } from '@/lib/motion';

const KINDS = ['adult', 'child', 'baby'] as const satisfies readonly TravelerKind[];

export default function FamilyScreen() {
  const data = useTrip();
  const { signOut, deleteAccount } = useAuth();
  const addTraveler = useTripStore((s) => s.addTraveler);
  const reset = useTripStore((s) => s.reset);
  const [showAll, setShowAll] = useState(false);
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<(typeof KINDS)[number]>('adult');
  const [adding, setAdding] = useState(false);
  const [deletePw, setDeletePw] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!data) return <View className="flex-1 bg-background" />;
  const { trip, me, members, travelers, activity } = data;
  const feed = showAll ? activity : activity.slice(0, 5);

  const invite = () =>
    Share.share({ message: `Pack with us for ${trip.name}! Install PackTogether, create an account and join with code ${trip.invite_code}.` });

  const doSignOut = async () => {
    await signOut();
    reset();
  };

  const runDelete = async (pw: string) => {
    setError(null);
    try {
      await deleteAccount(pw);
      reset();
    } catch {
      setError('That password didn’t work, so your account is still here.');
    }
  };

  const askDelete = () => {
    if (Platform.OS === 'ios') {
      Alert.prompt(
        'Delete your account?',
        'This removes your account and signs you out on every phone. Enter your password to confirm.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: (pw?: string) => pw && runDelete(pw) },
        ],
        'secure-text',
      );
    } else {
      setDeletePw('');
    }
  };

  const submitTraveler = async () => {
    if (!newName.trim()) return;
    setAdding(true);
    try {
      await addTraveler(newName.trim(), newKind);
      setNewName('');
    } finally {
      setAdding(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="px-5 pt-safe-offset-2 pb-safe-offset-22 gap-5" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <TabHeader />
        <View className="gap-1">
          <Text className="font-serif text-[28px] text-foreground">Family Collaboration</Text>
          <Text className="text-[15px] text-muted">Real-time updates on our trip</Text>
        </View>

        <Panel className="gap-4">
          <View className="flex-row flex-wrap gap-4">
            {members.map((m, i) => (
              <View key={m.userId} className="items-center gap-1 w-[84px]">
                <Avatar name={m.name} index={i} online={m.userId === me || isOnline(m.lastSeen)} size={52} />
                <Text className="text-[13px] text-foreground text-center" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  {m.name}{m.userId === me ? ' (You)' : ''}
                </Text>
              </View>
            ))}
          </View>
          <View className="flex-row items-center gap-3 rounded-xl border border-dashed border-border bg-field px-4 py-3">
            <View className="flex-1">
              <Text className="text-xs text-muted">Trip code</Text>
              <Text className="font-serif text-[22px] tracking-[3px] text-foreground" selectable>{trip.invite_code}</Text>
            </View>
            <PaperButton label="Invite" icon={{ sf: 'square.and.arrow.up', ion: 'share-outline' }} onPress={invite} className="px-5 py-2.5" />
          </View>
        </Panel>

        <View className="gap-2">
          <Text className="font-serif text-[20px] text-foreground">Who’s packing</Text>
          <Panel className="py-1">
            {travelers.map((t, n) => {
              const ic = travelerIcon(t.kind);
              const mine = data.items.filter((i) => i.traveler_id === t.id);
              const packed = mine.filter((i) => i.status === 'packed').length;
              return (
                <Animated.View key={t.id} layout={reflow} entering={fadeIn} className={n ? 'flex-row items-center gap-3 border-t border-separator py-3' : 'flex-row items-center gap-3 py-3'}>
                  <Icon sf={ic.sf} ion={ic.ion} size={20} color={Palette.sageInk} />
                  <Text className="flex-1 text-[15px] text-foreground">{t.name}</Text>
                  <Text className="text-[13px] text-muted" style={{ fontVariant: ['tabular-nums'] }}>{packed} / {mine.length} packed</Text>
                </Animated.View>
              );
            })}
            <View className="gap-3 border-t border-separator py-3">
              <Field label="Add a traveller" value={newName} onChangeText={setNewName} placeholder="Grandma" onSubmitEditing={submitTraveler} returnKeyType="done" />
              <Segmented values={KINDS} labels={['Adult', 'Child', 'Baby']} value={newKind} onChange={setNewKind} />
              <PaperButton tone="sage" label="Add with a starter list" busy={adding} disabled={!newName.trim()} onPress={submitTraveler} />
            </View>
          </Panel>
        </View>

        <View className="gap-2">
          <View className="flex-row items-baseline justify-between">
            <Text className="font-serif text-[20px] text-foreground">Recent Activity</Text>
            <Text className="text-[13px] text-muted">Today</Text>
          </View>
          <Panel className="py-1">
            {feed.length === 0 ? (
              <Text className="py-5 text-center text-[14px] text-muted">When anyone packs or buys something, it shows up here.</Text>
            ) : (
              feed.map((a, n) => (
                <Animated.View key={a.id} layout={reflow} entering={fadeIn} className={n ? 'flex-row items-center gap-3 border-t border-separator py-3' : 'flex-row items-center gap-3 py-3'}>
                  <View className={a.kind === 'edit' ? 'size-8 items-center justify-center rounded-full bg-peach' : 'size-8 items-center justify-center rounded-full bg-sage'}>
                    <Icon
                      sf={a.kind === 'edit' ? 'pencil' : a.kind === 'buy' ? 'cart' : 'checkmark'}
                      ion={a.kind === 'edit' ? 'pencil' : a.kind === 'buy' ? 'cart-outline' : 'checkmark'}
                      size={14}
                      color={a.kind === 'edit' ? Palette.peachInk : Palette.sageInk}
                    />
                  </View>
                  <Text className="flex-1 text-[14px] text-foreground" numberOfLines={2}>
                    <Text className="font-semibold">{a.actor}</Text> {a.verb} <Text className="font-semibold">{a.subject}</Text>
                  </Text>
                  <Text className="text-xs text-muted">{timeLabel(a.created_at)}</Text>
                </Animated.View>
              ))
            )}
            {activity.length > 5 ? (
              <Pressable onPress={() => setShowAll((s) => !s)} className="items-center border-t border-separator py-3">
                <Text className="text-[14px] font-medium text-sage-ink">{showAll ? 'Show less' : 'View all activity'}</Text>
              </Pressable>
            ) : null}
          </Panel>
        </View>

        <View className="gap-2">
          <Text className="font-serif text-[20px] text-foreground">Account</Text>
          <Panel className="gap-3">
            <PaperButton tone="sage" label="Sign out" icon={{ sf: 'rectangle.portrait.and.arrow.right', ion: 'log-out-outline' }} onPress={doSignOut} />
            {deletePw !== null ? (
              <View className="gap-3">
                <Field label="Password to confirm" value={deletePw} onChangeText={setDeletePw} secureTextEntry />
                <View className="flex-row gap-2">
                  <PaperButton tone="sage" label="Cancel" onPress={() => setDeletePw(null)} className="flex-1" />
                  <Pressable onPress={() => deletePw && runDelete(deletePw)} className="flex-1 items-center justify-center rounded-full py-3.5" style={{ backgroundColor: Palette.alert }}>
                    <Text className="text-base font-semibold text-white">Delete</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable onPress={askDelete} className="items-center py-2">
                <Text className="text-[14px] font-medium" style={{ color: Palette.alert }}>Delete account</Text>
              </Pressable>
            )}
            <ErrorNote message={error} />
          </Panel>
        </View>
      </ScrollView>
      <StatusScrim />
    </View>
  );
}
