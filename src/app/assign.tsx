import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { Panel } from '@/features/trip/components/panel';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';
import { useTripStore } from '@/features/trip/store/trip-store';
import { travelerIcon, travelerName } from '@/features/trip/utils';

type Row = { id: string | null; label: string; hint?: string; icon: { sf: string; ion: string } };

/**
 * One sheet, two jobs: choose who handles an item (?itemId=…), or tell the trip which
 * family member you are (?mode=me).
 */
export default function AssignSheet() {
  const data = useTrip();
  const assignItem = useTripStore((s) => s.assignItem);
  const setMe = useTripStore((s) => s.setMe);
  const { itemId, mode } = useLocalSearchParams<{ itemId?: string; mode?: string }>();
  if (!data) return <View className="flex-1 bg-background" />;

  const meMode = mode === 'me';
  const item = data.items.find((i) => i.id === itemId);
  const travelers = data.travelers;
  const current = meMode ? (data.meTravelerId ?? null) : (item?.responsible_id ?? null);

  const rows: Row[] = [
    ...travelers.map((t) => ({
      id: t.id,
      label: t.name,
      hint: !meMode && t.id === data.meTravelerId ? 'You' : undefined,
      icon: travelerIcon(t.kind),
    })),
    { id: null, label: meMode ? 'Not on this list' : 'No one yet', icon: { sf: 'person.crop.circle.badge.questionmark', ion: 'help-circle-outline' } },
  ];

  const choose = (id: string | null) => {
    Presets.System.selection();
    if (meMode) setMe(id);
    else if (item) assignItem(item, id);
    router.back();
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-4">
        <View className="gap-1">
          <Text className="font-serif text-[24px] text-foreground">{meMode ? 'Which one is you?' : 'Who’s handling it?'}</Text>
          <Text className="text-[14px] text-muted">
            {meMode
              ? 'So “My responsibilities” shows the right things on your phone.'
              : item
                ? `${item.name} · for ${travelerName(travelers, item.traveler_id) || 'someone'}. They make sure it gets packed.`
                : 'This item was removed.'}
          </Text>
        </View>
        <Panel className="py-1">
          {rows.map((r, n) => {
            const selected = r.id === current;
            return (
              <Pressable
                key={r.id ?? 'none'}
                onPress={() => choose(r.id)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                className={n ? 'flex-row items-center gap-3 border-t border-separator py-3.5' : 'flex-row items-center gap-3 py-3.5'}>
                <View className="size-8 items-center justify-center rounded-full" style={{ backgroundColor: r.id ? Palette.dustySoft : Palette.pending }}>
                  <Icon sf={r.icon.sf} ion={r.icon.ion} size={16} color={r.id ? Palette.dustyInk : Palette.muted} />
                </View>
                <Text className="flex-1 text-[16px] text-foreground">{r.label}</Text>
                {r.hint ? <Text className="text-[13px] text-muted">{r.hint}</Text> : null}
                {selected ? <Icon sf="checkmark" ion="checkmark" size={16} color={Palette.forest} /> : null}
              </Pressable>
            );
          })}
        </Panel>
      </KeyboardAwareScrollView>
    </View>
  );
}
