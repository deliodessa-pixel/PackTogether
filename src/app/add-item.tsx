import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Segmented } from '@/components/segmented';
import { Chip } from '@/features/trip/components/chips';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';
import { useTripStore } from '@/features/trip/store/trip-store';
import type { Category, ItemStatus } from '@/features/trip/types';
import { CATEGORIES, travelerIcon } from '@/features/trip/utils';

const STATUSES = ['not_ready', 'packed', 'need'] as const satisfies readonly ItemStatus[];

export default function AddItemSheet() {
  const data = useTrip();
  const addItem = useTripStore((s) => s.addItem);
  const params = useLocalSearchParams<{ travelerId?: string; category?: string; status?: string }>();
  const travelers = data?.travelers ?? [];

  const [travelerId, setTravelerId] = useState(params.travelerId || travelers[0]?.id || '');
  const [category, setCategory] = useState<Category>((CATEGORIES.find((c) => c.key === params.category)?.key ?? 'clothes') as Category);
  const [status, setStatus] = useState<(typeof STATUSES)[number]>(params.status === 'need' ? 'need' : 'not_ready');
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await addItem({ travelerId, category, name: name.trim(), qty: Math.max(1, parseInt(qty, 10) || 1), status });
      router.back();
    } catch {
      setError('Couldn’t add it. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pt-6 pb-safe-offset-4 gap-5">
        <Text className="font-serif text-[24px] text-foreground">Add an item</Text>

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">For</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
            {travelers.map((t) => (
              <Chip key={t.id} label={t.name} icon={travelerIcon(t.kind)} selected={travelerId === t.id} onPress={() => setTravelerId(t.id)} />
            ))}
          </ScrollView>
        </View>

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">Category</Text>
          <View className="flex-row flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <Chip key={c.key} label={c.label} icon={c} selected={category === c.key} onPress={() => setCategory(c.key)} />
            ))}
          </View>
        </View>

        <View className="flex-row gap-3">
          <View className="flex-1">
            <Field label="What" value={name} onChangeText={setName} placeholder="Wool socks" autoFocus returnKeyType="done" />
          </View>
          <View className="w-20">
            <Field label="How many" value={qty} onChangeText={setQty} keyboardType="number-pad" />
          </View>
        </View>

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">Status</Text>
          <Segmented values={STATUSES} labels={['Not ready', 'Packed', 'Need to buy']} value={status} onChange={setStatus} />
        </View>

        <ErrorNote message={error} />
        <PaperButton label="Add to the list" onPress={save} busy={busy} disabled={!name.trim() || !travelerId} />
      </KeyboardAwareScrollView>
    </View>
  );
}
