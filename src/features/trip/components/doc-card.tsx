import { Alert, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Image } from '@/components/image';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { useTripStore } from '../store/trip-store';
import { openWalletFile } from '../wallet/files';
import type { TripDocument } from '../types';
import { docIcon } from '../utils';
import { Panel } from './panel';

export const docImages: Record<string, number> = {
  prague: require('@/assets/images/prague-hotel.jpg'),
  windsor: require('@/assets/images/windsor-resort.jpg'),
};

/** Downloads the private file for this member and opens the system sheet to view, save or share it. */
export async function openFile(doc: TripDocument) {
  const tripId = useTripStore.getState().data?.trip.id;
  if (!tripId || !doc.has_file) return;
  try {
    await openWalletFile(tripId, doc);
  } catch {
    Alert.alert('Couldn’t open the file', 'Check your connection and try again.');
  }
}

function confirmRemove(doc: TripDocument) {
  const deleteDocument = useTripStore.getState().deleteDocument;
  Alert.alert(
    `Remove “${doc.title}”?`,
    doc.has_file ? 'The file is deleted from the trip for everyone. This can’t be undone.' : 'It’s removed from the wallet for everyone.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => deleteDocument(doc.id) },
    ],
  );
}

function openDoc(doc: TripDocument) {
  const body = [doc.subtitle, ...doc.lines.filter((l) => l !== doc.subtitle)].filter(Boolean).join('\n');
  Alert.alert(doc.title, body || undefined, [
    ...(doc.has_file ? [{ text: 'Open or share file', onPress: () => openFile(doc) }] : []),
    { text: 'Remove', style: 'destructive' as const, onPress: () => confirmRemove(doc) },
    { text: 'Done', style: 'cancel' as const },
  ]);
}

/** The file row inside a wallet card. A stored file opens on tap; a bare name is only a label. */
export function PdfRow({ doc }: { doc: TripDocument }) {
  const image = (doc.mime ?? '').startsWith('image/');
  const stored = !!doc.has_file;
  const row = (
    <View className="flex-row items-center gap-3 rounded-xl border border-border bg-field px-3 py-2.5">
      <View className="h-8 w-7 items-center justify-center rounded-md" style={{ backgroundColor: image ? '#5E8A6E' : '#D9573E' }}>
        <Text className="text-[8px] font-bold text-white">{image ? 'IMG' : 'PDF'}</Text>
      </View>
      <View className="flex-1">
        <Text className="text-sm text-foreground" numberOfLines={1}>{doc.file_name}</Text>
        <Text className="text-xs text-muted">{stored ? [doc.file_size, 'Private to this trip'].filter(Boolean).join(' · ') : 'File name only · nothing uploaded'}</Text>
      </View>
      {stored ? <Icon sf="square.and.arrow.up" ion="share-outline" size={18} color={Palette.ink} /> : null}
    </View>
  );
  if (!stored) return row;
  return (
    <Pressable onPress={() => openFile(doc)} accessibilityRole="button" accessibilityLabel={`Open ${doc.file_name}`}>
      {row}
    </Pressable>
  );
}

/** Shown instead of a file for the trip's sample bookings: nothing has been uploaded. */
export function SampleNote() {
  return (
    <View className="flex-row items-center gap-2 rounded-xl border border-dashed border-border px-3 py-2.5">
      <Icon sf="doc.badge.plus" ion="document-outline" size={16} color={Palette.muted} />
      <Text className="flex-1 text-[13px] text-muted">Sample entry · no confirmation attached</Text>
    </View>
  );
}

/** One wallet entry: icon, title, details, optional painted thumbnail, then its PDF. */
export function DocCard({ doc }: { doc: TripDocument }) {
  const icon = docIcon(doc.kind, doc.title);
  const image = doc.image ? docImages[doc.image] : undefined;
  return (
    <Pressable onPress={() => openDoc(doc)} accessibilityLabel={doc.title}>
      <Panel className="gap-3 p-3.5">
        <View className="flex-row items-start gap-3">
          <View className="w-8 pt-0.5 items-center">
            <Icon sf={icon.sf} ion={icon.ion} size={24} color={Palette.sageInk} />
          </View>
          <View className="flex-1 gap-0.5">
            <Text className="font-serif text-[17px] text-foreground">{doc.title}</Text>
            {(doc.lines.length ? doc.lines : [doc.subtitle]).filter(Boolean).map((l) => (
              <Text key={l} className="text-[13px] text-muted">{l}</Text>
            ))}
          </View>
          {image ? <Image source={image} className="h-14 w-24 rounded-lg" contentFit="cover" /> : null}
          <Icon sf="chevron.right" ion="chevron-forward" size={14} color={Palette.muted} />
        </View>
        {doc.placeholder ? <SampleNote /> : doc.file_name ? <PdfRow doc={doc} /> : null}
      </Panel>
    </Pressable>
  );
}

/** The large booking card on Packing ("Documents & Bookings"). */
export function BookingCard({ doc }: { doc: TripDocument }) {
  const toggleStar = useTripStore((s) => s.toggleStar);
  const icon = docIcon(doc.kind, doc.title);
  const image = doc.image ? docImages[doc.image] : undefined;
  return (
    <Panel className="gap-3 p-3.5">
      <View className="flex-row gap-3">
        {image ? <Image source={image} className="h-28 w-32 rounded-xl" contentFit="cover" /> : null}
        <View className="flex-1 gap-1.5">
          <View className="flex-row items-center gap-1.5">
            <Icon sf={icon.sf} ion={icon.ion} size={16} color={Palette.ink} />
            <Text className="flex-1 font-serif text-[17px] text-foreground" numberOfLines={1}>{doc.title}</Text>
            <Pressable onPress={() => toggleStar(doc)} accessibilityLabel={doc.starred ? 'Unstar' : 'Star'} hitSlop={8}>
              <Icon sf={doc.starred ? 'star.fill' : 'star'} ion={doc.starred ? 'star' : 'star-outline'} size={20} color={Palette.terracotta} />
            </Pressable>
          </View>
          <Text className="text-sm text-muted">{doc.kind === 'hotel' ? 'Hotel Confirmation' : 'Confirmation'}</Text>
          {doc.placeholder ? (
            <View className="flex-row self-start items-center gap-1 rounded-full bg-pending px-2.5 py-1">
              <Text className="text-xs font-semibold text-muted">Sample · not uploaded</Text>
            </View>
          ) : doc.has_file ? (
            <View className="flex-row self-start items-center gap-1 rounded-full bg-sage px-2.5 py-1">
              <Icon sf="checkmark" ion="checkmark" size={11} color={Palette.sageInk} />
              <Text className="text-xs font-semibold text-sage-ink">Confirmed</Text>
            </View>
          ) : null}
          {doc.lines[0] || doc.subtitle ? (
            <View className="flex-row items-center gap-1.5">
              <Icon sf="calendar" ion="calendar-outline" size={13} color={Palette.muted} />
              <Text className="flex-1 text-[13px] text-muted" numberOfLines={1}>{doc.lines[0] || doc.subtitle}</Text>
            </View>
          ) : null}
        </View>
      </View>
      {doc.placeholder ? <SampleNote /> : doc.file_name ? <PdfRow doc={doc} /> : null}
    </Panel>
  );
}
