import { Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Palette } from '@/constants/theme';
import { cn } from '@/lib/cn';
import type { ItemStatus } from '../types';

const looks: Record<ItemStatus, { label: string; box: string; text: string; icon?: { sf: string; ion: string; color: string } }> = {
  packed: { label: 'Packed', box: 'bg-sage', text: 'text-sage-ink', icon: { sf: 'checkmark', ion: 'checkmark', color: Palette.sageInk } },
  bought: { label: 'Bought', box: 'bg-sage', text: 'text-sage-ink', icon: { sf: 'bag', ion: 'bag-check-outline', color: Palette.sageInk } },
  need: { label: 'Need to buy', box: 'bg-peach', text: 'text-peach-ink', icon: { sf: 'cart', ion: 'cart-outline', color: Palette.peachInk } },
  not_ready: { label: 'Not ready', box: 'bg-pending', text: 'text-muted' },
};

/** Packed ✓ (sage), Need to buy 🛒 (peach), Not ready (grey): the mockup's three pills. */
export function StatusPill({ status }: { status: ItemStatus }) {
  const look = looks[status];
  return (
    <View className={cn('flex-row items-center gap-1 rounded-full px-2.5 py-1', look.box)}>
      <Text className={cn('text-xs font-semibold', look.text)}>{look.label}</Text>
      {look.icon ? <Icon sf={look.icon.sf} ion={look.icon.ion} size={11} color={look.icon.color} /> : null}
    </View>
  );
}
