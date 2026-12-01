import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Image } from '@/components/image';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { BrandHeader } from '@/features/trip/components/brand-header';
import { docImages, openEntry } from '@/features/trip/components/doc-card';
import { PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { ProgressRing } from '@/features/trip/components/progress-ring';
import { SyncCard } from '@/features/trip/components/sync-card';
import { StatusScrim } from '@/features/trip/components/status-scrim';
import { dueLabel, isOpen, isOverdue, personName, sortTasks, taskStats } from '@/features/tasks/utils';
import { useTasks, useTrip } from '@/features/trip/hooks/use-trip-sync';
import type { Stop } from '@/features/trip/types';
import { docIcon, formatRange, joinNames, packStats, shortRange, travelerName } from '@/features/trip/utils';

const passport = require('@/assets/images/passport.jpg');

function currentStop(stops: Stop[]) {
  const today = new Date().toISOString().slice(0, 10);
  const i = stops.findIndex((s) => today >= s.start && today < s.end);
  if (i >= 0) return i;
  const m = stops.findIndex((s) => s.icon === 'mountain');
  return m >= 0 ? m : 0;
}

function Tile({ title, sf, ion, children, onPress }: { title: string; sf: string; ion: string; children: React.ReactNode; onPress: () => void }) {
  return (
    <View className="flex-1">
      <Pressable onPress={onPress} accessibilityLabel={title}>
        <Panel className="items-center gap-1.5 px-1.5 py-3 min-h-[128px]">
          <Icon sf={sf} ion={ion} size={28} color={Palette.terracotta} />
          <Text className="font-serif text-[15px] text-foreground" numberOfLines={1} adjustsFontSizeToFit>
            {title}
          </Text>
          {children}
        </Panel>
      </Pressable>
    </View>
  );
}

function Bar({ pct }: { pct: number }) {
  return (
    <View className="mt-auto h-1.5 w-4/5 overflow-hidden rounded-full bg-surface-tertiary">
      <View className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
    </View>
  );
}

export default function HomeScreen() {
  const data = useTrip();
  if (!data) return <View className="flex-1 bg-background" />;
  const { trip, travelers, items, documents } = data;
  const stats = packStats(items);
  const missing = items.filter((i) => i.shopping === 'need');
  const medicine = items.filter((i) => i.category === 'medicine');
  const medLeft = medicine.filter((i) => !i.packed).length;
  const docsTotal = items.filter((i) => i.category === 'documents');
  const docsPct = packStats(docsTotal).pct;
  const here = currentStop(trip.stops);

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="px-5 pt-safe-offset-2 pb-safe-offset-22 gap-5" showsVerticalScrollIndicator={false}>
        <BrandHeader unread={data.activity.length > 0} stopNames={trip.stops.map((s) => s.name)} />

        <View className="-mt-12 gap-2">
          <View className="flex-row items-center justify-between">
            <Text className="flex-1 font-serif text-[30px] text-foreground" numberOfLines={1} adjustsFontSizeToFit>
              {trip.name}{trip.stops.length ? <Text style={{ color: '#7FA9D6' }}> ❄</Text> : null}
            </Text>
            <Pressable onPress={() => router.push('/edit-trip')} accessibilityLabel="Edit trip" className="size-10 items-center justify-center rounded-full border border-border bg-surface">
              <Icon sf="pencil" ion="pencil" size={16} color={Palette.sageInk} />
            </Pressable>
          </View>
          <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1">
            <View className="flex-row items-center gap-1.5">
              <Icon sf="calendar" ion="calendar-outline" size={15} color={Palette.ink} />
              <Text className="text-[15px] text-foreground">{formatRange(trip.start_date, trip.end_date)}</Text>
            </View>
            <View className="flex-row items-center gap-1.5">
              <Icon sf="person.2" ion="people-outline" size={15} color={Palette.ink} />
              <Text className="text-[15px] text-foreground">{joinNames(travelers.map((t) => t.name))}</Text>
            </View>
          </View>
        </View>

        {trip.stops.length ? (
        <View className="flex-row items-center gap-1">
          {trip.stops.map((s, i) => (
            <View key={`${s.name}-${i}`} className="flex-1 flex-row items-center gap-1">
              {i > 0 ? <Icon sf="arrow.right" ion="arrow-forward" size={12} color={Palette.muted} /> : null}
              <View className={i === here ? 'flex-1 flex-row items-center gap-1.5 rounded-xl bg-sage px-2 py-2' : 'flex-1 flex-row items-center gap-1.5 rounded-xl bg-surface-secondary px-2 py-2'}>
                <Icon sf={s.icon === 'mountain' ? 'mountain.2' : 'building.columns'} ion={s.icon === 'mountain' ? 'triangle-outline' : 'business-outline'} size={18} color={Palette.ink} />
                <View className="flex-1">
                  <Text className="font-serif-semi text-[13px] text-foreground" numberOfLines={1} adjustsFontSizeToFit>{s.name}</Text>
                  <Text className="text-[11px] text-muted" numberOfLines={1}>{shortRange(s.start, s.end)}</Text>
                </View>
              </View>
            </View>
          ))}
        </View>
        ) : null}

        <Pressable onPress={() => router.navigate('/packing')} accessibilityLabel="Packing progress">
          <Panel className="flex-row items-center gap-3">
            <View className="gap-1.5 w-[74px]">
              <Icon sf="suitcase.fill" ion="briefcase" size={28} color={Palette.sageInk} />
              <Text className="font-serif text-[16px] leading-tight text-foreground">Packing Progress</Text>
            </View>
            <ProgressRing pct={stats.pct} size={88} stroke={9} />
            <View className="flex-1 gap-2.5 min-w-0">
              <Legend sf="checkmark.circle.fill" ion="checkmark-circle" color={Palette.forest} n={stats.packed} label="Packed" />
              <Legend sf="circle" ion="ellipse-outline" color={Palette.terracotta} n={stats.toPack} label="Still to pack" />
              <Legend sf="cart" ion="cart-outline" color={Palette.terracotta} n={stats.need} label="Need to buy" />
            </View>
          </Panel>
        </Pressable>

        {missing.length > 0 ? (
          <Pressable onPress={() => router.navigate('/shopping')} accessibilityLabel="Still missing">
            <Panel tone="peach" className="flex-row items-center gap-3">
              <Icon sf="bag" ion="bag-outline" size={28} color={Palette.peachInk} />
              <View className="flex-1 gap-0.5">
                <Text className="font-serif text-[17px] text-peach-ink">Still missing ({missing.length})</Text>
                <Text className="text-[14px] text-foreground" numberOfLines={3}>
                  {missing.map((i) => `${i.name}${i.qty > 1 ? ` (${i.qty})` : ''} – ${travelerName(travelers, i.traveler_id)}`).join(', ')}
                </Text>
              </View>
              <Icon sf="chevron.right" ion="chevron-forward" size={14} color={Palette.peachInk} />
            </Panel>
          </Pressable>
        ) : (
          <Panel tone="sage" className="flex-row items-center gap-3">
            <Icon sf="checkmark.seal.fill" ion="checkmark-done-circle" size={26} color={Palette.sageInk} />
            <Text className="flex-1 font-serif text-[16px] text-sage-ink">{items.length ? 'Nothing left to buy. Everything’s in hand.' : 'Nothing to buy yet. Add items on the Packing tab.'}</Text>
          </Panel>
        )}

        <BeforeWeGoCard />

        <View className="flex-row gap-2">
          <Tile title="Packing" sf="tshirt" ion="shirt-outline" onPress={() => router.navigate('/packing')}>
            <Text className="text-center text-xs text-muted">By person & category</Text>
            <Bar pct={stats.pct} />
          </Tile>
          <Tile title="Shopping" sf="cart" ion="cart-outline" onPress={() => router.navigate('/shopping')}>
            <View className="mt-auto rounded-full bg-peach px-2.5 py-1">
              <Text className="text-xs font-medium text-peach-ink">{missing.length} items</Text>
            </View>
          </Tile>
          <Tile title="Medicine" sf="cross.case" ion="medkit-outline" onPress={() => router.navigate({ pathname: '/packing', params: { category: 'medicine' } })}>
            <View className={medLeft ? 'mt-auto rounded-full bg-pending px-2.5 py-1' : 'mt-auto flex-row items-center gap-1 rounded-full bg-sage px-2.5 py-1'}>
              <Text className={medLeft ? 'text-xs font-medium text-muted' : 'text-xs font-medium text-sage-ink'}>{medLeft ? `${medLeft} to pack` : 'All set ✓'}</Text>
            </View>
          </Tile>
          <Tile title="Documents" sf="doc.text" ion="document-text-outline" onPress={() => router.navigate('/wallet')}>
            <Text className="text-center text-xs text-muted">Tickets & bookings</Text>
            <Bar pct={docsPct} />
          </Tile>
        </View>

        <Panel className="gap-1 p-0 overflow-hidden">
          <Pressable onPress={() => router.navigate('/wallet')} accessibilityLabel="Travel Wallet" className="flex-row items-center gap-3 p-4 pb-2">
            <Image source={passport} className="size-12 rounded-lg" contentFit="cover" />
            <View className="flex-1">
              <Text className="font-serif text-[20px] text-foreground">Travel Wallet</Text>
              <Text className="text-[13px] text-muted">All trip documents in one place</Text>
            </View>
            <Icon sf="chevron.right" ion="chevron-forward" size={14} color={Palette.muted} />
          </Pressable>
          <View className="mx-3 rounded-xl border border-border bg-field px-3">
            {documents.length === 0 ? (
              <Text className="py-4 text-center text-[13px] text-muted">Nothing here yet. Add tickets, booking links, addresses or notes and the family can open them here.</Text>
            ) : null}
            {documents.slice(0, 4).map((d, i) => {
              const icon = docIcon(d.kind, d.title);
              const img = d.image ? docImages[d.image] : undefined;
              return (
                <Pressable key={d.id} onPress={() => openEntry(d)} accessibilityLabel={d.title} className={i ? 'flex-row items-center gap-3 border-t border-separator py-3' : 'flex-row items-center gap-3 py-3'}>
                  <Icon sf={icon.sf} ion={icon.ion} size={22} color={d.kind === 'insurance' ? Palette.terracotta : Palette.sageInk} />
                  <View className="flex-1">
                    <Text className="font-serif-semi text-[15px] text-foreground" numberOfLines={1}>{d.title}</Text>
                    <Text className="text-xs text-muted" numberOfLines={1}>{d.subtitle}</Text>
                  </View>
                  {img ? <Image source={img} className="h-10 w-[72px] rounded-md" contentFit="cover" /> : null}
                  <Icon sf="checkmark.circle.fill" ion="checkmark-circle" size={22} color={Palette.forest} />
                </Pressable>
              );
            })}
          </View>
          <View className="items-center p-4">
            <PaperButton tone="sage" label="Add to wallet" icon={{ sf: 'plus', ion: 'add' }} onPress={() => router.push('/add-document')} className="px-8 py-2.5" />
          </View>
        </Panel>

        <SyncCard />
      </ScrollView>
      <StatusScrim />
    </View>
  );
}

/** What's still open before departure: the next three, with what's late in terracotta. */
function BeforeWeGoCard() {
  const tasks = useTasks();
  const data = useTrip();
  const travelers = data?.travelers ?? [];
  const stats = taskStats(tasks);
  const next = sortTasks(tasks.filter(isOpen)).slice(0, 3);
  return (
    <Pressable onPress={() => router.push('/before-we-go')} accessibilityLabel="Before We Go">
      <Panel className="gap-3">
        <View className="flex-row items-center gap-3">
          <Icon sf="checklist" ion="list-outline" size={26} color={Palette.dustyInk} />
          <View className="flex-1">
            <Text className="font-serif text-[19px] text-foreground">Before We Go</Text>
            <Text className="text-[13px] text-muted">
              {stats.total ? `${stats.done} of ${stats.total} done${stats.overdue ? ` · ${stats.overdue} overdue` : ''}` : 'Bookings, papers and chores to do first'}
            </Text>
          </View>
          {stats.total ? <ProgressRing pct={stats.pct} size={48} stroke={5} /> : null}
          <Icon sf="chevron.right" ion="chevron-forward" size={14} color={Palette.muted} />
        </View>
        {next.length ? (
          <View className="rounded-xl border border-border bg-field px-3">
            {next.map((t, i) => {
              const late = isOverdue(t);
              const who = personName(travelers, t.responsible_id);
              return (
                <View key={t.id} className={i ? 'flex-row items-center gap-2.5 border-t border-separator py-2.5' : 'flex-row items-center gap-2.5 py-2.5'}>
                  <View className={late ? 'size-4 rounded-full border-[1.5px] border-terracotta' : 'size-4 rounded-full border-[1.5px] border-border'} />
                  <Text className="flex-1 text-[14px] text-foreground" numberOfLines={1}>{t.title}{who ? <Text className="text-muted"> · {who}</Text> : null}</Text>
                  {t.due_date ? <Text className={late ? 'text-xs font-semibold text-peach-ink' : 'text-xs text-muted'}>{dueLabel(t)}</Text> : null}
                </View>
              );
            })}
          </View>
        ) : stats.total ? (
          <Text className="font-serif text-[15px] text-sage-ink">Everything before the trip is taken care of.</Text>
        ) : (
          <Text className="text-[14px] font-medium text-sage-ink">Start the list ›</Text>
        )}
      </Panel>
    </Pressable>
  );
}

function Legend({ sf, ion, color, n, label }: { sf: string; ion: string; color: string; n: number; label: string }) {
  return (
    <View className="flex-row items-center gap-2">
      <Icon sf={sf} ion={ion} size={17} color={color} />
      <Text className="flex-1 text-[14px] text-foreground" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        <Text className="font-bold" style={{ fontVariant: ['tabular-nums'] }}>{n}</Text> {label}
      </Text>
    </View>
  );
}
