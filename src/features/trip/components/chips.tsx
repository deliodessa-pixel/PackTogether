import { Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { cn } from '@/lib/cn';

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: { sf: string; ion: string };
  /** dusty: the blue "who's handling it" filters, kept apart from the sage person chips. */
  tone?: 'sage' | 'dusty';
};

/** Person and filter chips: forest when chosen (with a check), outlined cream otherwise. */
export function Chip({ label, selected, onPress, icon, tone = 'sage' }: ChipProps) {
  const dusty = tone === 'dusty';
  const color = selected ? Palette.white : dusty ? Palette.dustyInk : Palette.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityState={{ selected }}
      style={dusty && selected ? { backgroundColor: Palette.dustyInk, borderColor: Palette.dustyInk } : undefined}
      className={cn(
        'flex-row items-center gap-1.5 rounded-full border px-3.5 py-2',
        selected ? 'bg-accent border-accent' : dusty ? 'bg-dusty border-dusty' : 'bg-surface border-border',
      )}>
      {selected && icon ? <Icon sf="checkmark" ion="checkmark" size={12} color={color} /> : null}
      {icon ? <Icon sf={icon.sf} ion={icon.ion} size={15} color={color} /> : null}
      <Text className={cn('text-sm font-medium', selected ? 'text-accent-foreground' : dusty ? 'text-dusty-ink' : 'text-foreground')}>{label}</Text>
    </Pressable>
  );
}

type CategoryTileProps = {
  label: string;
  count: number;
  icon: { sf: string; ion: string };
  selected?: boolean;
  onPress: () => void;
};

/** Clothes (24), Toiletries (15)… the category picker tiles on Packing. */
export function CategoryTile({ label, count, icon, selected, onPress }: CategoryTileProps) {
  const color = selected ? Palette.white : Palette.ink;
  return (
    <View className="min-w-[84px]">
      <Pressable
        onPress={onPress}
        accessibilityState={{ selected }}
        className={cn('items-center gap-1 rounded-2xl px-3 py-3', selected ? 'bg-accent' : 'bg-surface-secondary')}>
        <Icon sf={icon.sf} ion={icon.ion} size={22} color={color} />
        <Text numberOfLines={1} className={cn('text-[13px] font-medium', selected ? 'text-accent-foreground' : 'text-foreground')}>
          {label} ({count})
        </Text>
      </Pressable>
      {selected ? <View className="mt-1.5 h-[3px] rounded-full bg-accent" /> : null}
    </View>
  );
}

/** Round initial avatar with an optional online dot (Family, sync card). */
export function Avatar({ name, index = 0, online, size = 44 }: { name: string; index?: number; online?: boolean; size?: number }) {
  const bg = [Palette.forest, Palette.terracotta, '#B08A5A', '#7C8FA6'][index % 4];
  return (
    <View style={{ width: size, height: size }}>
      <View className="flex-1 items-center justify-center rounded-full border-2 border-surface" style={{ backgroundColor: bg }}>
        <Text className="font-serif text-accent-foreground" style={{ fontSize: size * 0.4 }}>
          {name.trim().charAt(0).toUpperCase() || '?'}
        </Text>
      </View>
      {online ? <View className="absolute bottom-0 right-0 size-3.5 rounded-full border-2 border-surface" style={{ backgroundColor: Palette.online }} /> : null}
    </View>
  );
}
