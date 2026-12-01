import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Image } from '@/components/image';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { shortDate } from '@/features/tasks/utils';
import { useTripStore } from '../store/trip-store';
import type { TripDocument } from '../types';
import { docIcon, entryTypeOf, rtlInput } from '../utils';
import { fileBadge } from '../wallet/files';
import { Panel } from './panel';

export const docImages: Record<string, number> = {
  prague: require('@/assets/images/prague-hotel.jpg'),
  windsor: require('@/assets/images/windsor-resort.jpg'),
};

export const openEntry = (doc: TripDocument) => router.push({ pathname: '/wallet-entry', params: { id: doc.id } });

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return u;
  }
};

/** The lines under an entry's title: what it points at, by type, then its date and note. */
function linesOf(doc: TripDocument) {
  const type = entryTypeOf(doc);
  if (!doc.entry_type || (!doc.notes && !doc.url && !doc.address && !doc.entry_date)) {
    return (doc.lines.length ? doc.lines : [doc.subtitle]).filter(Boolean);
  }
  const out: string[] = [];
  if (type === 'link' && doc.url) out.push(hostOf(doc.url));
  if (type === 'address' && doc.address) out.push(doc.address.split('\n')[0]!);
  if (doc.entry_date) out.push(shortDate(doc.entry_date));
  if (doc.notes) out.push(doc.notes.split('\n')[0]!);
  return out.slice(0, 2);
}

/** The file row inside a wallet card. A stored file opens its actions; a bare name is only a label. */
export function PdfRow({ doc }: { doc: TripDocument }) {
  const stored = !!doc.has_file;
  const badge = fileBadge(doc.mime, doc.file_name);
  const row = (
    <View className="flex-row items-center gap-3 rounded-xl border border-border bg-field px-3 py-2.5">
      <View className="h-8 w-7 items-center justify-center rounded-md" style={{ backgroundColor: badge.color }}>
        <Text className="text-[8px] font-bold text-white">{badge.badge}</Text>
      </View>
      <View className="flex-1">
        <Text className="text-sm text-foreground" numberOfLines={1} style={rtlInput(doc.file_name ?? '')}>{doc.file_name}</Text>
        <Text className="text-xs text-muted">{stored ? [doc.file_size, 'Private to this trip'].filter(Boolean).join(' · ') : 'File name only · nothing uploaded'}</Text>
      </View>
      {stored ? <Icon sf="arrow.up.forward.app" ion="open-outline" size={18} color={Palette.ink} /> : null}
    </View>
  );
  if (!stored) return row;
  return (
    <Pressable onPress={() => openEntry(doc)} accessibilityRole="button" accessibilityLabel={`Open ${doc.file_name}`}>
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

const TYPE_MARK = {
  link: { sf: 'link', ion: 'link-outline', label: 'Link', color: Palette.dustyInk },
  address: { sf: 'mappin', ion: 'location-outline', label: 'Address', color: Palette.sageInk },
  note: { sf: 'note.text', ion: 'reader-outline', label: 'Note', color: Palette.muted },
} as const;

/** One wallet entry: icon, title, what it holds, optional painted thumbnail, then its file. */
export function DocCard({ doc }: { doc: TripDocument }) {
  const icon = docIcon(doc.kind, doc.title);
  const image = doc.image ? docImages[doc.image] : undefined;
  const type = entryTypeOf(doc);
  const mark = type === 'file' ? null : TYPE_MARK[type];
  return (
    <Pressable onPress={() => openEntry(doc)} accessibilityLabel={doc.title}>
      <Panel className="gap-3 p-3.5">
        <View className="flex-row items-start gap-3">
          <View className="w-8 pt-0.5 items-center">
            <Icon sf={icon.sf} ion={icon.ion} size={24} color={Palette.sageInk} />
          </View>
          <View className="flex-1 gap-0.5">
            <Text className="font-serif text-[17px] text-foreground" style={rtlInput(doc.title)}>{doc.title}</Text>
            {linesOf(doc).map((l, n) => (
              <Text key={`${n}${l}`} className="text-[13px] text-muted" numberOfLines={1} style={rtlInput(l)}>{l}</Text>
            ))}
            {mark && doc.entry_type ? (
              <View className="mt-1 flex-row items-center gap-1">
                <Icon sf={mark.sf} ion={mark.ion} size={11} color={mark.color} />
                <Text className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: mark.color }}>{mark.label}</Text>
              </View>
            ) : null}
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
  const line = linesOf(doc)[0];
  return (
    <Pressable onPress={() => openEntry(doc)} accessibilityLabel={doc.title}>
      <Panel className="gap-3 p-3.5">
        <View className="flex-row gap-3">
          {image ? <Image source={image} className="h-28 w-32 rounded-xl" contentFit="cover" /> : null}
          <View className="flex-1 gap-1.5">
            <View className="flex-row items-center gap-1.5">
              <Icon sf={icon.sf} ion={icon.ion} size={16} color={Palette.ink} />
              <Text className="flex-1 font-serif text-[17px] text-foreground" numberOfLines={1} style={rtlInput(doc.title)}>{doc.title}</Text>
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
            {line ? (
              <View className="flex-row items-center gap-1.5">
                <Icon sf="calendar" ion="calendar-outline" size={13} color={Palette.muted} />
                <Text className="flex-1 text-[13px] text-muted" numberOfLines={1}>{line}</Text>
              </View>
            ) : null}
          </View>
        </View>
        {doc.placeholder ? <SampleNote /> : doc.file_name ? <PdfRow doc={doc} /> : null}
      </Panel>
    </Pressable>
  );
}
