import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { sharingCall } from '@/features/shared/store';
import { SECTION_INFO, SECTION_ORDER, type Companion, type ShareInvite, type SharedSection, type SharingState } from '@/features/shared/types';
import { ErrorNote, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';

const STATE: Record<ShareInvite['state'], { label: string; bg: string; fg: string }> = {
  open: { label: 'Waiting', bg: Palette.peach, fg: Palette.peachInk },
  used: { label: 'All places used', bg: Palette.dustySoft, fg: Palette.dustyInk },
  expired: { label: 'Expired', bg: Palette.pending, fg: Palette.muted },
  revoked: { label: 'Cancelled', bg: Palette.pending, fg: Palette.muted },
};
const date = (iso: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '');
const short = (s: SharedSection) => ({ itinerary: 'Itinerary', equipment: 'Equipment', food: 'Food' })[s];

function Pill({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return (
    <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: bg }}>
      <Text className="text-[11px] font-semibold" style={{ color: fg }}>{label}</Text>
    </View>
  );
}

function TextAction({ label, onPress, tone = 'muted' }: { label: string; onPress: () => void; tone?: 'muted' | 'alert' }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button">
      <Text className="text-[13px] font-semibold" style={{ color: tone === 'alert' ? Palette.terracotta : Palette.dustyInk }}>{label}</Text>
    </Pressable>
  );
}

export default function ManageSharingScreen() {
  const data = useTrip();
  const tripId = data?.trip.id ?? '';
  const [state, setState] = useState<SharingState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (method: string, path = '', body?: unknown) => {
    setError(null);
    try {
      setState(await sharingCall(tripId, method, path, body));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
  };
  useEffect(() => {
    if (tripId) run('GET');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId]);

  const manage = !!state?.canManage;
  const invites = state?.invites ?? [];
  const people = state?.companions ?? [];
  const openInvites = invites.filter((i) => i.state === 'open');
  const pastInvites = invites.filter((i) => i.state !== 'open').slice(0, 6);

  const setSections = (p: Companion, s: SharedSection) => {
    const next = p.sections.includes(s) ? p.sections.filter((x) => x !== s) : SECTION_ORDER.filter((x) => x === s || p.sections.includes(x));
    run('PATCH', `/companions/${p.id}`, { sections: next });
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5" showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center justify-between">
          <Text className="font-serif text-[26px] text-foreground">Manage sharing</Text>
          <Pressable onPress={() => router.back()} accessibilityLabel="Close" hitSlop={8} className="size-9 items-center justify-center rounded-full bg-surface-secondary">
            <Icon sf="xmark" ion="close" size={15} color={Palette.ink} />
          </Pressable>
        </View>

        <ErrorNote message={error} />
        {!state && !error ? <ActivityIndicator color={Palette.forest} /> : null}
        {state && !manage ? (
          <Panel tone="linen">
            <Text className="text-[14px] text-foreground">You can see who this trip is shared with. Only the person who created the trip can change it.</Text>
          </Panel>
        ) : null}

        {state ? (
          <View className="gap-2">
            <Text className="text-[13px] font-medium text-muted">Travel companions ({people.length})</Text>
            {people.length ? (
              <Panel className="py-1">
                {people.map((p, i) => (
                  <View key={p.id} className={`gap-2 py-3 ${i ? 'border-t border-separator' : ''}`}>
                    <View className="flex-row items-center gap-2">
                      <View className="flex-1">
                        <Text className="text-[15px] text-foreground">{p.name}{p.group ? <Text className="text-muted"> · {p.group}</Text> : null}</Text>
                        <Text className="text-xs text-muted">
                          Joined {date(p.joinedAt)} · {p.permission === 'edit' ? 'Can view and edit' : 'View only'}
                        </Text>
                      </View>
                      {manage ? <TextAction label="Remove" tone="alert" onPress={() => run('DELETE', `/companions/${p.id}`)} /> : null}
                    </View>
                    <View className="flex-row flex-wrap gap-2">
                      {SECTION_ORDER.map((s) => {
                        const on = p.sections.includes(s);
                        if (!manage && !on) return null;
                        return (
                          <Pressable
                            key={s}
                            isDisabled={!manage}
                            onPress={() => setSections(p, s)}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: on }}
                            accessibilityLabel={`${SECTION_INFO[s].label} for ${p.name}`}
                            className="flex-row items-center gap-1 rounded-full px-3 py-1.5"
                            style={{ backgroundColor: on ? Palette.sage : Palette.pending }}>
                            <Icon sf={on ? 'checkmark' : 'plus'} ion={on ? 'checkmark' : 'add'} size={11} color={on ? Palette.sageInk : Palette.muted} />
                            <Text className="text-[12px] font-medium" style={{ color: on ? Palette.sageInk : Palette.muted }}>{short(s)}</Text>
                          </Pressable>
                        );
                      })}
                      {manage ? (
                        <Pressable
                          onPress={() => run('PATCH', `/companions/${p.id}`, { permission: p.permission === 'edit' ? 'view' : 'edit' })}
                          className="rounded-full px-3 py-1.5"
                          style={{ backgroundColor: Palette.dustySoft }}>
                          <Text className="text-[12px] font-medium text-dusty-ink">{p.permission === 'edit' ? 'Make view only' : 'Allow editing'}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    {!p.sections.length ? <Text className="text-xs text-muted">Nothing shared with them right now.</Text> : null}
                  </View>
                ))}
              </Panel>
            ) : (
              <Text className="text-[14px] text-muted">No one has joined yet.</Text>
            )}
          </View>
        ) : null}

        {state ? (
          <View className="gap-2">
            <Text className="text-[13px] font-medium text-muted">Invites</Text>
            {openInvites.length || pastInvites.length ? (
              <Panel className="py-1">
                {[...openInvites, ...pastInvites].map((inv, i) => (
                  <View key={inv.id} className={`gap-1.5 py-3 ${i ? 'border-t border-separator' : ''}`}>
                    <View className="flex-row items-center gap-2">
                      <Text className="flex-1 text-[15px] text-foreground" numberOfLines={1}>{inv.label || 'Invite'}</Text>
                      <Pill {...STATE[inv.state]} />
                    </View>
                    <Text className="text-xs text-muted">
                      {inv.sections.map(short).join(', ')} · {inv.permission === 'edit' ? 'View and edit' : 'View only'} · {inv.uses} of {inv.maxUses} joined
                      {inv.state === 'open' ? ` · until ${date(inv.expiresAt)}` : ''}
                    </Text>
                    {manage && inv.state === 'open' ? (
                      <View className="self-start">
                        <TextAction label="Cancel invite" tone="alert" onPress={() => run('DELETE', `/invites/${inv.id}`)} />
                      </View>
                    ) : null}
                  </View>
                ))}
              </Panel>
            ) : (
              <Text className="text-[14px] text-muted">No invites yet.</Text>
            )}
          </View>
        ) : null}

        {manage ? <PaperButton label="New invite" icon={{ sf: 'person.badge.plus', ion: 'person-add-outline' }} onPress={() => router.replace('/share-trip')} /> : null}
        <Text className="text-center text-[12px] text-muted">Removing someone or cancelling an invite never deletes anything from the shared plan.</Text>
      </ScrollView>
    </View>
  );
}
