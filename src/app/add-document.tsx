import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Chip } from '@/features/trip/components/chips';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';
import { useTripStore } from '@/features/trip/store/trip-store';
import type { DocKind } from '@/features/trip/types';
import { DOC_FILTERS, docIcon } from '@/features/trip/utils';

const KINDS = DOC_FILTERS.filter((f) => f.key !== 'all') as { key: DocKind; label: string }[];

export default function AddDocumentSheet() {
  const addDocument = useTripStore((s) => s.addDocument);
  const [kind, setKind] = useState<DocKind>('flight');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await addDocument({ kind, title: title.trim(), details: details.trim(), fileName: fileName.trim() });
      router.back();
    } catch {
      setError('Couldn’t save it. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pt-6 pb-safe-offset-4 gap-5">
        <Text className="font-serif text-[24px] text-foreground">Add a document</Text>
        <View className="flex-row flex-wrap gap-2">
          {KINDS.map((k) => (
            <Chip key={k.key} label={k.label} icon={docIcon(k.key, '')} selected={kind === k.key} onPress={() => setKind(k.key)} />
          ))}
        </View>
        <Field label="Title" value={title} onChangeText={setTitle} placeholder="Return flight to Kyiv" autoFocus />
        <Field label="Details" value={details} onChangeText={setDetails} placeholder="Dec 11 · LH 1490 · Seats 14A–D" multiline className="min-h-[88px] rounded-xl border border-field-border bg-field px-4 py-3.5 text-base text-foreground" textAlignVertical="top" />
        <Field label="File name (optional)" value={fileName} onChangeText={setFileName} placeholder="Boarding_Passes.pdf" autoCapitalize="none" />
        <ErrorNote message={error} />
        <PaperButton label="Save to wallet" onPress={save} busy={busy} disabled={!title.trim()} />
      </KeyboardAwareScrollView>
    </View>
  );
}
