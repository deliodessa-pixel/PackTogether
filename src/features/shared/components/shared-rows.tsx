import { useState } from 'react';
import { Pressable as RNPressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';
import { isRTL } from '@/features/trip/utils';
import { springs, timing } from '@/lib/motion';
import type { BuyState, PlanEntry, SharedThing } from '../types';

const rtl = (s: string) => (isRTL(s) ? ({ writingDirection: 'rtl', textAlign: 'right' } as const) : undefined);

const BUY: Record<BuyState, { label: string; bg: string; fg: string; next: BuyState }> = {
  none: { label: 'Buy?', bg: Palette.pending, fg: Palette.muted, next: 'need' },
  need: { label: 'To buy', bg: Palette.peach, fg: Palette.peachInk, next: 'bought' },
  bought: { label: 'Bought', bg: Palette.dustySoft, fg: Palette.dustyInk, next: 'none' },
};

type Save = (patch: Record<string, unknown>) => Promise<void>;

/** One shared item. Packed and bought are separate taps, and only change when someone taps them. */
export function ThingRow({ thing, canEdit, first, onSave, onRemove }: { thing: SharedThing; canEdit: boolean; first: boolean; onSave: Save; onRemove: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const scale = useSharedValue(1);
  const box = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const buy = BUY[thing.shopping];

  const togglePacked = () => {
    scale.set(withSequence(withTiming(0.82, timing.exit), withSpring(1, springs.settle)));
    if (!thing.packed) Presets.System.notificationSuccess();
    else Presets.System.selection();
    onSave({ packed: !thing.packed }).catch(() => {});
  };

  return (
    <View className={first ? '' : 'border-t border-separator'}>
      <View className="flex-row items-center gap-3 py-3">
        <RNPressable
          disabled={!canEdit}
          onPress={togglePacked}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: thing.packed, disabled: !canEdit }}
          accessibilityLabel={`${thing.name} packed`}
          hitSlop={8}>
          <Animated.View
            style={[{ width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: thing.packed ? Palette.forest : Palette.card, borderColor: thing.packed ? Palette.forest : '#CDBFAE' }, box]}>
            {thing.packed ? <Icon sf="checkmark" ion="checkmark" size={14} color={Palette.white} /> : null}
          </Animated.View>
        </RNPressable>
        <RNPressable className="flex-1" onPress={canEdit ? () => setOpen((o) => !o) : undefined} accessibilityRole={canEdit ? 'button' : undefined} accessibilityHint={canEdit ? 'Edit' : undefined}>
          <Text className="text-[15px] text-foreground" numberOfLines={1} style={rtl(thing.name)}>
            {thing.name}
            {thing.qty > 1 ? <Text className="text-muted"> ×{thing.qty}</Text> : null}
          </Text>
          {thing.responsible || thing.notes ? (
            <Text className="text-xs text-muted" numberOfLines={1}>
              {thing.responsible ? <Text className="text-dusty-ink">{thing.responsible} brings it</Text> : null}
              {thing.responsible && thing.notes ? ' · ' : null}
              {thing.notes}
            </Text>
          ) : null}
        </RNPressable>
        <Pressable
          isDisabled={!canEdit}
          onPress={() => onSave({ shopping: buy.next }).catch(() => {})}
          accessibilityLabel={`${thing.name}: ${buy.label}`}
          className="rounded-full px-3 py-1.5"
          style={{ backgroundColor: buy.bg }}>
          <Text className="text-[12px] font-semibold" style={{ color: buy.fg }}>{buy.label}</Text>
        </Pressable>
      </View>
      {open ? <ThingForm initial={thing} onSubmit={async (p) => { await onSave(p); setOpen(false); }} onRemove={onRemove} /> : null}
    </View>
  );
}

/** Add or edit a shared item: name, how many, who brings it, notes. */
export function ThingForm({ initial, onSubmit, onRemove }: { initial?: SharedThing; onSubmit: (p: { name: string; qty: number; responsible: string; notes: string; shopping?: BuyState }) => Promise<void>; onRemove?: () => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [qty, setQty] = useState(String(initial?.qty ?? 1));
  const [who, setWho] = useState(initial?.responsible ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [needBuy, setNeedBuy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ name: name.trim(), qty: Math.max(1, Number(qty) || 1), responsible: who.trim(), notes: notes.trim(), ...(initial ? {} : { shopping: needBuy ? 'need' : 'none' }) });
      if (!initial) {
        setName('');
        setQty('1');
        setNotes('');
        setNeedBuy(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View className="gap-3 pb-3">
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Field label="Item" value={name} onChangeText={setName} placeholder="Camping stove" />
        </View>
        <View className="w-[76px]">
          <Field label="How many" value={qty} onChangeText={setQty} keyboardType="number-pad" />
        </View>
      </View>
      <Field label="Who brings it" value={who} onChangeText={setWho} placeholder="A person or a family" />
      <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Optional" />
      {!initial ? (
        <Pressable onPress={() => setNeedBuy((b) => !b)} accessibilityRole="checkbox" accessibilityState={{ checked: needBuy }} className="flex-row items-center gap-2 self-start">
          <Icon sf={needBuy ? 'checkmark.square.fill' : 'square'} ion={needBuy ? 'checkbox' : 'square-outline'} size={20} color={needBuy ? Palette.terracotta : Palette.muted} />
          <Text className="text-[14px] text-foreground">Still needs buying</Text>
        </Pressable>
      ) : null}
      <ErrorNote message={error} />
      <View className="flex-row gap-2">
        {onRemove ? <PaperButton tone="sage" label="Remove" onPress={() => onRemove().catch((e) => setError(e instanceof Error ? e.message : ''))} className="flex-1" /> : null}
        <PaperButton label={initial ? 'Save' : 'Add'} busy={busy} disabled={!name.trim()} onPress={submit} className="flex-1" />
      </View>
    </View>
  );
}

const dayLabel = (d: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return d || 'Any day';
  return new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};
export { dayLabel };

export function PlanRow({ entry, canEdit, first, isFamily, onSave, onRemove }: { entry: PlanEntry; canEdit: boolean; first: boolean; isFamily: boolean; onSave: Save; onRemove: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  return (
    <View className={first ? '' : 'border-t border-separator'}>
      <RNPressable onPress={canEdit ? () => setOpen((o) => !o) : undefined} className="flex-row gap-3 py-3" accessibilityRole={canEdit ? 'button' : undefined}>
        <Text className="w-[48px] text-[14px] font-semibold text-dusty-ink" style={{ fontVariant: ['tabular-nums'] }}>{entry.time || '—'}</Text>
        <View className="flex-1 gap-0.5">
          <Text className="text-[15px] text-foreground" style={rtl(entry.title)}>{entry.title}</Text>
          {entry.place ? (
            <Text className="text-xs text-muted" numberOfLines={1}>
              <Icon sf="mappin" ion="location-outline" size={11} color={Palette.muted} /> {entry.place}
            </Text>
          ) : null}
          {entry.notes ? <Text className="text-xs text-muted" style={rtl(entry.notes)}>{entry.notes}</Text> : null}
        </View>
        {isFamily && entry.family_only ? (
          <View className="flex-row items-center gap-1 self-start rounded-full bg-pending px-2 py-1">
            <Icon sf="lock.fill" ion="lock-closed" size={10} color={Palette.muted} />
            <Text className="text-[11px] text-muted">Family only</Text>
          </View>
        ) : null}
      </RNPressable>
      {open ? <PlanForm initial={entry} isFamily={isFamily} onSubmit={async (p) => { await onSave(p); setOpen(false); }} onRemove={onRemove} /> : null}
    </View>
  );
}

export function PlanForm({ initial, isFamily, defaultDay, onSubmit, onRemove }: { initial?: PlanEntry; isFamily: boolean; defaultDay?: string; onSubmit: (p: Record<string, unknown>) => Promise<void>; onRemove?: () => Promise<void> }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [day, setDay] = useState(initial?.day ?? defaultDay ?? '');
  const [time, setTime] = useState(initial?.time ?? '');
  const [place, setPlace] = useState(initial?.place ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [familyOnly, setFamilyOnly] = useState(initial?.family_only ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ title: title.trim(), day: day.trim(), time: time.trim(), place: place.trim(), notes: notes.trim(), ...(isFamily ? { familyOnly } : {}) });
      if (!initial) {
        setTitle('');
        setTime('');
        setPlace('');
        setNotes('');
        setFamilyOnly(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View className="gap-3 pb-3">
      <Field label="What’s happening" value={title} onChangeText={setTitle} placeholder="Meet at the Old Town clock" />
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Field label="Day" value={day} onChangeText={setDay} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
        </View>
        <View className="w-[96px]">
          <Field label="Time" value={time} onChangeText={setTime} placeholder="10:00" keyboardType="numbers-and-punctuation" />
        </View>
      </View>
      <Field label="Where" value={place} onChangeText={setPlace} placeholder="Optional" />
      <Field label="Notes for everyone" value={notes} onChangeText={setNotes} placeholder="Optional" />
      {isFamily ? (
        <Pressable onPress={() => setFamilyOnly((b) => !b)} accessibilityRole="checkbox" accessibilityState={{ checked: familyOnly }} className="flex-row items-center gap-2 self-start">
          <Icon sf={familyOnly ? 'checkmark.square.fill' : 'square'} ion={familyOnly ? 'checkbox' : 'square-outline'} size={20} color={familyOnly ? Palette.forest : Palette.muted} />
          <Text className="text-[14px] text-foreground">Keep this for our family only</Text>
        </Pressable>
      ) : null}
      <ErrorNote message={error} />
      <View className="flex-row gap-2">
        {onRemove ? <PaperButton tone="sage" label="Remove" onPress={() => onRemove().catch((e) => setError(e instanceof Error ? e.message : ''))} className="flex-1" /> : null}
        <PaperButton label={initial ? 'Save' : 'Add to plan'} busy={busy} disabled={!title.trim()} onPress={submit} className="flex-1" />
      </View>
    </View>
  );
}
