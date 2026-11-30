import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Image } from '@/components/image';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { TabHeader } from '@/features/trip/components/brand-header';
import { CategoryTile, Chip } from '@/features/trip/components/chips';
import { BookingCard, docImages } from '@/features/trip/components/doc-card';
import { PaperButton } from '@/features/trip/components/form';
import { PackRow } from '@/features/trip/components/pack-row';
import { Panel } from '@/features/trip/components/panel';
import { ProgressRing } from '@/features/trip/components/progress-ring';
import { StatusScrim } from '@/features/trip/components/status-scrim';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';
import type { Category } from '@/features/trip/types';
import { CATEGORIES, formatRange, joinNames, packStats, travelerIcon, travelerName } from '@/features/trip/utils';
import { fadeIn, reflow, springs, timing } from '@/lib/motion';

const logo = require('@/assets/images/logo-suitcase.jpg');

/** The sage "All packed!" ribbon: springs up, holds, then fades. */
function Celebration({ show, label }: { show: number; label: string }) {
  const y = useSharedValue(0);
  const o = useSharedValue(0);
  useEffect(() => {
    if (!show) return;
    o.set(withSequence(withTiming(1, timing.enter), withDelay(1800, withTiming(0, timing.exit))));
    y.set(withSequence(withTiming(16, { duration: 0 }), withSpring(0, springs.settle)));
  }, [show, o, y]);
  const style = useAnimatedStyle(() => ({ opacity: o.get(), transform: [{ translateY: y.get() }, { scale: 0.94 + o.get() * 0.06 }] }));
  return (
    <Animated.View pointerEvents="none" style={style} className="absolute inset-x-0 -top-2 z-10 items-center">
      <View className="flex-row items-center gap-2 rounded-full bg-accent px-5 py-2.5 shadow-md">
        <Icon sf="checkmark.seal.fill" ion="checkmark-done-circle" size={18} color={Palette.white} />
        <Text className="font-serif text-[16px] text-accent-foreground">{label}</Text>
      </View>
    </Animated.View>
  );
}

export default function PackingScreen() {
  const data = useTrip();
  const params = useLocalSearchParams<{ category?: string; handler?: string; t?: string }>();
  const [person, setPerson] = useState<string>('all');
  // Who is handling it: everything, mine, no one yet, or one person (from Family's overview).
  const [scope, setScope] = useState<string>('all');
  const [category, setCategory] = useState<Category>('clothes');
  const [expanded, setExpanded] = useState(false);
  const [party, setParty] = useState(0);

  useEffect(() => {
    if (params.category && CATEGORIES.some((c) => c.key === params.category)) setCategory(params.category as Category);
  }, [params.category]);
  useEffect(() => {
    if (!params.handler) return;
    setScope(params.handler);
    setPerson('all');
    setExpanded(false);
  }, [params.handler, params.t]);

  const travelers = data?.travelers ?? [];
  const items = data?.items ?? [];
  const me = data?.meTravelerId ?? null;
  const handledBy = (i: (typeof items)[number]) => {
    if (scope === 'all') return true;
    if (scope === 'unassigned') return !i.responsible_id;
    if (scope === 'mine') return !!me && i.responsible_id === me;
    return i.responsible_id === scope;
  };
  const scoped = items.filter((i) => (person === 'all' || i.traveler_id === person) && handledBy(i));
  const list = scoped.filter((i) => i.category === category);
  const listStats = packStats(list);
  const all = packStats(items);

  // Celebrate only on the transition to 100% for the same person + category, never on mount or filter change.
  const key = `${person}:${scope}:${category}`;
  const prev = useRef<{ key: string; pct: number } | null>(null);
  useEffect(() => {
    const was = prev.current;
    prev.current = { key, pct: listStats.pct };
    if (was && was.key === key && was.pct < 100 && listStats.pct === 100 && listStats.total > 0) {
      Presets.System.notificationSuccess();
      setParty((n) => n + 1);
    }
  }, [key, listStats.pct, listStats.total]);

  if (!data) return <View className="flex-1 bg-background" />;
  const { trip, documents } = data;
  const starred = documents.find((d) => d.starred) ?? documents.find((d) => d.kind === 'hotel');
  // The trip's own booking photo when it has one; a new trip shows the suitcase, never someone else's hotel.
  const pictured = documents.find((d) => d.image && docImages[d.image]);
  const cover = pictured?.image ? docImages[pictured.image] : logo;
  const shown = expanded ? list : list.slice(0, 5);
  const personLabel = person === 'all' ? 'Everyone' : travelerName(travelers, person);
  const pickedHandler = scope !== 'all' && scope !== 'mine' && scope !== 'unassigned' ? travelerName(travelers, scope) : '';
  const scopeLabel = scope === 'mine' ? ' · mine' : scope === 'unassigned' ? ' · unassigned' : pickedHandler ? ` · ${pickedHandler}` : '';
  const pickScope = (s: string) => { setScope(s); setExpanded(false); if (params.handler) router.setParams({ handler: undefined, t: undefined }); };
  const catLabel = CATEGORIES.find((c) => c.key === category)?.label ?? '';

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="px-5 pt-safe-offset-2 pb-safe-offset-22 gap-5" showsVerticalScrollIndicator={false}>
        <TabHeader />

        <Panel className="flex-row items-center gap-3">
          <Image source={cover} className="size-[72px] rounded-full" contentFit="cover" />
          <View className="flex-1 gap-1">
            <Text className="font-serif text-[22px] text-foreground" numberOfLines={1} adjustsFontSizeToFit>{trip.name}</Text>
            <View className="flex-row items-center gap-1.5">
              <Icon sf="calendar" ion="calendar-outline" size={13} color={Palette.muted} />
              <Text className="text-[13px] text-muted">{formatRange(trip.start_date, trip.end_date)}</Text>
            </View>
            <View className="flex-row items-center gap-1.5">
              <Icon sf="person.2" ion="people-outline" size={13} color={Palette.muted} />
              <Text className="flex-1 text-[13px] text-muted" numberOfLines={1}>{joinNames(travelers.map((t) => t.name))}</Text>
            </View>
          </View>
          <ProgressRing pct={all.pct} size={84} stroke={8} caption="Packed" />
        </Panel>

        <View className="gap-3">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="flex-1 font-serif text-[26px] text-foreground">Packing List</Text>
            <Pressable onPress={() => router.push('/import-list')} accessibilityLabel="Import a list" className="flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5">
              <Icon sf="square.and.arrow.down" ion="download-outline" size={14} color={Palette.sageInk} />
              <Text className="text-[13px] font-medium text-sage-ink">Import</Text>
            </Pressable>
            <Pressable onPress={() => router.push({ pathname: '/export-list', params: { scope: person === 'all' ? 'all' : 'person', person } })} accessibilityLabel="Export" className="flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5">
              <Icon sf="square.and.arrow.up" ion="share-outline" size={14} color={Palette.sageInk} />
              <Text className="text-[13px] font-medium text-sage-ink">Export</Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" className="-mx-5" contentContainerStyle={{ paddingHorizontal: 20 }}>
            <Chip label="All people" selected={person === 'all'} onPress={() => { setPerson('all'); setExpanded(false); }} />
            {travelers.map((t) => (
              <Chip key={t.id} label={t.name} icon={travelerIcon(t.kind)} selected={person === t.id} onPress={() => { setPerson(t.id); setExpanded(false); }} />
            ))}
          </ScrollView>
          <ScrollView key={pickedHandler || 'scopes'} horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" className="-mx-5" contentContainerStyle={{ paddingHorizontal: 20 }}>
            {pickedHandler ? <Chip label={`${pickedHandler} handles ✕`} tone="dusty" selected onPress={() => pickScope('all')} /> : null}
            <Chip label="All items" tone="dusty" selected={scope === 'all'} onPress={() => pickScope('all')} />
            <Chip label="My responsibilities" tone="dusty" icon={{ sf: 'person.crop.circle', ion: 'person-circle-outline' }} selected={scope === 'mine'} onPress={() => pickScope('mine')} />
            <Chip label="Unassigned" tone="dusty" icon={{ sf: 'person.badge.plus', ion: 'person-add-outline' }} selected={scope === 'unassigned'} onPress={() => pickScope('unassigned')} />
          </ScrollView>
          {scope === 'mine' && !me ? (
            <Pressable onPress={() => router.push({ pathname: '/assign', params: { mode: 'me' } })} className="flex-row items-center gap-3 rounded-2xl bg-dusty px-4 py-3">
              <Icon sf="person.crop.circle.badge.questionmark" ion="help-circle-outline" size={20} color={Palette.dustyInk} />
              <Text className="flex-1 text-[14px] text-dusty-ink">Tell the trip which family member you are to see your responsibilities.</Text>
              <Text className="text-[14px] font-semibold text-dusty-ink">Choose</Text>
            </Pressable>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" className="-mx-5" contentContainerStyle={{ paddingHorizontal: 20 }}>
            {CATEGORIES.map((c) => (
              <CategoryTile
                key={c.key}
                label={c.label}
                icon={c}
                count={scoped.filter((i) => i.category === c.key).length}
                selected={category === c.key}
                onPress={() => { setCategory(c.key); setExpanded(false); }}
              />
            ))}
          </ScrollView>
        </View>

        <View className="gap-3">
          <View className="flex-row items-baseline justify-between">
            <Text className="flex-1 font-serif text-[19px] text-foreground" numberOfLines={1}>
              {personLabel} – {catLabel}{scopeLabel}
            </Text>
            <Text className="text-[14px] text-muted" style={{ fontVariant: ['tabular-nums'] }}>
              {listStats.packed} / {listStats.total} packed
            </Text>
          </View>
          <View>
            <Celebration show={party} label={`All packed! ${catLabel} done`} />
            <Panel className="py-1">
              {shown.length === 0 ? (
                <Text className="py-6 text-center text-[14px] text-muted">{scope === 'all' ? 'Nothing here yet. Add the first item.' : scope === 'unassigned' ? 'Everything here has someone handling it.' : 'Nothing to handle in this category.'}</Text>
              ) : (
                shown.map((i, n) => (
                  <Animated.View key={i.id} layout={reflow} entering={fadeIn} className={n ? 'border-t border-separator' : ''}>
                    <PackRow item={i} travelers={travelers} showOwner={person === 'all' ? travelerName(travelers, i.traveler_id) : undefined} />
                  </Animated.View>
                ))
              )}
              {list.length > 5 ? (
                <Pressable onPress={() => setExpanded((e) => !e)} className="flex-row items-center justify-center gap-1 border-t border-separator py-3">
                  <Text className="text-[14px] font-medium text-sage-ink">{expanded ? 'Show less' : `Show all (${list.length})`}</Text>
                  <Icon sf={expanded ? 'chevron.up' : 'chevron.down'} ion={expanded ? 'chevron-up' : 'chevron-down'} size={12} color={Palette.sageInk} />
                </Pressable>
              ) : null}
            </Panel>
          </View>
          <PaperButton
            tone="sage"
            label="Add item"
            icon={{ sf: 'plus', ion: 'add' }}
            onPress={() => router.push({ pathname: '/add-item', params: { travelerId: person === 'all' ? '' : person, category, responsibleId: scope === 'mine' ? (me ?? '') : pickedHandler ? scope : '' } })}
          />
          <Text className="text-center text-xs text-muted">Tap to pack · tap the circle to choose who handles it · hold to remove</Text>
        </View>

        {starred ? (
          <View className="gap-3">
            <View className="flex-row items-center justify-between">
              <Text className="font-serif text-[20px] text-foreground">Documents & Bookings</Text>
              <Pressable onPress={() => router.navigate('/wallet')} hitSlop={8}>
                <Text className="text-[14px] font-medium text-sage-ink">View all ›</Text>
              </Pressable>
            </View>
            <BookingCard doc={starred} />
          </View>
        ) : null}
      </ScrollView>
      <StatusScrim />
    </View>
  );
}
