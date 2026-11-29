import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';
import { useTripStore } from '@/features/trip/store/trip-store';

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export default function EditTripSheet() {
  const data = useTrip();
  const updateTrip = useTripStore((s) => s.updateTrip);
  const [name, setName] = useState(data?.trip.name ?? '');
  const [start, setStart] = useState(data?.trip.start_date ?? '');
  const [end, setEnd] = useState(data?.trip.end_date ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!isDate(start) || !isDate(end) || end < start) {
      setError('Write the dates like 2026-12-03, with the last day after the first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateTrip({ name: name.trim(), startDate: start, endDate: end });
      router.back();
    } catch {
      setError('Couldn’t save. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5">
        <Text className="font-serif text-[24px] text-foreground">Trip details</Text>
        <Field label="Trip name" value={name} onChangeText={setName} />
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Field label="First day" value={start} onChangeText={setStart} keyboardType="numbers-and-punctuation" />
          </View>
          <View className="flex-1">
            <Field label="Last day" value={end} onChangeText={setEnd} keyboardType="numbers-and-punctuation" />
          </View>
        </View>
        {data ? (
          <Panel tone="sage" className="gap-1">
            <Text className="text-xs text-sage-ink">Trip code for the family</Text>
            <Text className="font-serif text-[22px] tracking-[3px] text-sage-ink" selectable>{data.trip.invite_code}</Text>
          </Panel>
        ) : null}
        <ErrorNote message={error} />
        <PaperButton label="Save" onPress={save} busy={busy} disabled={!name.trim()} />
      </KeyboardAwareScrollView>
    </View>
  );
}
