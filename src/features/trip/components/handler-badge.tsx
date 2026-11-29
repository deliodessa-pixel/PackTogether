import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import type { Item, Traveler } from '../types';

/**
 * Who is handling an item: a dusty-blue initial when someone is, a dashed "+" when no one is.
 * Tapping it opens the picker.
 */
export function HandlerBadge({ item, travelers }: { item: Item; travelers: Traveler[] }) {
  const who = travelers.find((t) => t.id === item.responsible_id);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/assign', params: { itemId: item.id } })}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={who ? `${who.name} is handling ${item.name}. Change` : `No one is handling ${item.name}. Assign`}>
      {who ? (
        <View className="size-7 items-center justify-center rounded-full" style={{ backgroundColor: Palette.dusty }}>
          <Text className="font-serif text-[13px]" style={{ color: Palette.white }}>
            {who.name.trim().charAt(0).toUpperCase()}
          </Text>
        </View>
      ) : (
        <View className="size-7 items-center justify-center rounded-full border border-dashed" style={{ borderColor: Palette.dusty }}>
          <Icon sf="person.badge.plus" ion="person-add-outline" size={13} color={Palette.dustyInk} />
        </View>
      )}
    </Pressable>
  );
}
