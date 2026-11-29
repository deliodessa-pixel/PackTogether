import { router, useLocalSearchParams } from 'expo-router';
import { Switch } from 'heroui-native';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { Chip } from '@/features/trip/components/chips';
import { ErrorNote, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { type ExportFormat, FORMATS } from '@/features/trip/export/build-export';
import { shareExport } from '@/features/trip/export/share-export';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';
import type { Category } from '@/features/trip/types';
import { CATEGORIES, categoryLabel, travelerIcon, travelerName } from '@/features/trip/utils';

type Scope = 'all' | 'person' | 'category' | 'unpacked' | 'shopping';
const SCOPES: { key: Scope; label: string }[] = [
  { key: 'all', label: 'Whole family' },
  { key: 'person', label: 'One person' },
  { key: 'category', label: 'One category' },
  { key: 'unpacked', label: 'Not packed yet' },
  { key: 'shopping', label: 'Shopping list' },
];
const FORMAT_KEYS = ['pdf', 'docx', 'txt', 'md', 'csv'] as const satisfies readonly ExportFormat[];

function Toggle({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View className="flex-row items-center gap-3 py-3">
      <View className="flex-1 gap-0.5">
        <Text className="text-[15px] text-foreground">{label}</Text>
        <Text className="text-xs text-muted">{hint}</Text>
      </View>
      <Switch isSelected={value} onSelectedChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

export default function ExportScreen() {
  const data = useTrip();
  const params = useLocalSearchParams<{ scope?: string; person?: string }>();
  const travelers = data?.travelers ?? [];
  const [scope, setScope] = useState<Scope>(SCOPES.some((s) => s.key === params.scope) ? (params.scope as Scope) : 'all');
  const [person, setPerson] = useState(params.person && params.person !== 'all' ? params.person : travelers[0]?.id ?? '');
  const [category, setCategory] = useState<Category>('clothes');
  const [format, setFormat] = useState<ExportFormat>('pdf');
  const [notes, setNotes] = useState(true);
  const [docs, setDocs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!data) return <View className="flex-1 bg-background" />;

  const items = data.items.filter((i) => {
    if (scope === 'person') return i.traveler_id === person;
    if (scope === 'category') return i.category === category;
    if (scope === 'unpacked') return !i.packed;
    if (scope === 'shopping') return i.shopping !== 'none' && !i.packed;
    return true;
  });
  const title =
    scope === 'person' ? `${travelerName(travelers, person)}'s packing list`
    : scope === 'category' ? `${categoryLabel(category)} – ${data.trip.name}`
    : scope === 'unpacked' ? `Still to pack – ${data.trip.name}`
    : scope === 'shopping' ? `Shopping list – ${data.trip.name}`
    : `${data.trip.name} packing list`;
  const people = new Set(items.map((i) => i.traveler_id)).size;

  const share = async () => {
    setBusy(true);
    setError(null);
    try {
      await shareExport(format, {
        trip: data.trip,
        title,
        travelers,
        items,
        includeNotes: notes,
        documents: docs ? data.documents.filter((d) => !d.placeholder) : [],
      });
      Presets.System.notificationSuccess();
    } catch (e) {
      setError(e instanceof Error && e.message.includes('Sharing') ? e.message : 'Couldn’t create the file. Try another format or try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5" showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center justify-between">
          <Text className="font-serif text-[26px] text-foreground">Export list</Text>
          <Pressable onPress={() => router.back()} accessibilityLabel="Close" hitSlop={8} className="size-9 items-center justify-center rounded-full bg-surface-secondary">
            <Icon sf="xmark" ion="close" size={15} color={Palette.ink} />
          </Pressable>
        </View>

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">What to export</Text>
          <View className="flex-row flex-wrap gap-2">
            {SCOPES.map((s) => (
              <Chip key={s.key} label={s.label} selected={scope === s.key} onPress={() => setScope(s.key)} />
            ))}
          </View>
        </View>

        {scope === 'person' ? (
          <View className="gap-2">
            <Text className="text-[13px] font-medium text-muted">Whose list</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
              {travelers.map((t) => (
                <Chip key={t.id} label={t.name} icon={travelerIcon(t.kind)} selected={person === t.id} onPress={() => setPerson(t.id)} />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {scope === 'category' ? (
          <View className="gap-2">
            <Text className="text-[13px] font-medium text-muted">Category</Text>
            <View className="flex-row flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <Chip key={c.key} label={c.label} icon={c} selected={category === c.key} onPress={() => setCategory(c.key)} />
              ))}
            </View>
          </View>
        ) : null}

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">Format</Text>
          <View className="flex-row flex-wrap gap-2">
            {FORMAT_KEYS.map((f) => (
              <Chip key={f} label={FORMATS[f].label} selected={format === f} onPress={() => setFormat(f)} />
            ))}
          </View>
        </View>

        <Panel className="py-1">
          <Toggle label="Include notes" hint="Anything that looks like a passport or booking number is hidden." value={notes} onChange={setNotes} />
          <View className="h-px bg-separator" />
          <Toggle label="Include bookings" hint="Off by default. Adds only booking titles and dates, never files or passport details." value={docs} onChange={setDocs} />
        </Panel>

        <Panel tone="sage" className="flex-row items-center gap-3">
          <Icon sf="doc.text" ion="document-text-outline" size={22} color={Palette.sageInk} />
          <View className="flex-1">
            <Text className="font-serif text-[16px] text-sage-ink" numberOfLines={2}>{title}</Text>
            <Text className="text-[13px] text-sage-ink">
              {items.length} item{items.length === 1 ? '' : 's'}{people > 1 ? ` · ${people} people` : ''} · categories, quantities and packed & bought status
            </Text>
          </View>
        </Panel>

        <ErrorNote message={error} />
        <PaperButton label={`Share ${FORMATS[format].label}`} icon={{ sf: 'square.and.arrow.up', ion: 'share-outline' }} onPress={share} busy={busy} disabled={!items.length} />
        {!items.length ? <Text className="text-center text-[13px] text-muted">Nothing matches this choice yet.</Text> : null}
      </ScrollView>
    </View>
  );
}
