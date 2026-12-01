import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Share, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Segmented } from '@/components/segmented';
import { Palette } from '@/constants/theme';
import { sharingCall } from '@/features/shared/store';
import { SECTION_INFO, SECTION_ORDER, type SharedSection, type SharePermission } from '@/features/shared/types';
import { Chip } from '@/features/trip/components/chips';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';

const PRIVATE = [
  { label: 'Private packing lists', sf: 'bag', ion: 'bag-outline' },
  { label: 'Personal shopping list', sf: 'cart', ion: 'cart-outline' },
  { label: 'Document wallet', sf: 'wallet.pass', ion: 'wallet-outline' },
];
const EXPIRY = [1, 7, 30] as const;
const USES = [1, 4, 10] as const;

function Check({ on, label, hint, sf, ion, onPress }: { on: boolean; label: string; hint: string; sf: string; ion: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} className="flex-row items-center gap-3 py-3">
      <Icon sf={on ? 'checkmark.square.fill' : 'square'} ion={on ? 'checkbox' : 'square-outline'} size={22} color={on ? Palette.forest : Palette.muted} />
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center gap-1.5">
          <Icon sf={sf} ion={ion} size={14} color={Palette.dustyInk} />
          <Text className="text-[15px] text-foreground">{label}</Text>
        </View>
        <Text className="text-xs text-muted">{hint}</Text>
      </View>
    </Pressable>
  );
}

export default function ShareTripScreen() {
  const data = useTrip();
  const tripId = data?.trip.id ?? '';
  const [canManage, setCanManage] = useState<boolean | null>(null);
  const [sections, setSections] = useState<SharedSection[]>([]);
  const [permission, setPermission] = useState<SharePermission>('edit');
  const [group, setGroup] = useState('');
  const [host, setHost] = useState('');
  const [days, setDays] = useState<(typeof EXPIRY)[number]>(7);
  const [uses, setUses] = useState<(typeof USES)[number]>(4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);

  useEffect(() => {
    if (!tripId) return;
    sharingCall(tripId, 'GET').then((s) => setCanManage(s.canManage)).catch(() => setCanManage(false));
  }, [tripId]);

  if (!data) return <View className="flex-1 bg-background" />;

  const toggle = (s: SharedSection) => setSections((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : SECTION_ORDER.filter((x) => x === s || cur.includes(x))));
  const link = code ? Linking.createURL('/companion', { queryParams: { code } }) : '';
  const message = code
    ? `Join our shared plan for “${data.trip.name}” on TikYarok. A trip is not a solo mission!\n\nOpen: ${link}\n\nOr enter this code in the app: ${code}\n\nYou'll see only what we share with you. Our private packing lists and documents stay private.`
    : '';

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await sharingCall(tripId, 'POST', '/invites', { sections, permission, label: group.trim(), hostLabel: host.trim(), expiresDays: days, maxUses: uses });
      setCode(r.code ?? null);
      Presets.System.notificationSuccess();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View className="flex-row items-center justify-between gap-3">
          <Text className="flex-1 font-serif text-[24px] text-foreground">Share with Travel Companions</Text>
          <Pressable onPress={() => router.back()} accessibilityLabel="Close" hitSlop={8} className="size-9 items-center justify-center rounded-full bg-surface-secondary">
            <Icon sf="xmark" ion="close" size={15} color={Palette.ink} />
          </Pressable>
        </View>
        <Text className="text-[14px] text-muted">
          Invite friends or another family to plan the parts you travel together. They never join your family, and they only see what you tick below.
        </Text>

        {canManage === false ? (
          <Panel tone="linen">
            <Text className="text-[14px] text-foreground">Only the person who created this trip can invite travel companions. Ask them to share it.</Text>
          </Panel>
        ) : code ? (
          <>
            <Panel tone="sage" className="items-center gap-2 py-6">
              <Text className="text-[13px] text-sage-ink">Invite code</Text>
              <Text selectable className="font-serif text-[30px] tracking-widest text-sage-ink" style={{ writingDirection: 'ltr' }}>{code}</Text>
              <Text className="text-center text-[12px] text-sage-ink">
                Works for {uses === 1 ? '1 person' : `up to ${uses} people`} for {days === 1 ? '1 day' : `${days} days`}. This code is shown only once.
              </Text>
            </Panel>
            <PaperButton label="Share invite" icon={{ sf: 'square.and.arrow.up', ion: 'share-outline' }} onPress={() => Share.share({ message }).catch(() => {})} />
            <PaperButton tone="sage" label="Manage sharing" onPress={() => router.replace('/manage-sharing')} />
          </>
        ) : (
          <>
            <View className="gap-1">
              <Text className="text-[13px] font-medium text-muted">What to share</Text>
              <Panel className="py-1">
                {SECTION_ORDER.map((s, i) => (
                  <View key={s} className={i ? 'border-t border-separator' : ''}>
                    <Check on={sections.includes(s)} label={SECTION_INFO[s].label} hint={SECTION_INFO[s].hint} sf={SECTION_INFO[s].sf} ion={SECTION_INFO[s].ion} onPress={() => toggle(s)} />
                  </View>
                ))}
              </Panel>
            </View>

            <Panel tone="linen" className="gap-2.5">
              {PRIVATE.map((p) => (
                <View key={p.label} className="flex-row items-center gap-3" accessibilityLabel={`${p.label}: not available for sharing`}>
                  <Icon sf={p.sf} ion={p.ion} size={16} color={Palette.muted} />
                  <Text className="flex-1 text-[14px] text-muted">{p.label}</Text>
                  <Icon sf="lock.fill" ion="lock-closed" size={11} color={Palette.muted} />
                  <Text className="text-[12px] text-muted">Not available</Text>
                </View>
              ))}
              <Text className="text-[12px] text-muted">These always stay inside your family.</Text>
            </Panel>

            <View className="gap-2">
              <Text className="text-[13px] font-medium text-muted">They can</Text>
              <Segmented values={['view', 'edit'] as const} labels={['View only', 'View and edit']} value={permission} onChange={setPermission} />
            </View>

            <Field label="Who you’re inviting" value={group} onChangeText={setGroup} placeholder="The Levins" />
            <Field label="Your family name, as they’ll see it" value={host} onChangeText={setHost} placeholder="The Cohens" />

            <View className="gap-2">
              <Text className="text-[13px] font-medium text-muted">Invite works for</Text>
              <View className="flex-row flex-wrap gap-2">
                {EXPIRY.map((d) => (
                  <Chip key={d} label={d === 1 ? '1 day' : `${d} days`} selected={days === d} onPress={() => setDays(d)} />
                ))}
              </View>
              <View className="flex-row flex-wrap gap-2">
                {USES.map((u) => (
                  <Chip key={u} label={u === 1 ? '1 person' : `Up to ${u} people`} selected={uses === u} onPress={() => setUses(u)} />
                ))}
              </View>
            </View>

            <View className="gap-1">
              <Text className="text-[13px] font-medium text-muted">What they’ll see</Text>
              <Panel tone="sage" className="gap-2">
                <Text className="font-serif text-[17px] text-sage-ink">{data.trip.name}</Text>
                {sections.length ? (
                  sections.map((s) => (
                    <View key={s} className="flex-row items-center gap-2">
                      <Icon sf={SECTION_INFO[s].sf} ion={SECTION_INFO[s].ion} size={15} color={Palette.sageInk} />
                      <Text className="text-[14px] text-sage-ink">{SECTION_INFO[s].label}</Text>
                    </View>
                  ))
                ) : (
                  <Text className="text-[14px] text-sage-ink">Nothing yet. Tick at least one part to share.</Text>
                )}
                <Text className="text-[12px] text-sage-ink">
                  {permission === 'edit' ? 'They can add, change and tick things off in these parts.' : 'They can look, but not change anything.'} Nothing else from your family.
                </Text>
              </Panel>
            </View>

            <ErrorNote message={error} />
            <PaperButton label="Create invite" onPress={create} busy={busy} disabled={!sections.length || canManage === null} />
          </>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}
