import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Segmented } from '@/components/segmented';
import { Palette } from '@/constants/theme';
import { dayLabel, PlanForm, PlanRow, ThingForm, ThingRow } from '@/features/shared/components/shared-rows';
import { useSharedStore } from '@/features/shared/store';
import { SECTION_INFO, SECTION_ORDER, type PlanEntry, type SharedSection } from '@/features/shared/types';
import { ErrorNote, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';

const POLL_MS = 6000;

function byDay(entries: PlanEntry[]) {
  const sorted = [...entries].sort((a, b) => (a.day || '9').localeCompare(b.day || '9') || (a.time || '99').localeCompare(b.time || '99'));
  const groups: { day: string; entries: PlanEntry[] }[] = [];
  for (const e of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.day === e.day) last.entries.push(e);
    else groups.push({ day: e.day, entries: [e] });
  }
  return groups;
}

export default function SharedTripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const view = useSharedStore((s) => s.views[id]);
  const lost = useSharedStore((s) => s.lost[id]);
  const load = useSharedStore((s) => s.load);
  const change = useSharedStore((s) => s.change);
  const leave = useSharedStore((s) => s.leave);
  const [tab, setTab] = useState<SharedSection | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    load(id);
    const t = setInterval(() => load(id), POLL_MS);
    return () => clearInterval(t);
  }, [id, load]);

  const sections = SECTION_ORDER.filter((s) => view?.sections.includes(s));
  const current = tab && sections.includes(tab) ? tab : sections[0];

  if (lost && !view) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-background px-8">
        <Icon sf="lock" ion="lock-closed-outline" size={28} color={Palette.muted} />
        <Text className="text-center text-[16px] text-foreground">{lost}</Text>
        <PaperButton label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
    );
  }
  if (!view) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color={Palette.forest} />
      </View>
    );
  }

  const isFamily = view.role === 'family';
  const send = (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown) => {
    setError(null);
    return change(id, method, path, body).catch((e: Error) => {
      setError(e.message);
      throw e;
    });
  };
  const subtitle = isFamily ? `Shared with ${view.groups.length ? view.groups.join(', ') : 'no one yet'}` : `Shared by ${view.host}${view.me.group ? ` with ${view.me.group}` : ''}`;
  const things = current === 'equipment' ? view.equipment ?? [] : current === 'food' ? view.food ?? [] : [];

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={adding ? 300 : 120} contentContainerClassName="px-5 pt-safe-offset-2 pb-safe-offset-6 gap-5" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityLabel="Back" hitSlop={8} className="size-9 items-center justify-center rounded-full bg-surface-secondary">
            <Icon sf="chevron.left" ion="chevron-back" size={16} color={Palette.ink} />
          </Pressable>
          <View className="flex-1">
            <Text className="font-serif text-[24px] text-foreground" numberOfLines={1}>{view.trip.name}</Text>
            <Text className="text-[13px] text-muted" numberOfLines={1}>{subtitle}</Text>
          </View>
        </View>

        <View className="flex-row items-center gap-1.5">
          <Icon sf="lock.fill" ion="lock-closed" size={11} color={Palette.muted} />
          <Text className="flex-1 text-[12px] text-muted">
            {isFamily
              ? 'Companions see only this shared plan. Your packing lists and documents stay private.'
              : view.canEdit ? 'You can add and change things here. Everyone on this trip sees the same plan.' : 'You can view this plan. Ask the family if you want to make changes.'}
          </Text>
        </View>

        {sections.length > 1 ? (
          <Segmented values={sections} labels={sections.map((s) => ({ itinerary: 'Itinerary', equipment: 'Equipment', food: 'Food & snacks' })[s])} value={current} onChange={(s) => { setTab(s); setAdding(false); }} />
        ) : null}
        {!sections.length ? (
          <Panel tone="linen">
            <Text className="text-[14px] text-foreground">Nothing is shared with you right now.</Text>
          </Panel>
        ) : null}

        <ErrorNote message={error} />

        {current === 'itinerary' ? (
          <View className="gap-4">
            {byDay(view.itinerary ?? []).map((g) => (
              <View key={g.day || 'any'} className="gap-1">
                <Text className="text-[13px] font-medium text-muted">{dayLabel(g.day)}</Text>
                <Panel className="py-0">
                  {g.entries.map((e, i) => (
                    <PlanRow key={e.id} entry={e} first={i === 0} canEdit={view.canEdit} isFamily={isFamily} onSave={(p) => send('PATCH', `/itinerary/${e.id}`, p)} onRemove={() => send('DELETE', `/itinerary/${e.id}`)} />
                  ))}
                </Panel>
              </View>
            ))}
            {!(view.itinerary ?? []).length ? <Text className="text-[14px] text-muted">No plans yet. Add meeting points, activities and travel times.</Text> : null}
          </View>
        ) : current ? (
          <View className="gap-1">
            <Text className="text-[13px] font-medium text-muted">
              {things.filter((t) => t.packed).length} of {things.length} packed · {things.filter((t) => t.shopping === 'need').length} to buy
            </Text>
            {things.length ? (
              <Panel className="py-0">
                {things.map((t, i) => (
                  <ThingRow key={t.id} thing={t} first={i === 0} canEdit={view.canEdit} onSave={(p) => send('PATCH', `/${current}/${t.id}`, p)} onRemove={() => send('DELETE', `/${current}/${t.id}`)} />
                ))}
              </Panel>
            ) : (
              <Text className="text-[14px] text-muted">{current === 'food' ? 'Nothing yet. Add snacks, meals and drinks for the group.' : 'Nothing yet. Add gear the whole group shares.'}</Text>
            )}
          </View>
        ) : null}

        {view.canEdit && current ? (
          adding ? (
            <Panel className="gap-1 pt-3">
              <View className="flex-row items-center justify-between pb-2">
                <Text className="font-serif text-[17px] text-foreground">{current === 'itinerary' ? 'Add to the plan' : current === 'food' ? 'Add food' : 'Add equipment'}</Text>
                <Pressable onPress={() => setAdding(false)} hitSlop={8} accessibilityLabel="Close">
                  <Icon sf="xmark" ion="close" size={15} color={Palette.muted} />
                </Pressable>
              </View>
              {current === 'itinerary' ? (
                <PlanForm isFamily={isFamily} defaultDay={view.trip.start_date} onSubmit={(p) => send('POST', '/itinerary', p)} />
              ) : (
                <ThingForm onSubmit={(p) => send('POST', `/${current}`, p)} />
              )}
            </Panel>
          ) : (
            <PaperButton tone="sage" label={current === 'itinerary' ? 'Add to the plan' : current === 'food' ? 'Add food' : 'Add equipment'} icon={{ sf: 'plus', ion: 'add' }} onPress={() => setAdding(true)} />
          )
        ) : null}

        {!isFamily ? (
          <Pressable
            onPress={() => leave(id).then(() => (router.canGoBack() ? router.back() : router.replace('/')))}
            className="self-center py-2"
            accessibilityRole="button">
            <Text className="text-[13px] text-muted">Leave this shared trip</Text>
          </Pressable>
        ) : null}
      </KeyboardAwareScrollView>
    </View>
  );
}
