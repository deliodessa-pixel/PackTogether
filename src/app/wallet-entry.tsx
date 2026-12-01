import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Linking, Platform, Share, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { shortDate } from '@/features/tasks/utils';
import { ErrorNote } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { useTasks, useTrip } from '@/features/trip/hooks/use-trip-sync';
import { useTripStore } from '@/features/trip/store/trip-store';
import type { TripDocument } from '@/features/trip/types';
import { docIcon, docKindLabel, entryTypeOf, rtlInput } from '@/features/trip/utils';
import { fileBadge, shareWalletFile, type FileAction } from '@/features/trip/wallet/files';
import { confirmDelete } from '@/lib/confirm';

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return u;
  }
};

function mapsLinks(doc: TripDocument) {
  const hasLL = doc.lat != null && doc.lng != null;
  const q = encodeURIComponent(hasLL ? `${doc.lat},${doc.lng}` : doc.address ?? doc.title);
  const google = `https://www.google.com/maps/search/?api=1&query=${q}`;
  const apple = hasLL ? `https://maps.apple.com/?ll=${doc.lat},${doc.lng}&q=${encodeURIComponent(doc.title)}` : `https://maps.apple.com/?q=${q}`;
  return { google, apple };
}

/** The text shown for older entries that kept their details in summary lines. */
const legacyNotes = (doc: TripDocument) => (doc.entry_type ? '' : [doc.subtitle, ...doc.lines.filter((l) => l !== doc.subtitle)].filter(Boolean).join('\n'));

function Action({ label, sf, ion, onPress, busy, primary }: { label: string; sf: string; ion: string; onPress: () => void; busy?: boolean; primary?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      isDisabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={primary ? 'flex-row items-center gap-3 rounded-2xl bg-accent px-4 py-3.5' : 'flex-row items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3.5'}>
      <Icon sf={sf} ion={ion} size={18} color={primary ? Palette.white : Palette.sageInk} />
      <Text className={primary ? 'flex-1 text-[15px] font-semibold text-accent-foreground' : 'flex-1 text-[15px] font-medium text-foreground'}>{busy ? 'Getting the file…' : label}</Text>
    </Pressable>
  );
}

export default function WalletEntrySheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useTrip();
  const tasks = useTasks();
  const deleteDocument = useTripStore((s) => s.deleteDocument);
  const toggleStar = useTripStore((s) => s.toggleStar);
  const doc = data?.documents.find((d) => d.id === id);
  const [busy, setBusy] = useState<FileAction | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!doc || !data) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background px-5">
        <Text className="font-serif text-[20px] text-foreground">That entry was removed</Text>
        <Pressable onPress={() => router.back()} className="rounded-full bg-surface-secondary px-4 py-2">
          <Text className="text-[14px] font-medium text-foreground">Close</Text>
        </Pressable>
      </View>
    );
  }

  const type = entryTypeOf(doc);
  const icon = docIcon(doc.kind, doc.title);
  const notes = doc.notes || legacyNotes(doc);
  const linked = tasks.filter((t) => t.link === `doc:${doc.id}`);
  const flash = (msg: string) => {
    setError(null);
    setNote(msg);
    Presets.System.notificationSuccess();
  };

  const fileAction = async (action: FileAction) => {
    setBusy(action);
    setError(null);
    setNote(null);
    try {
      const r = await shareWalletFile(data.trip.id, doc, action);
      if (r === 'saved') flash('Saved to the folder you picked.');
    } catch (e) {
      setError(e instanceof Error && e.message.includes(' ') && !/HTTP|status/i.test(e.message) ? e.message : 'Couldn’t get the file. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  const copy = async (text: string, what: string) => {
    await Clipboard.setStringAsync(text);
    flash(`${what} copied.`);
  };
  const shareText = (message: string) => Share.share({ message, title: doc.title }).catch(() => {});
  const open = (url: string) => Linking.openURL(url).catch(() => setError('No app on this phone can open that.'));

  const remove = () =>
    confirmDelete({
      title: `Remove “${doc.title}”?`,
      message: doc.has_file ? 'The file is deleted from the trip for everyone. This can’t be undone.' : 'It’s removed from the wallet for everyone.',
      confirmLabel: 'Remove',
      onConfirm: async () => {
        try {
          await deleteDocument(doc.id);
          router.back();
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Couldn’t remove it. Try again.');
        }
      },
    });

  const maps = mapsLinks(doc);
  const badge = fileBadge(doc.mime, doc.file_name);

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5">
        <View className="flex-row items-start gap-3">
          <View className="size-11 items-center justify-center rounded-2xl bg-sage">
            <Icon sf={icon.sf} ion={icon.ion} size={22} color={Palette.sageInk} />
          </View>
          <View className="flex-1 gap-0.5">
            <Text className="font-serif text-[22px] text-foreground" style={rtlInput(doc.title)}>{doc.title}</Text>
            <Text className="text-[13px] text-muted">{[docKindLabel(doc.kind), doc.entry_date ? shortDate(doc.entry_date) : ''].filter(Boolean).join(' · ')}</Text>
          </View>
          <Pressable onPress={() => toggleStar(doc)} accessibilityLabel={doc.starred ? 'Unstar' : 'Star'} hitSlop={8} className="pt-1">
            <Icon sf={doc.starred ? 'star.fill' : 'star'} ion={doc.starred ? 'star' : 'star-outline'} size={22} color={Palette.terracotta} />
          </Pressable>
        </View>

        {type === 'file' && doc.has_file ? (
          <View className="gap-2.5">
            <Panel className="flex-row items-center gap-3 py-3">
              <View className="h-10 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: badge.color }}>
                <Text className="text-[9px] font-bold text-white">{badge.badge}</Text>
              </View>
              <View className="flex-1">
                <Text className="text-[15px] font-medium text-foreground" numberOfLines={2} style={rtlInput(doc.file_name ?? '')}>{doc.file_name}</Text>
                <Text className="text-xs text-muted">{[doc.file_size, 'Private to this trip'].filter(Boolean).join(' · ')}</Text>
              </View>
            </Panel>
            <Action primary label={Platform.OS === 'ios' ? 'Open with…' : 'Open with another app'} sf="arrow.up.forward.app" ion="open-outline" busy={busy === 'open'} onPress={() => fileAction('open')} />
            <Action label={Platform.OS === 'ios' ? 'Download (Save to Files)' : 'Download'} sf="arrow.down.circle" ion="download-outline" busy={busy === 'save'} onPress={() => fileAction('save')} />
            <Action label="Share" sf="square.and.arrow.up" ion="share-social-outline" busy={busy === 'share'} onPress={() => fileAction('share')} />
          </View>
        ) : null}

        {type === 'file' && !doc.has_file && doc.file_name ? (
          <Text className="text-[13px] text-muted">Only the file name “{doc.file_name}” was saved. Nothing was uploaded.</Text>
        ) : null}

        {type === 'link' && doc.url ? (
          <View className="gap-2.5">
            <Panel tone="linen" className="gap-0.5 py-3">
              <Text className="text-[15px] font-medium text-dusty-ink">{hostOf(doc.url)}</Text>
              <Text className="text-xs text-muted" numberOfLines={2} selectable>{doc.url}</Text>
            </Panel>
            <Action primary label="Open link" sf="safari" ion="globe-outline" onPress={() => WebBrowser.openBrowserAsync(doc.url!).catch(() => open(doc.url!))} />
            <Action label="Copy link" sf="doc.on.doc" ion="copy-outline" onPress={() => copy(doc.url!, 'Link')} />
            <Action label="Share" sf="square.and.arrow.up" ion="share-social-outline" onPress={() => shareText(`${doc.title}\n${doc.url}`)} />
          </View>
        ) : null}

        {type === 'address' && doc.address ? (
          <View className="gap-2.5">
            <Panel tone="sage" className="flex-row items-start gap-2.5 py-3">
              <Icon sf="mappin.and.ellipse" ion="location-outline" size={18} color={Palette.sageInk} />
              <Text className="flex-1 text-[15px] leading-[22px] text-foreground" selectable style={rtlInput(doc.address)}>{doc.address}</Text>
            </Panel>
            {doc.map_url ? <Action primary label="Open saved map link" sf="map" ion="map-outline" onPress={() => open(doc.map_url!)} /> : null}
            {Platform.OS === 'ios' ? <Action primary={!doc.map_url} label="Open in Apple Maps" sf="map" ion="map-outline" onPress={() => open(maps.apple)} /> : null}
            <Action primary={!doc.map_url && Platform.OS !== 'ios'} label="Open in Google Maps" sf="map.circle" ion="navigate-outline" onPress={() => open(maps.google)} />
            <Action label="Copy address" sf="doc.on.doc" ion="copy-outline" onPress={() => copy(doc.address!, 'Address')} />
            <Action label="Share" sf="square.and.arrow.up" ion="share-social-outline" onPress={() => shareText(`${doc.title}\n${doc.address}\n${doc.map_url ?? maps.google}`)} />
          </View>
        ) : null}

        {notes ? (
          <View className="gap-1.5">
            <Text className="text-[13px] font-medium text-muted">{type === 'note' ? 'Note' : 'Notes'}</Text>
            <Panel className="py-3">
              <Text className="text-[15px] leading-[22px] text-foreground" selectable style={rtlInput(notes)}>{notes}</Text>
            </Panel>
            {type === 'note' ? (
              <View className="flex-row gap-2">
                <Pressable onPress={() => copy(notes, 'Note')} className="flex-row items-center gap-1.5 rounded-full bg-surface-secondary px-3.5 py-2">
                  <Icon sf="doc.on.doc" ion="copy-outline" size={14} color={Palette.sageInk} />
                  <Text className="text-[13px] font-medium text-sage-ink">Copy</Text>
                </Pressable>
                <Pressable onPress={() => shareText(`${doc.title}\n${notes}`)} className="flex-row items-center gap-1.5 rounded-full bg-surface-secondary px-3.5 py-2">
                  <Icon sf="square.and.arrow.up" ion="share-social-outline" size={14} color={Palette.sageInk} />
                  <Text className="text-[13px] font-medium text-sage-ink">Share</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}

        {note ? <Text className="text-center text-[13px] font-medium text-sage-ink">{note}</Text> : null}
        <ErrorNote message={error} />

        <View className="gap-1.5">
          <Text className="text-[13px] font-medium text-muted">Before We Go</Text>
          {linked.map((t) => (
            <Pressable key={t.id} onPress={() => router.push({ pathname: '/task', params: { id: t.id } })} className="flex-row items-center gap-2.5 rounded-2xl border border-border bg-surface px-4 py-3">
              <Icon sf={t.status === 'done' ? 'checkmark.circle.fill' : 'circle'} ion={t.status === 'done' ? 'checkmark-circle' : 'ellipse-outline'} size={17} color={t.status === 'done' ? Palette.forest : Palette.muted} />
              <Text className="flex-1 text-[15px] text-foreground" numberOfLines={1} style={rtlInput(t.title)}>{t.title}</Text>
              <Icon sf="chevron.right" ion="chevron-forward" size={13} color={Palette.muted} />
            </Pressable>
          ))}
          <Pressable onPress={() => router.push({ pathname: '/task', params: { link: `doc:${doc.id}` } })} className="flex-row items-center gap-2 self-start py-1.5">
            <Icon sf="plus.circle" ion="add-circle-outline" size={16} color={Palette.dustyInk} />
            <Text className="text-[14px] font-medium text-dusty-ink">{linked.length ? 'Add another to-do for this' : 'Add a to-do for this'}</Text>
          </Pressable>
        </View>

        <View className="flex-row gap-2.5 pt-1">
          {!doc.placeholder ? (
            <Pressable onPress={() => router.push({ pathname: '/add-document', params: { id: doc.id } })} className="flex-1 flex-row items-center justify-center gap-2 rounded-full border border-border bg-surface py-3">
              <Icon sf="pencil" ion="create-outline" size={15} color={Palette.ink} />
              <Text className="text-[14px] font-medium text-foreground">{type === 'file' ? 'Rename or edit' : 'Edit'}</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={remove} className="flex-1 flex-row items-center justify-center gap-2 rounded-full border border-border bg-surface py-3">
            <Icon sf="trash" ion="trash-outline" size={15} color={Palette.alert} />
            <Text className="text-[14px] font-medium text-[#B2432C]">Remove</Text>
          </Pressable>
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}
