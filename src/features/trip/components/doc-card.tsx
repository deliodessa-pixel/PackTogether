import { Alert, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Image } from '@/components/image';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { useTripStore } from '../store/trip-store';
import type { TripDocument } from '../types';
import { docIcon } from '../utils';
import { Panel } from './panel';

export const docImages: Record<string, number> = {
  prague: require('@/assets/images/prague-hotel.jpg'),
  windsor: require('@/assets/images/windsor-resort.jpg'),
};

function openDoc(doc: TripDocument) {
  const deleteDocument = useTripStore.getState().deleteDocument;
  Alert.alert(doc.title, [doc.subtitle, ...doc.lines].filter(Boolean).join('\n'), [
    { text: 'Remove', style: 'destructive', onPress: () => deleteDocument(doc.id) },
    { text: 'Done', style: 'cancel' },
  ]);
}

/** The red PDF row inside a wallet card. */
export function PdfRow({ name, size }: { name: string; size: string | null }) {
  return (
    <View className="flex-row items-center gap-3 rounded-xl border border-border bg-field px-3 py-2.5">
      <View className="h-8 w-7 items-center justify-center rounded-md" style={{ backgroundColor: '#D9573E' }}>
        <Text className="text-[8px] font-bold text-white">PDF</Text>
      </View>
      <View className="flex-1">
        <Text className="text-sm text-foreground" numberOfLines={1}>{name}</Text>
        {size ? <Text className="text-xs text-muted">{size}</Text> : null}
      </View>
      <Icon sf="arrow.down.to.line" ion="download-outline" size={18} color={Palette.ink} />
    </View>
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
        {doc.placeholder ? <SampleNote /> : doc.file_name ? <PdfRow name={doc.file_name} size={doc.file_size} /> : null}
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
          ) : doc.file_name ? (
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
      {doc.placeholder ? <SampleNote /> : doc.file_name ? <PdfRow name={doc.file_name} size={doc.file_size} /> : null}
    </Panel>
  );
}
