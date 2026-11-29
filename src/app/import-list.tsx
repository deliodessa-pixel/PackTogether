import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated from 'react-native-reanimated';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { Chip } from '@/features/trip/components/chips';
import { ErrorNote, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';
import { normalizeName, parseList, type ParsedRow } from '@/features/trip/import/parse-list';
import { type ImportAdd, type ImportMerge, useTripStore } from '@/features/trip/store/trip-store';
import type { Item, ShoppingState } from '@/features/trip/types';
import { ALL_CATEGORIES, categoryLabel, isRTL, travelerIcon, travelerName } from '@/features/trip/utils';
import { cn } from '@/lib/cn';
import { fadeIn, reflow } from '@/lib/motion';

type Row = ParsedRow & { include: boolean };
type Action = 'merge' | 'skip' | 'add';
type Dup = { kind: 'existing'; item: Item } | { kind: 'import'; name: string };

const EXAMPLE = `# Clothes
- [x] Wool socks x6
- [ ] Snow pants
## To buy
- Sunscreen
- 2x Phone charger
## Toiletries
מברשת שיניים
## Документы
Паспорт ✅`;

const SHOP_NEXT: Record<ShoppingState, ShoppingState> = { none: 'need', need: 'bought', bought: 'none' };
const SHOP_LABEL: Record<ShoppingState, string> = { none: 'Have it', need: 'Need to buy', bought: 'Bought' };
const rtl = (s: string) => (isRTL(s) ? ({ writingDirection: 'rtl', textAlign: 'right' } as const) : undefined);

function Pill({ label, on, onPress, tone = 'sage' }: { label: string; on?: boolean; onPress: () => void; tone?: 'sage' | 'peach' }) {
  return (
    <Pressable
      onPress={onPress}
      className={cn('rounded-full border px-2.5 py-1', on ? (tone === 'peach' ? 'border-peach bg-peach' : 'border-sage bg-sage') : 'border-border bg-surface')}>
      <Text className={cn('text-xs font-semibold', on ? (tone === 'peach' ? 'text-peach-ink' : 'text-sage-ink') : 'text-muted')}>{label}</Text>
    </Pressable>
  );
}

export default function ImportScreen() {
  const data = useTrip();
  const importItems = useTripStore((s) => s.importItems);
  const params = useLocalSearchParams<{ travelerId?: string }>();
  const travelers = data?.travelers ?? [];
  const existing = data?.items ?? [];

  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [target, setTarget] = useState(params.travelerId || travelers[0]?.id || '');
  const [actions, setActions] = useState<Record<string, Action>>({});
  const [openCat, setOpenCat] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const read = (source: string, name?: string) => {
    const parsed = parseList(source, name);
    if (!parsed.length) {
      setError('No items found. Put one item per line, or use a CSV with an “Item” column.');
      return;
    }
    setError(null);
    setActions({});
    setRows(parsed.map((r) => ({ ...r, include: true })));
  };

  const pickFile = async () => {
    setError(null);
    const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    const asset = res.canceled ? null : res.assets[0];
    if (!asset) return;
    if (!/\.(txt|csv|md|markdown|text|tsv)$/i.test(asset.name) && !(asset.mimeType ?? '').startsWith('text/')) {
      setError('Choose a TXT, CSV or Markdown file.');
      return;
    }
    try {
      const content = await new File(asset.uri).text();
      setFileName(asset.name);
      setText(content);
      read(content, asset.name);
    } catch {
      setError('Couldn’t open that file. Try copying its text and pasting it here.');
    }
  };

  // A CSV "person" column wins over the chosen person when it names someone on the trip.
  const ownerOf = (r: Row) => {
    const p = r.person?.trim().toLowerCase();
    return (p && travelers.find((t) => t.name.toLowerCase() === p)?.id) || target;
  };

  const dupOf = (r: Row, index: number, list: Row[]): Dup | null => {
    const owner = ownerOf(r);
    const key = normalizeName(r.name);
    if (!key) return null;
    const hit = existing.find((i) => i.traveler_id === owner && normalizeName(i.name) === key);
    if (hit) return { kind: 'existing', item: hit };
    const earlier = list.slice(0, index).find((o) => o.include && ownerOf(o) === owner && normalizeName(o.name) === key);
    return earlier ? { kind: 'import', name: earlier.name } : null;
  };

  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs?.map((r) => (r.key === key ? { ...r, ...patch } : r)) ?? null);

  if (!data) return <View className="flex-1 bg-background" />;

  const plan = (rows ?? []).map((r, n, list) => {
    const dup = r.include ? dupOf(r, n, list) : null;
    const action: Action = !r.include ? 'skip' : dup ? (actions[r.key] ?? 'skip') : 'add';
    return { r, dup, action };
  });
  const adds = plan.filter((p) => p.action === 'add' || (p.action === 'merge' && p.dup?.kind === 'import'));
  const merges = plan.filter((p) => p.action === 'merge' && p.dup?.kind === 'existing');
  const dupCount = plan.filter((p) => p.dup).length;

  const run = async () => {
    const add: ImportAdd[] = adds.map(({ r }) => ({
      travelerId: ownerOf(r), category: r.category, name: r.name.trim(), qty: r.qty, packed: r.packed, shopping: r.shopping, notes: r.notes,
    }));
    const merge: ImportMerge[] = merges.map(({ r, dup }) => {
      const it = (dup as { item: Item }).item;
      return {
        id: it.id,
        qty: Math.max(it.qty, r.qty),
        packed: it.packed || r.packed,
        ...(r.shopping !== 'none' ? { shopping: r.shopping } : {}),
        ...(r.notes ? { notes: r.notes } : {}),
      };
    });
    setBusy(true);
    setError(null);
    try {
      await importItems({ add, merge });
      Presets.System.notificationSuccess();
      router.back();
    } catch {
      setError('Couldn’t import. Check your connection and try again. Nothing was changed.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = () => {
    const who = new Set(adds.map(({ r }) => ownerOf(r)));
    const lines = [
      adds.length ? `Add ${adds.length} new item${adds.length === 1 ? '' : 's'}${who.size === 1 ? ` to ${travelerName(travelers, [...who][0]!)}’s list` : ''}.` : '',
      merges.length ? `Update ${merges.length} existing item${merges.length === 1 ? '' : 's'} you chose to merge (larger quantity kept, notes added).` : '',
      'Nothing else on the list changes.',
    ].filter(Boolean);
    Alert.alert('Import these items?', lines.join('\n\n'), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Import', onPress: run },
    ]);
  };

  const header = (
    <View className="flex-row items-center justify-between">
      <Text className="font-serif text-[26px] text-foreground">{rows ? 'Check the list' : 'Import a list'}</Text>
      <Pressable onPress={() => (rows ? setRows(null) : router.back())} accessibilityLabel={rows ? 'Back' : 'Close'} hitSlop={8} className="size-9 items-center justify-center rounded-full bg-surface-secondary">
        <Icon sf={rows ? 'chevron.left' : 'xmark'} ion={rows ? 'chevron-back' : 'close'} size={15} color={Palette.ink} />
      </Pressable>
    </View>
  );

  if (!rows) {
    return (
      <View className="flex-1 bg-background">
        <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5">
          {header}
          <Text className="text-[15px] text-muted">
            Paste a list from Notes, WhatsApp or anywhere, or choose a TXT, CSV or Markdown file. English, Russian and Hebrew all work. You’ll check everything before it’s added.
          </Text>
          <TextInput
            value={text}
            onChangeText={(t) => { setText(t); setFileName(null); }}
            multiline
            placeholder={'Wool socks x6\n✅ Passport\nSunscreen (buy)\n…'}
            placeholderTextColor="#A89A8B"
            textAlignVertical="top"
            accessibilityLabel="List text"
            className="min-h-[220px] rounded-2xl border border-field-border bg-field px-4 py-3.5 text-base text-foreground"
          />
          <View className="flex-row gap-2">
            <Pressable onPress={pickFile} className="flex-1 flex-row items-center justify-center gap-2 rounded-full border border-border bg-surface py-3">
              <Icon sf="folder" ion="folder-open-outline" size={16} color={Palette.sageInk} />
              <Text className="text-[14px] font-medium text-sage-ink">Choose a file</Text>
            </Pressable>
            <Pressable onPress={() => setText(EXAMPLE)} className="flex-1 flex-row items-center justify-center gap-2 rounded-full border border-border bg-surface py-3">
              <Icon sf="text.badge.plus" ion="document-text-outline" size={16} color={Palette.sageInk} />
              <Text className="text-[14px] font-medium text-sage-ink">Use an example</Text>
            </Pressable>
          </View>
          {fileName ? <Text className="text-[13px] text-muted">From {fileName}</Text> : null}
          <ErrorNote message={error} />
          <PaperButton label="Read list" onPress={() => read(text, fileName ?? undefined)} disabled={!text.trim()} />
        </KeyboardAwareScrollView>
      </View>
    );
  }

  const included = rows.filter((r) => r.include).length;

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-4">
        {header}
        <Text className="text-[15px] text-muted">
          Found {rows.length} item{rows.length === 1 ? '' : 's'}. Fix names, categories and status, untick anything you don’t want.
        </Text>

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">Add to</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
            {travelers.map((t) => (
              <Chip key={t.id} label={t.name} icon={travelerIcon(t.kind)} selected={target === t.id} onPress={() => setTarget(t.id)} />
            ))}
          </ScrollView>
        </View>

        {dupCount ? (
          <Panel tone="peach" className="flex-row items-center gap-2 py-3">
            <Icon sf="square.on.square" ion="copy-outline" size={16} color={Palette.peachInk} />
            <Text className="flex-1 text-[13px] text-peach-ink">
              {dupCount} look{dupCount === 1 ? 's' : ''} like {dupCount === 1 ? 'an item' : 'items'} already on the list. They’re skipped unless you choose Merge or Add anyway.
            </Text>
          </Panel>
        ) : null}

        <Panel className="py-1">
          {plan.map(({ r, dup, action }, n) => (
            <Animated.View key={r.key} layout={reflow} entering={fadeIn} className={cn('gap-2 py-3', n && 'border-t border-separator', !r.include && 'opacity-50')}>
              <View className="flex-row items-center gap-2.5">
                <Pressable
                  onPress={() => update(r.key, { include: !r.include })}
                  accessibilityRole="checkbox"
                  accessibilityLabel={`Include ${r.name}`}
                  accessibilityState={{ checked: r.include }}
                  hitSlop={6}
                  className={cn('size-6 items-center justify-center rounded-md border', r.include ? 'border-accent bg-accent' : 'border-border bg-surface')}>
                  {r.include ? <Icon sf="checkmark" ion="checkmark" size={13} color={Palette.white} /> : null}
                </Pressable>
                <TextInput
                  value={r.name}
                  onChangeText={(name) => update(r.key, { name })}
                  accessibilityLabel="Item name"
                  className="flex-1 rounded-lg bg-field px-2.5 py-2 text-[15px] leading-none text-foreground"
                  style={rtl(r.name)}
                />
                <View className="flex-row items-center rounded-lg bg-field px-2">
                  <Text className="text-[13px] text-muted">×</Text>
                  <TextInput
                    value={String(r.qty)}
                    onChangeText={(q) => update(r.key, { qty: Math.max(1, Math.min(999, parseInt(q, 10) || 1)) })}
                    keyboardType="number-pad"
                    accessibilityLabel="Quantity"
                    className="w-8 py-2 text-center text-[15px] leading-none text-foreground"
                  />
                </View>
              </View>

              <View className="flex-row flex-wrap items-center gap-1.5 pl-[34px]">
                <Pill label={categoryLabel(r.category)} on onPress={() => setOpenCat(openCat === r.key ? null : r.key)} />
                <Pill label={r.packed ? 'Packed' : 'Not packed'} on={r.packed} onPress={() => update(r.key, { packed: !r.packed })} />
                <Pill label={SHOP_LABEL[r.shopping]} on={r.shopping !== 'none'} tone={r.shopping === 'need' ? 'peach' : 'sage'} onPress={() => update(r.key, { shopping: SHOP_NEXT[r.shopping] })} />
                {r.person ? <Text className="text-xs text-muted">for {travelerName(travelers, ownerOf(r)) || r.person}</Text> : null}
              </View>
              {r.notes ? <Text className="pl-[34px] text-xs text-muted" style={rtl(r.notes)}>{r.notes}</Text> : null}

              {openCat === r.key ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 pl-[34px]">
                  {ALL_CATEGORIES.map((c) => (
                    <Chip key={c.key} label={c.label} icon={c} selected={r.category === c.key} onPress={() => { update(r.key, { category: c.key }); setOpenCat(null); }} />
                  ))}
                </ScrollView>
              ) : null}

              {dup ? (
                <View className="ml-[34px] gap-2 rounded-xl bg-blush px-3 py-2.5">
                  <Text className="text-[13px] text-peach-ink">
                    {dup.kind === 'existing'
                      ? `Already on ${travelerName(travelers, dup.item.traveler_id)}’s list: ${dup.item.name}${dup.item.qty > 1 ? ` ×${dup.item.qty}` : ''}`
                      : `Listed twice in this import (“${dup.name}”)`}
                  </Text>
                  <View className="flex-row gap-1.5">
                    {(dup.kind === 'existing' ? (['merge', 'skip', 'add'] as const) : (['skip', 'add'] as const)).map((a) => (
                      <Pill key={a} label={a === 'merge' ? 'Merge' : a === 'skip' ? 'Skip' : 'Add anyway'} on={action === a} tone={a === 'skip' ? 'peach' : 'sage'} onPress={() => setActions((m) => ({ ...m, [r.key]: a }))} />
                    ))}
                  </View>
                </View>
              ) : null}
            </Animated.View>
          ))}
        </Panel>

        <ErrorNote message={error} />
        <PaperButton
          label={adds.length || merges.length ? `Import ${adds.length + merges.length} item${adds.length + merges.length === 1 ? '' : 's'}` : 'Nothing to import'}
          icon={{ sf: 'square.and.arrow.down', ion: 'download-outline' }}
          onPress={confirm}
          busy={busy}
          disabled={!included || !(adds.length || merges.length)}
        />
        <Text className="text-center text-xs text-muted">You’ll confirm before anything is added.</Text>
      </KeyboardAwareScrollView>
    </View>
  );
}
