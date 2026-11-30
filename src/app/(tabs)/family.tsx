import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, ScrollView, Share, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';
import { useSharedStore } from '@/features/shared/store';
import { TabHeader } from '@/features/trip/components/brand-header';
import { Avatar } from '@/features/trip/components/chips';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { StatusScrim } from '@/features/trip/components/status-scrim';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';
import { useTripStore } from '@/features/trip/store/trip-store';
import { isOnline, isRTL, timeLabel, travelerIcon, travelerSummary } from '@/features/trip/utils';
import { fadeIn, reflow } from '@/lib/motion';

export default function FamilyScreen() {
  const data = useTrip();
  const { signOut, deleteAccount, hasPassword } = useAuth();
  const reset = useTripStore((s) => s.reset);
  const [showAll, setShowAll] = useState(false);
  const [deletePw, setDeletePw] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!data) return <View className="flex-1 bg-background" />;
  const { trip, me, members, travelers, activity } = data;
  const feed = showAll ? activity : activity.slice(0, 5);
  const meTraveler = travelers.find((t) => t.id === data.meTravelerId);
  // Still to do = not packed yet. Buying never counts as done.
  const open = data.items.filter((i) => !i.packed);
  const handling = travelers.map((t) => ({ t, left: open.filter((i) => i.responsible_id === t.id) }));
  const unassigned = open.filter((i) => !i.responsible_id);
  const showHandler = (id: string) => router.navigate({ pathname: '/packing', params: { handler: id, t: String(Date.now()) } });

  const invite = () =>
    Share.share({ message: `Pack with us for ${trip.name}! Install PackTogether, create an account and join with code ${trip.invite_code}.` });

  const doSignOut = async () => {
    await signOut();
    useSharedStore.getState().reset();
    reset();
  };

  const runDelete = async (pw?: string) => {
    setError(null);
    try {
      await deleteAccount(pw);
      useSharedStore.getState().reset();
      reset();
    } catch {
      setError(
        pw
          ? 'That password didn’t work, so your account is still here.'
          : 'For your safety, sign out and sign back in with Google or Apple, then delete the account right away.',
      );
    }
  };

  const askDelete = async () => {
    // Google and Apple accounts have no password to type; a plain confirm instead.
    if (!(await hasPassword().catch(() => true))) {
      Alert.alert('Delete your account?', 'This removes your account and signs you out on every phone.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => runDelete() },
      ]);
      return;
    }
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
          <Pressable onPress={() => router.push({ pathname: '/assign', params: { mode: 'me' } })} className="flex-row items-center gap-2 rounded-xl bg-dusty px-4 py-2.5">
            <Icon sf="person.crop.circle" ion="person-circle-outline" size={18} color={Palette.dustyInk} />
            <Text className="flex-1 text-[14px] text-dusty-ink">{meTraveler ? `You are ${meTraveler.name} on this trip` : 'Which family member are you?'}</Text>
            <Text className="text-[14px] font-semibold text-dusty-ink">{meTraveler ? 'Change' : 'Choose'}</Text>
          </Pressable>
          <View className="flex-row items-center gap-3 rounded-xl border border-dashed border-border bg-field px-4 py-3">
            <View className="flex-1">
              <Text className="text-xs text-muted">Trip code</Text>
              <Text className="font-serif text-[22px] tracking-[3px] text-foreground" selectable>{trip.invite_code}</Text>
            </View>
            <PaperButton label="Invite" icon={{ sf: 'square.and.arrow.up', ion: 'share-outline' }} onPress={invite} className="px-5 py-2.5" />
          </View>
        </Panel>

        <View className="gap-2">
          <Text className="font-serif text-[20px] text-foreground">Who’s handling what</Text>
          <Text className="-mt-1 text-[13px] text-muted">What each person still has to pack. Bought items stay here until they’re in a bag.</Text>
          <Panel className="py-1">
            {handling.map(({ t, left }, n) => (
              <Pressable key={t.id} onPress={() => showHandler(t.id)} accessibilityRole="button" accessibilityLabel={`${t.name}, ${left.length} still to pack`} className={n ? 'flex-row items-center gap-3 border-t border-separator py-3' : 'flex-row items-center gap-3 py-3'}>
                <View className="size-8 items-center justify-center rounded-full" style={{ backgroundColor: Palette.dusty }}>
                  <Text className="font-serif text-[14px]" style={{ color: Palette.white }}>{t.name.trim().charAt(0).toUpperCase()}</Text>
                </View>
                <View className="flex-1">
                  <Text className="text-[15px] text-foreground">{t.name}{t.id === data.meTravelerId ? ' (You)' : ''}</Text>
                  <Text className="text-xs text-muted" numberOfLines={1}>
                    {left.length ? left.slice(0, 3).map((i) => i.name).join(', ') + (left.length > 3 ? '…' : '') : 'Nothing left to pack'}
                  </Text>
                </View>
                <Text className="text-[14px] font-semibold" style={{ color: left.length ? Palette.dustyInk : Palette.muted, fontVariant: ['tabular-nums'] }}>{left.length}</Text>
                <Icon sf="chevron.right" ion="chevron-forward" size={12} color={Palette.muted} />
              </Pressable>
            ))}
            <Pressable onPress={() => showHandler('unassigned')} accessibilityRole="button" className="flex-row items-center gap-3 border-t border-separator py-3">
              <View className="size-8 items-center justify-center rounded-full border border-dashed" style={{ borderColor: Palette.dusty }}>
                <Icon sf="person.badge.plus" ion="person-add-outline" size={14} color={Palette.dustyInk} />
              </View>
              <View className="flex-1">
                <Text className="text-[15px] text-foreground">No one yet</Text>
                <Text className="text-xs text-muted">Tap the circle on any item to hand it to someone</Text>
              </View>
              <Text className="text-[14px] font-semibold text-muted" style={{ fontVariant: ['tabular-nums'] }}>{unassigned.length}</Text>
              <Icon sf="chevron.right" ion="chevron-forward" size={12} color={Palette.muted} />
            </Pressable>
          </Panel>
        </View>

        <View className="gap-2">
          <Text className="font-serif text-[20px] text-foreground">Who’s packing</Text>
          <Text className="-mt-1 text-[13px] text-muted">Tap someone to change their name, age or packing suggestions. Only your family sees this.</Text>
          <Panel className="py-1">
            {travelers.map((t, n) => {
              const ic = travelerIcon(t.kind);
              const mine = data.items.filter((i) => i.traveler_id === t.id);
              const packed = mine.filter((i) => i.packed).length;
              return (
                <Animated.View key={t.id} layout={reflow} entering={fadeIn} className={n ? 'border-t border-separator' : undefined}>
                  <Pressable onPress={() => router.push({ pathname: '/traveler', params: { id: t.id } })} accessibilityRole="button" accessibilityLabel={`Edit ${t.name}`} className="flex-row items-center gap-3 py-3">
                    <Icon sf={ic.sf} ion={ic.ion} size={20} color={Palette.sageInk} />
                    <View className="flex-1">
                      <Text className="text-[15px] text-foreground" style={isRTL(t.name) ? { writingDirection: 'rtl' } : undefined}>{t.name}{t.id === data.meTravelerId ? ' (You)' : ''}</Text>
                      <Text className="text-xs text-muted">{travelerSummary(t, trip.start_date)}</Text>
                    </View>
                    <Text className="text-[13px] text-muted" style={{ fontVariant: ['tabular-nums'] }}>{packed} / {mine.length} packed</Text>
                    <Icon sf="chevron.right" ion="chevron-forward" size={12} color={Palette.muted} />
                  </Pressable>
                </Animated.View>
              );
            })}
            <Pressable onPress={() => router.push('/traveler')} accessibilityRole="button" className="flex-row items-center gap-3 border-t border-separator py-3">
              <View className="size-8 items-center justify-center rounded-full bg-sage">
                <Icon sf="plus" ion="add" size={16} color={Palette.sageInk} />
              </View>
              <Text className="flex-1 text-[15px] font-medium text-sage-ink">Add a traveler</Text>
              <Icon sf="chevron.right" ion="chevron-forward" size={12} color={Palette.muted} />
            </Pressable>
          </Panel>
        </View>

        <View className="gap-2">
          <Text className="font-serif text-[20px] text-foreground">Travel Companions</Text>
          <Text className="-mt-1 text-[13px] text-muted">Plan with friends or another family. They see only what you share, never your packing lists or documents.</Text>
          <Panel className="py-1">
            {[
              { label: 'Shared plan', hint: 'Itinerary, group gear and food', sf: 'map', ion: 'map-outline', go: () => router.push({ pathname: '/shared/[id]', params: { id: trip.id } }) },
              { label: 'Share with Travel Companions', hint: 'Choose what to share and send an invite', sf: 'person.badge.plus', ion: 'person-add-outline', go: () => router.push('/share-trip') },
              { label: 'Manage sharing', hint: 'Who has access, invites, what they see', sf: 'slider.horizontal.3', ion: 'options-outline', go: () => router.push('/manage-sharing') },
              { label: 'Join another family’s trip', hint: 'Enter an invite code you received', sf: 'ticket', ion: 'ticket-outline', go: () => router.push('/companion') },
            ].map((r, n) => (
              <Pressable key={r.label} onPress={r.go} accessibilityRole="button" className={n ? 'flex-row items-center gap-3 border-t border-separator py-3' : 'flex-row items-center gap-3 py-3'}>
                <View className="size-8 items-center justify-center rounded-full bg-dusty">
                  <Icon sf={r.sf} ion={r.ion} size={15} color={Palette.dustyInk} />
                </View>
                <View className="flex-1">
                  <Text className="text-[15px] text-foreground">{r.label}</Text>
                  <Text className="text-xs text-muted" numberOfLines={1}>{r.hint}</Text>
                </View>
                <Icon sf="chevron.right" ion="chevron-forward" size={12} color={Palette.muted} />
              </Pressable>
            ))}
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
