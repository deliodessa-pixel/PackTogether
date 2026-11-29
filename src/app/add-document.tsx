import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated from 'react-native-reanimated';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { Chip } from '@/features/trip/components/chips';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { useTripStore } from '@/features/trip/store/trip-store';
import type { DocKind } from '@/features/trip/types';
import { DOC_FILTERS, docIcon } from '@/features/trip/utils';
import { fileType, MAX_UPLOAD, type PickedFile } from '@/features/trip/wallet/files';
import { fadeIn } from '@/lib/motion';

const KINDS = DOC_FILTERS.filter((f) => f.key !== 'all') as { key: DocKind; label: string }[];

const sizeLabel = (n?: number) => (!n ? '' : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const titleFrom = (name: string) => name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 60);

function SourceButton({ label, sf, ion, onPress }: { label: string; sf: string; ion: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} className="flex-1 flex-row items-center justify-center gap-2 rounded-full border border-border bg-surface py-3">
      <Icon sf={sf} ion={ion} size={16} color={Palette.sageInk} />
      <Text className="text-[14px] font-medium text-sage-ink">{label}</Text>
    </Pressable>
  );
}

export default function AddDocumentSheet() {
  const addDocument = useTripStore((s) => s.addDocument);
  const uploadDocument = useTripStore((s) => s.uploadDocument);
  const canUpload = useTripStore((s) => s.data?.access?.canUpload ?? false);
  const [kind, setKind] = useState<DocKind>('flight');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [file, setFile] = useState<PickedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accept = (p: { uri: string; name: string; mimeType?: string | null; size?: number | null }) => {
    const mimeType = fileType(p.name, p.mimeType);
    if (!mimeType) return setError('Choose a PDF or a photo (JPEG, PNG, HEIC or WebP).');
    if (p.size && p.size > MAX_UPLOAD) return setError('That file is over 15 MB. Try a smaller copy.');
    setError(null);
    setFile({ uri: p.uri, name: p.name, mimeType, size: p.size ?? undefined });
    if (!title.trim()) setTitle(titleFrom(p.name));
  };

  const pickFile = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    const a = res.canceled ? null : res.assets[0];
    if (a) accept({ uri: a.uri, name: a.name, mimeType: a.mimeType, size: a.size });
  };

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    const a = res.canceled ? null : res.assets[0];
    if (a) accept({ uri: a.uri, name: a.fileName ?? `Photo-${Date.now()}.jpg`, mimeType: a.mimeType, size: a.fileSize });
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (file) await uploadDocument({ kind, title: title.trim(), details: details.trim(), file });
      else await addDocument({ kind, title: title.trim(), details: details.trim(), fileName: '' });
      Presets.System.notificationSuccess();
      router.back();
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(msg && !msg.startsWith('Could not reach') ? msg : 'Couldn’t save it. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5">
        <Text className="font-serif text-[24px] text-foreground">Add a document</Text>
        <View className="flex-row flex-wrap gap-2">
          {KINDS.map((k) => (
            <Chip key={k.key} label={k.label} icon={docIcon(k.key, '')} selected={kind === k.key} onPress={() => setKind(k.key)} />
          ))}
        </View>
        <Field label="Title" value={title} onChangeText={setTitle} placeholder="Return flight to Kyiv" />
        <Field label="Details" value={details} onChangeText={setDetails} placeholder="Dec 11 · LH 1490 · Seats 14A–D" multiline className="min-h-[88px] rounded-xl border border-field-border bg-field px-4 py-3.5 text-base text-foreground" textAlignVertical="top" />

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">File</Text>
          {!canUpload ? (
            <Panel tone="peach" className="flex-row items-start gap-3">
              <Icon sf="lock.fill" ion="lock-closed" size={18} color={Palette.peachInk} />
              <Text className="flex-1 text-[13px] leading-5 text-peach-ink">
                Uploading PDFs and photos is part of Explore. On Pack you can still save the booking details here and tick documents off in the packing list.
              </Text>
            </Panel>
          ) : file ? (
            <Animated.View entering={fadeIn}>
              <Panel className="flex-row items-center gap-3 py-3">
                <View className="size-10 items-center justify-center rounded-xl bg-blush">
                  <Icon sf={file.mimeType === 'application/pdf' ? 'doc.richtext' : 'photo'} ion={file.mimeType === 'application/pdf' ? 'document-text' : 'image'} size={18} color={Palette.peachInk} />
                </View>
                <View className="flex-1">
                  <Text className="text-[15px] font-medium text-foreground" numberOfLines={1}>{file.name}</Text>
                  <Text className="text-xs text-muted">{sizeLabel(file.size) || 'Ready to upload'} · stored privately for this trip</Text>
                </View>
                <Pressable onPress={() => setFile(null)} accessibilityLabel="Remove file" hitSlop={8} className="size-8 items-center justify-center rounded-full bg-surface-secondary">
                  <Icon sf="xmark" ion="close" size={13} color={Palette.ink} />
                </Pressable>
              </Panel>
            </Animated.View>
          ) : (
            <View className="flex-row gap-2">
              <SourceButton label="Choose PDF or file" sf="doc.badge.plus" ion="document-attach-outline" onPress={pickFile} />
              <SourceButton label="From Photos" sf="photo.on.rectangle" ion="images-outline" onPress={pickPhoto} />
            </View>
          )}
        </View>

        <ErrorNote message={error} />
        <PaperButton label={file ? 'Upload to wallet' : 'Save to wallet'} icon={file ? { sf: 'lock.fill', ion: 'lock-closed' } : undefined} onPress={save} busy={busy} disabled={!title.trim()} />
        {canUpload ? <Text className="text-center text-xs text-muted">Only people on this trip can open files. There are no public links.</Text> : null}
      </KeyboardAwareScrollView>
    </View>
  );
}
