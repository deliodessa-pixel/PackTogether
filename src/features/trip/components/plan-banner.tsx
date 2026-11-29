import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';

import type { Access } from '../types';
import { Panel } from './panel';

export const daysLeft = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** The wallet's plan line: trial days left, Explore on, or Pack with the files kept. */
export function PlanBanner({ access, files }: { access: Access; files: number }) {
  const pack = !access.canUpload;
  const days = daysLeft(access.trialEndsAt);
  const title = access.trial ? `Explore trial · ${days} day${days === 1 ? '' : 's'} left` : pack ? 'You’re on Pack' : 'Explore';
  const body = access.trial
    ? `Upload tickets, boarding passes and insurance until ${shortDate(access.trialEndsAt)}. After that, files you’ve added stay here.`
    : pack
      ? files
        ? `Uploading is part of Explore. Your ${files} saved file${files === 1 ? '' : 's'} stay here to open, download or remove.`
        : 'Uploading PDFs and photos is part of Explore. Booking details and the documents checklist are included.'
      : 'Digital Travel Wallet is on. Files are private to people on this trip.';

  return (
    <Pressable onPress={() => router.push('/plans')} accessibilityRole="button" accessibilityLabel={`${title}. See plans`}>
      <Panel tone={pack ? 'peach' : 'sage'} className="flex-row items-center gap-3 py-3">
        <View className={pack ? 'size-9 items-center justify-center rounded-full bg-peach' : 'size-9 items-center justify-center rounded-full bg-sage'}>
          <Icon sf={pack ? 'suitcase.fill' : 'airplane'} ion={pack ? 'briefcase' : 'airplane'} size={16} color={pack ? Palette.peachInk : Palette.sageInk} />
        </View>
        <View className="flex-1 gap-0.5">
          <Text className={pack ? 'text-[15px] font-semibold text-peach-ink' : 'text-[15px] font-semibold text-sage-ink'}>{title}</Text>
          <Text className={pack ? 'text-[13px] leading-[18px] text-peach-ink' : 'text-[13px] leading-[18px] text-sage-ink'}>{body}</Text>
        </View>
        <Icon sf="chevron.right" ion="chevron-forward" size={13} color={pack ? Palette.peachInk : Palette.sageInk} />
      </Panel>
    </Pressable>
  );
}
