import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Switch } from 'heroui-native';

import { Segmented } from '@/components/segmented';
import { Chip } from '@/features/trip/components/chips';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';
import { useTripStore } from '@/features/trip/store/trip-store';
import type { Category, ShoppingState } from '@/features/trip/types';
import { CATEGORIES, travelerIcon } from '@/features/trip/utils';

const SHOPPING = ['none', 'need', 'bought'] as const satisfies readonly ShoppingState[];

export default function AddItemSheet() {
  const data = useTrip();
  const addItem = useTripStore((s) => s.addItem);
  const params = useLocalSearchParams<{ travelerId?: string; category?: string; shopping?: string; responsibleId?: string }>();
  const travelers = data?.travelers ?? [];

  const [travelerId, setTravelerId] = useState(params.travelerId || travelers[0]?.id || '');
  const [category, setCategory] = useState<Category>((CATEGORIES.find((c) => c.key === params.category)?.key ?? 'clothes') as Category);
  const [shopping, setShopping] = useState<ShoppingState>(params.shopping === 'need' ? 'need' : 'none');
  const [packed, setPacked] = useState(false);
  const [responsibleId, setResponsibleId] = useState<string | null>(params.responsibleId || null);
  const [notes, setNotes] = useState('');
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await addItem({ travelerId, category, name: name.trim(), qty: Math.max(1, parseInt(qty, 10) || 1), packed, shopping, notes: notes.trim(), responsibleId });
      router.back();
    } catch {
      setError('Couldn’t add it. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5">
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
          <Text className="text-[13px] font-medium text-muted">Who handles it (optional)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
            <Chip label="No one yet" tone="dusty" selected={!responsibleId} onPress={() => setResponsibleId(null)} />
            {travelers.map((t) => (
              <Chip key={t.id} label={t.id === data?.meTravelerId ? `${t.name} (me)` : t.name} tone="dusty" selected={responsibleId === t.id} onPress={() => setResponsibleId(t.id)} />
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

        <Field label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Size 4, the blue one" returnKeyType="done" />

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">Shopping</Text>
          <Segmented values={SHOPPING} labels={['Have it', 'Need to buy', 'Bought']} value={shopping} onChange={setShopping} />
        </View>

        <View className="flex-row items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3">
          <Text className="text-[15px] text-foreground">Already packed</Text>
          <Switch isSelected={packed} onSelectedChange={setPacked} />
        </View>

        <ErrorNote message={error} />
        <PaperButton label="Add to the list" onPress={save} busy={busy} disabled={!name.trim() || !travelerId} />
      </KeyboardAwareScrollView>
    </View>
  );
}
