import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated from 'react-native-reanimated';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { fromYmd, shortDate, ymd } from '@/features/tasks/utils';
import { Chip } from '@/features/trip/components/chips';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { useTripStore } from '@/features/trip/store/trip-store';
import type { DocKind, EntryType } from '@/features/trip/types';
import { DOC_KINDS, docIcon, entryTypeOf, rtlInput } from '@/features/trip/utils';
import { ACCEPTED_LABEL, DEFAULT_MAX_MB, fileBadge, fileType, PICKER_TYPES, precheck, type PickedFile } from '@/features/trip/wallet/files';
import { cn } from '@/lib/cn';
import { fadeIn } from '@/lib/motion';

const TYPES: { key: EntryType; label: string; hint: string; sf: string; ion: string; tint: string; ink: string }[] = [
  { key: 'file', label: 'Upload File', hint: 'PDF, Word, Excel, photo', sf: 'doc.badge.plus', ion: 'document-attach-outline', tint: Palette.peach, ink: Palette.peachInk },
  { key: 'link', label: 'Save Link', hint: 'Booking or check-in page', sf: 'link', ion: 'link-outline', tint: Palette.dustySoft, ink: Palette.dustyInk },
  { key: 'address', label: 'Save Address', hint: 'Hotel, rental desk, meeting point', sf: 'mappin.and.ellipse', ion: 'location-outline', tint: Palette.sage, ink: Palette.sageInk },
  { key: 'note', label: 'Add Note', hint: 'Booking codes, reminders', sf: 'note.text', ion: 'reader-outline', tint: Palette.linen, ink: Palette.ink },
];

const sizeLabel = (n?: number) => (!n ? '' : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const titleFrom = (name: string) => name.replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 60);
const baseOf = (name: string) => name.replace(/\.[a-z0-9]{1,5}$/i, '');
const extOf = (name: string) => /\.([a-z0-9]{1,5})$/i.exec(name)?.[1] ?? '';

/** Card numbers, passwords and codes that don't belong in a shared note. */
const looksSecret = (s: string) =>
  /\b(?:\d[ -]?){13,19}\b/.test(s) || /(password|passcode|\bpin\b|\bcvv\b|\bcvc\b|пароль|סיסמה|קוד סודי)/i.test(s);

function pickOnAndroid(value: Date, onPick: (d: Date) => void) {
  DateTimePickerAndroid.open({ value, mode: 'date', onValueChange: (_e, d) => d && onPick(d) });
}

function SourceButton({ label, sf, ion, onPress }: { label: string; sf: string; ion: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} className="flex-1 flex-row items-center justify-center gap-2 rounded-full border border-border bg-surface py-3">
      <Icon sf={sf} ion={ion} size={16} color={Palette.sageInk} />
      <Text className="text-[14px] font-medium text-sage-ink">{label}</Text>
    </Pressable>
  );
}

const multiline = 'min-h-[88px] rounded-xl border border-field-border bg-field px-4 py-3.5 text-base text-foreground';

export default function AddToWalletSheet() {
  const params = useLocalSearchParams<{ id?: string; type?: EntryType; kind?: DocKind }>();
  const data = useTripStore((s) => s.data);
  const addEntry = useTripStore((s) => s.addEntry);
  const uploadDocument = useTripStore((s) => s.uploadDocument);
  const updateDocument = useTripStore((s) => s.updateDocument);
  const canUpload = data?.access?.canUpload ?? false;
  const maxMb = data?.access?.maxUploadMb ?? DEFAULT_MAX_MB;
  const editing = params.id ? data?.documents.find((d) => d.id === params.id) : undefined;

  const [type, setType] = useState<EntryType>(editing ? entryTypeOf(editing) : params.type ?? 'file');
  const [kind, setKind] = useState<DocKind>((editing?.kind as DocKind) ?? params.kind ?? 'other');
  const [title, setTitle] = useState(editing?.title ?? '');
  const [notes, setNotes] = useState(editing ? editing.notes ?? (editing.entry_type ? '' : [editing.subtitle, ...editing.lines.filter((l) => l !== editing.subtitle)].filter(Boolean).join('\n')) : '');
  const [date, setDate] = useState(editing?.entry_date ?? '');
  const [url, setUrl] = useState(editing?.url ?? '');
  const [address, setAddress] = useState(editing?.address ?? '');
  const [mapUrl, setMapUrl] = useState(editing?.map_url ?? '');
  const [coords, setCoords] = useState(editing?.lat != null && editing?.lng != null ? `${editing.lat}, ${editing.lng}` : '');
  const [fileName, setFileName] = useState(editing?.file_name ? baseOf(editing.file_name) : '');
  const [file, setFile] = useState<PickedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chooseType = (t: EntryType) => {
    setType(t);
    setError(null);
    if (t === 'address' && kind === 'other') setKind('address');
    if (t !== 'address' && kind === 'address') setKind('other');
  };

  const accept = (p: { uri: string; name: string; mimeType?: string | null; size?: number | null }) => {
    const problem = precheck(p, maxMb);
    if (problem) return setError(problem);
    setError(null);
    setFile({ uri: p.uri, name: p.name, mimeType: fileType(p.name, p.mimeType), size: p.size ?? undefined });
    if (!title.trim()) setTitle(titleFrom(p.name));
  };

  const pickFile = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: PICKER_TYPES, copyToCacheDirectory: true, multiple: false });
    const a = res.canceled ? null : res.assets[0];
    if (a) accept({ uri: a.uri, name: a.name, mimeType: a.mimeType, size: a.size });
  };

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    const a = res.canceled ? null : res.assets[0];
    if (a) accept({ uri: a.uri, name: a.fileName ?? `Photo ${ymd(new Date())}.jpg`, mimeType: a.mimeType, size: a.fileSize });
  };

  const parsedCoords = () => {
    if (!coords.trim()) return { lat: null, lng: null };
    const m = /^\s*(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)\s*$/.exec(coords);
    if (!m) return null;
    return { lat: Number(m[1]!.replace(',', '.')), lng: Number(m[2]!.replace(',', '.')) };
  };

  const ready =
    !!title.trim() &&
    (type !== 'link' || !!url.trim()) &&
    (type !== 'address' || !!address.trim()) &&
    (type !== 'file' || !!editing || (!!file && canUpload));

  const save = async () => {
    setError(null);
    const common = { kind, title: title.trim(), notes: notes.trim(), date: date || null };
    let extra = {};
    if (type === 'link') extra = { url: url.trim() };
    if (type === 'address') {
      const c = parsedCoords();
      if (!c) return setError('Write coordinates as latitude, longitude, like 50.087, 14.421. Or leave them empty.');
      extra = { address: address.trim(), mapUrl: mapUrl.trim(), lat: c.lat, lng: c.lng };
    }
    setBusy(true);
    try {
      if (editing) {
        await updateDocument(editing.id, { ...common, ...extra, ...(editing.has_file && fileName.trim() ? { fileName: fileName.trim() } : {}) });
      } else if (type === 'file' && file) {
        await uploadDocument({ ...common, file });
      } else if (type !== 'file') {
        await addEntry({ type, ...common, ...extra });
      }
      Presets.System.notificationSuccess();
      router.back();
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(msg || 'Couldn’t save it. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const meta = TYPES.find((t) => t.key === type)!;
  const kinds = type === 'address' ? DOC_KINDS : DOC_KINDS.filter((k) => k.key !== 'address' || kind === 'address');
  const custom = !!date;

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5">
        <Text className="font-serif text-[24px] text-foreground">{editing ? `Edit ${meta.label.split(' ')[1]!.toLowerCase()}` : 'Add to wallet'}</Text>

        {!editing ? (
          <View className="flex-row flex-wrap gap-2.5">
            {TYPES.map((t) => {
              const on = t.key === type;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => chooseType(t.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={t.label}
                  style={{ backgroundColor: on ? t.tint : undefined, borderColor: on ? t.ink : undefined }}
                  className={cn('w-[48.5%] gap-1.5 rounded-2xl border px-3.5 py-3', on ? 'border-[1.5px]' : 'border-border bg-surface')}>
                  <View className="flex-row items-center justify-between">
                    <Icon sf={t.sf} ion={t.ion} size={20} color={t.ink} />
                    {on ? <Icon sf="checkmark.circle.fill" ion="checkmark-circle" size={16} color={t.ink} /> : null}
                  </View>
                  <Text className="text-[15px] font-semibold text-foreground">{t.label}</Text>
                  <Text className="text-xs text-muted" numberOfLines={1}>{t.hint}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {type === 'file' && !editing ? (
          <View className="gap-2">
            {!canUpload ? (
              <Panel tone="peach" className="flex-row items-start gap-3">
                <Icon sf="lock.fill" ion="lock-closed" size={18} color={Palette.peachInk} />
                <Text className="flex-1 text-[13px] leading-5 text-peach-ink">
                  Uploading files is part of Explore. On Pack you can still save links, addresses and notes here.
                </Text>
              </Panel>
            ) : file ? (
              <Animated.View entering={fadeIn}>
                <Panel className="flex-row items-center gap-3 py-3">
                  <View className="h-10 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: fileBadge(file.mimeType, file.name).color }}>
                    <Text className="text-[9px] font-bold text-white">{fileBadge(file.mimeType, file.name).badge}</Text>
                  </View>
                  <View className="flex-1">
                    <Text className="text-[15px] font-medium text-foreground" numberOfLines={1} style={rtlInput(file.name)}>{file.name}</Text>
                    <Text className="text-xs text-muted">{sizeLabel(file.size) || 'Ready to upload'} · stored privately for this trip</Text>
                  </View>
                  <Pressable onPress={() => setFile(null)} accessibilityLabel="Remove file" hitSlop={8} className="size-8 items-center justify-center rounded-full bg-surface-secondary">
                    <Icon sf="xmark" ion="close" size={13} color={Palette.ink} />
                  </Pressable>
                </Panel>
              </Animated.View>
            ) : (
              <>
                <View className="flex-row gap-2">
                  <SourceButton label="Choose a file" sf="folder" ion="folder-open-outline" onPress={pickFile} />
                  <SourceButton label="From Photos" sf="photo.on.rectangle" ion="images-outline" onPress={pickPhoto} />
                </View>
                <Text className="text-xs text-muted">{ACCEPTED_LABEL}. Up to {maxMb} MB.</Text>
              </>
            )}
          </View>
        ) : null}

        <Field label="Title" value={title} onChangeText={setTitle} style={rtlInput(title)} placeholder={type === 'link' ? 'Online check-in' : type === 'address' ? 'Hotel' : type === 'note' ? 'Car rental pickup' : 'Rental voucher'} />

        {type === 'file' && editing?.has_file ? (
          <View className="gap-1">
            <Field label="File name" value={fileName} onChangeText={setFileName} style={rtlInput(fileName)} autoCorrect={false} />
            <Text className="text-xs text-muted">Downloads as “{(fileName.trim() || 'document')}.{extOf(editing.file_name ?? '') || 'pdf'}”. The file itself doesn’t change.</Text>
          </View>
        ) : null}

        {type === 'link' ? (
          <View className="gap-1">
            <Field label="Link" value={url} onChangeText={setUrl} placeholder="https://" autoCapitalize="none" autoCorrect={false} keyboardType="url" textContentType="URL" />
            <Text className="text-xs text-muted">Saved as a link only. Nothing is opened or downloaded until you tap it.</Text>
          </View>
        ) : null}

        {type === 'address' ? (
          <>
            <Field label="Address" value={address} onChangeText={setAddress} style={rtlInput(address)} placeholder="Street, number, city" multiline className={multiline} textAlignVertical="top" />
            <Field label="Map link (optional)" value={mapUrl} onChangeText={setMapUrl} placeholder="Paste a Google or Apple Maps link" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
            <Field label="Coordinates (optional)" value={coords} onChangeText={setCoords} placeholder="50.0875, 14.4213" autoCapitalize="none" autoCorrect={false} keyboardType="numbers-and-punctuation" />
          </>
        ) : null}

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">Category</Text>
          <View className="flex-row flex-wrap gap-2">
            {kinds.map((k) => (
              <Chip key={k.key} label={k.short} icon={docIcon(k.key, '')} selected={kind === k.key} onPress={() => setKind(k.key)} />
            ))}
          </View>
        </View>

        {type !== 'address' ? (
          <View className="gap-2">
            <Text className="text-[13px] font-medium text-muted">Date (optional)</Text>
            <View className="flex-row flex-wrap items-center gap-2">
              <Chip label="No date" tone="dusty" selected={!custom} onPress={() => setDate('')} />
              {Platform.OS === 'android' ? (
                <Chip label={custom ? shortDate(date) : 'Pick a date'} tone="dusty" selected={custom} icon={{ sf: 'calendar', ion: 'calendar-outline' }} onPress={() => pickOnAndroid(date ? fromYmd(date) : new Date(), (d) => setDate(ymd(d)))} />
              ) : null}
              {Platform.OS === 'ios' ? (
                <View className={custom ? 'rounded-full bg-dusty px-1' : ''}>
                  <DateTimePicker value={date ? fromYmd(date) : new Date()} mode="date" display="compact" accentColor={Palette.forest} onValueChange={(_e, d) => d && setDate(ymd(d))} />
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        <View className="gap-2">
          <Field
            label={type === 'note' ? 'Note' : 'Notes (optional)'}
            value={notes}
            onChangeText={setNotes}
            style={rtlInput(notes)}
            placeholder={type === 'note' ? 'Pickup at Terminal 2, desk opens 8:00' : 'Booking number, who to call'}
            multiline
            className={multiline}
            textAlignVertical="top"
          />
          {type === 'note' || looksSecret(notes) ? (
            <View className={cn('flex-row items-start gap-2 rounded-xl px-3 py-2.5', looksSecret(notes) ? 'bg-peach' : 'bg-surface-secondary')}>
              <Icon sf="exclamationmark.shield" ion="shield-outline" size={15} color={looksSecret(notes) ? Palette.peachInk : Palette.muted} />
              <Text className={cn('flex-1 text-xs leading-[18px]', looksSecret(notes) ? 'text-peach-ink' : 'text-muted')}>
                {looksSecret(notes)
                  ? 'This looks like a password or card number. Everyone on the trip can read wallet notes, so leave secrets out.'
                  : 'Everyone on the trip can read this. Don’t store passwords, card details or other secrets.'}
              </Text>
            </View>
          ) : null}
        </View>

        <ErrorNote message={error} />
        <PaperButton
          label={editing ? 'Save changes' : type === 'file' ? 'Upload to wallet' : 'Save to wallet'}
          icon={type === 'file' && !editing ? { sf: 'lock.fill', ion: 'lock-closed' } : undefined}
          onPress={save}
          busy={busy}
          disabled={!ready}
        />
        {type === 'file' && canUpload && !editing ? <Text className="text-center text-xs text-muted">Only people on this trip can open files. There are no public links.</Text> : null}
      </KeyboardAwareScrollView>
    </View>
  );
}
