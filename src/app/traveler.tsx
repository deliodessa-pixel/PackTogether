import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Presets } from 'react-native-pulsar';

import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { ErrorNote, PaperButton } from '@/features/trip/components/form';
import { draftFrom, draftProblem, draftToInput, newDraft, StarterPicker, TravelerFields, type TravelerDraft } from '@/features/trip/components/traveler-fields';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';
import { useTripStore } from '@/features/trip/store/trip-store';
import type { StarterChoice } from '@/features/trip/types';
import { confirmDelete } from '@/lib/confirm';

/** Add a traveler, or edit one (?id=…). Family-only: companions never reach this. */
export default function TravelerSheet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const data = useTrip();
  const addTraveler = useTripStore((s) => s.addTraveler);
  const updateTraveler = useTripStore((s) => s.updateTraveler);
  const removeTraveler = useTripStore((s) => s.removeTraveler);
  const existing = id ? data?.travelers.find((t) => t.id === id) : undefined;
  const [draft, setDraft] = useState<TravelerDraft>(() => (existing ? draftFrom(existing) : newDraft()));
  const [starter, setStarter] = useState<StarterChoice>(existing ? 'empty' : 'personal');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!data) return <View className="flex-1 bg-background" />;
  const ownItems = existing ? data.items.filter((i) => i.traveler_id === existing.id).length : 0;
  const onlyOne = data.travelers.length <= 1;

  const save = async () => {
    const problem = draftProblem(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (existing) await updateTraveler(existing.id, { ...draftToInput(draft), starter });
      else await addTraveler({ ...draftToInput(draft), starter });
      Presets.System.notificationSuccess();
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That wasn’t saved. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (!existing) return;
    confirmDelete({
      title: `Remove ${existing.name}?`,
      message: ownItems
        ? `Their packing list (${ownItems} ${ownItems === 1 ? 'item' : 'items'}) is removed too. Things they were handling go back to “No one yet”.`
        : 'Things they were handling go back to “No one yet”.',
      confirmLabel: 'Remove',
      onConfirm: async () => {
        try {
          await removeTraveler(existing.id);
          router.back();
        } catch (e) {
          setError(e instanceof Error ? e.message : 'They weren’t removed. Try again.');
        }
      },
    });
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5">
        <View className="gap-1">
          <Text className="font-serif text-[24px] text-foreground">{existing ? `Edit ${existing.name}` : 'Add a traveler'}</Text>
          <Text className="text-[14px] text-muted">Only your family sees this. Travel companions never do.</Text>
        </View>
        <TravelerFields draft={draft} onChange={setDraft} autoFocus={!existing} />
        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">{existing ? 'Add packing suggestions?' : 'Their packing list'}</Text>
          <StarterPicker value={starter} onChange={setStarter} options={existing ? ['empty', 'personal', 'basic'] : undefined} />
          {existing ? <Text className="text-xs text-muted">Only items they don’t already have are added, and none are ticked off.</Text> : null}
        </View>
        <ErrorNote message={error} />
        <PaperButton label={existing ? 'Save changes' : 'Add traveler'} onPress={save} busy={busy} disabled={!draft.name.trim()} />
        {existing && !onlyOne ? (
          <Pressable onPress={remove} accessibilityRole="button" className="items-center py-2">
            <Text className="text-[14px] font-medium" style={{ color: Palette.alert }}>Remove from trip</Text>
          </Pressable>
        ) : null}
      </KeyboardAwareScrollView>
    </View>
  );
}
