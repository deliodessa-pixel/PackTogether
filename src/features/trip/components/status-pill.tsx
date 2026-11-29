import { Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Palette } from '@/constants/theme';
import { cn } from '@/lib/cn';
import type { Item } from '../types';

type Look = { label: string; box: string; text: string; icon?: { sf: string; ion: string; color: string } };

const looks = {
  packed: { label: 'Packed', box: 'bg-sage', text: 'text-sage-ink', icon: { sf: 'checkmark', ion: 'checkmark', color: Palette.sageInk } },
  bought: { label: 'Bought', box: 'bg-sage', text: 'text-sage-ink', icon: { sf: 'bag', ion: 'bag-check-outline', color: Palette.sageInk } },
  need: { label: 'Need to buy', box: 'bg-peach', text: 'text-peach-ink', icon: { sf: 'cart', ion: 'cart-outline', color: Palette.peachInk } },
  not_ready: { label: 'Not packed', box: 'bg-pending', text: 'text-muted' },
} satisfies Record<string, Look>;

/** Which pill an item shows: packing wins, then its shopping state. */
export const pillKey = (item: Pick<Item, 'packed' | 'shopping'>): keyof typeof looks =>
  item.packed ? 'packed' : item.shopping === 'need' ? 'need' : item.shopping === 'bought' ? 'bought' : 'not_ready';

/** Packed ✓ (sage), Need to buy 🛒 (peach), Bought (sage bag), Not packed (grey). */
export function StatusPill({ item }: { item: Pick<Item, 'packed' | 'shopping'> }) {
  const look: Look = looks[pillKey(item)];
  return (
    <View className={cn('flex-row items-center gap-1 rounded-full px-2.5 py-1', look.box)}>
      <Text className={cn('text-xs font-semibold', look.text)}>{look.label}</Text>
      {look.icon ? <Icon sf={look.icon.sf} ion={look.icon.ion} size={11} color={look.icon.color} /> : null}
    </View>
  );
}
