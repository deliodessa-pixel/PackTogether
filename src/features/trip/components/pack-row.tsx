import { useEffect, useRef } from 'react';
import { Pressable as RNPressable, Text, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Palette } from '@/constants/theme';
import { confirmDelete } from '@/lib/confirm';
import { fadeIn, springs, timing } from '@/lib/motion';
import { useTripStore } from '../store/trip-store';
import type { Item, Traveler } from '../types';
import { isRTL } from '../utils';
import { HandlerBadge } from './handler-badge';
import { pillKey, StatusPill } from './status-pill';

/**
 * The signature moment, the pack tick: the box presses in, refills forest with a springy
 * check, the pill crossfades to "Packed ✓" and a success haptic lands.
 */
export function PackRow({ item, showOwner, travelers }: { item: Item; showOwner?: string; travelers?: Traveler[] }) {
  const updateItem = useTripStore((s) => s.updateItem);
  const deleteItem = useTripStore((s) => s.deleteItem);
  const packed = item.packed;
  const handler = travelers?.find((t) => t.id === item.responsible_id)?.name;

  const fill = useSharedValue(packed ? 1 : 0);
  const scale = useSharedValue(1);
  const check = useSharedValue(packed ? 1 : 0);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    fill.set(withTiming(packed ? 1 : 0, timing.enter));
    check.set(packed ? withSpring(1, springs.settle) : withTiming(0, timing.exit));
  }, [packed, fill, check]);

  const boxStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    backgroundColor: interpolateColor(fill.get(), [0, 1], [Palette.card, Palette.forest]),
    borderColor: interpolateColor(fill.get(), [0, 1], ['#CDBFAE', Palette.forest]),
  }));
  const checkStyle = useAnimatedStyle(() => ({
    opacity: check.get(),
    transform: [{ scale: 0.4 + check.get() * 0.6 }],
  }));

  const toggle = () => {
    scale.set(withSequence(withTiming(0.82, timing.exit), withSpring(1, springs.settle)));
    if (!packed) Presets.System.notificationSuccess();
    else Presets.System.selection();
    updateItem(item, { packed: !packed });
  };

  return (
    <RNPressable
      onLongPress={() =>
        confirmDelete({ title: `Remove ${item.name}?`, message: 'It disappears from everyone’s list.', confirmLabel: 'Remove', onConfirm: () => deleteItem(item.id) })
      }
      onPress={toggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: packed }}
      accessibilityLabel={item.name}
      className="flex-row items-center gap-3 py-3">
      <Animated.View style={[{ width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' }, boxStyle]}>
        <Animated.View style={checkStyle}>
          <Icon sf="checkmark" ion="checkmark" size={14} color={Palette.white} />
        </Animated.View>
      </Animated.View>
      <View className="flex-1">
        <Text className="text-[15px] text-foreground" numberOfLines={1} style={isRTL(item.name) ? { writingDirection: 'rtl', textAlign: 'right' } : undefined}>
          {item.name}
        </Text>
        {showOwner || item.notes || handler ? (
          <Text className="text-xs text-muted" numberOfLines={1}>
            {handler ? <Text className="text-dusty-ink">{handler} packs</Text> : null}
            {showOwner && handler ? ' · ' : null}
            {showOwner ? `${handler ? 'for' : 'For'} ${showOwner}` : null}
            {(showOwner || handler) && item.notes ? ' · ' : null}
            {item.notes}
          </Text>
        ) : null}
      </View>
      {travelers ? <HandlerBadge item={item} travelers={travelers} /> : null}
      {item.qty > 1 ? (
        <Text className="text-sm text-muted" style={{ fontVariant: ['tabular-nums'] }}>
          ×{item.qty}
        </Text>
      ) : null}
      <Animated.View key={pillKey(item)} entering={fadeIn} className="w-[104px] items-end">
        <StatusPill item={item} />
      </Animated.View>
    </RNPressable>
  );
}
