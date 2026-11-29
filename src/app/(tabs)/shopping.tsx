import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { TabHeader } from '@/features/trip/components/brand-header';
import { PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { StatusScrim } from '@/features/trip/components/status-scrim';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';
import { useTripStore } from '@/features/trip/store/trip-store';
import type { Item } from '@/features/trip/types';
import { CATEGORIES, travelerName } from '@/features/trip/utils';
import { fadeIn, fadeOut, reflow } from '@/lib/motion';

function NeedRow({ item, first }: { item: Item; first: boolean }) {
  const updateItem = useTripStore((s) => s.updateItem);
  const cat = CATEGORIES.find((c) => c.key === item.category);
  return (
    <Animated.View layout={reflow} entering={fadeIn} exiting={fadeOut} className={first ? 'flex-row items-center gap-3 py-3' : 'flex-row items-center gap-3 border-t border-separator py-3'}>
      <Icon sf={cat?.sf ?? 'bag'} ion={cat?.ion ?? 'bag-outline'} size={20} color={Palette.terracotta} />
      <View className="flex-1">
        <Text className="text-[15px] text-foreground" numberOfLines={1}>{item.name}{item.qty > 1 ? ` ×${item.qty}` : ''}</Text>
        <Text className="text-xs text-muted" numberOfLines={1}>{[cat?.label, item.notes].filter(Boolean).join(' · ')}</Text>
      </View>
      <Pressable
        onPress={() => {
          Presets.System.notificationSuccess();
          updateItem(item, { shopping: 'bought' });
        }}
        accessibilityLabel={`Mark ${item.name} bought`}
        className="flex-row items-center gap-1 rounded-full bg-accent px-3 py-1.5">
        <Icon sf="checkmark" ion="checkmark" size={12} color={Palette.white} />
        <Text className="text-[13px] font-semibold text-accent-foreground">Mark bought</Text>
      </Pressable>
    </Animated.View>
  );
}

export default function ShoppingScreen() {
  const data = useTrip();
  const updateItem = useTripStore((s) => s.updateItem);
  if (!data) return <View className="flex-1 bg-background" />;
  const { travelers, items } = data;
  const need = items.filter((i) => i.shopping === 'need');
  const bought = items.filter((i) => i.shopping === 'bought' && !i.packed);
  const groups = travelers.map((t) => ({ t, list: need.filter((i) => i.traveler_id === t.id) })).filter((g) => g.list.length);

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="px-5 pt-safe-offset-2 pb-safe-offset-22 gap-5" showsVerticalScrollIndicator={false}>
        <TabHeader />
        <View className="gap-1">
          <View className="flex-row items-center justify-between">
            <Text className="font-serif text-[28px] text-foreground">Shopping List</Text>
            <Pressable onPress={() => router.push({ pathname: '/export-list', params: { scope: 'shopping' } })} accessibilityLabel="Export" className="flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5">
              <Icon sf="square.and.arrow.up" ion="share-outline" size={14} color={Palette.sageInk} />
              <Text className="text-[13px] font-medium text-sage-ink">Export</Text>
            </Pressable>
          </View>
          <Text className="text-[15px] text-muted">
            {need.length ? `${need.length} thing${need.length === 1 ? '' : 's'} to buy before we leave` : 'Nothing left to buy'}
          </Text>
        </View>

        {groups.length === 0 ? (
          <Panel tone="sage" className="items-center gap-2 py-8">
            <Icon sf="cart.badge.plus" ion="cart-outline" size={32} color={Palette.sageInk} />
            <Text className="font-serif text-[18px] text-sage-ink">All bought</Text>
            <Text className="text-center text-[14px] text-sage-ink">Anything marked “Need to buy” shows up here for whoever goes to the shop.</Text>
          </Panel>
        ) : (
          groups.map(({ t, list }) => (
            <View key={t.id} className="gap-2">
              <Text className="font-serif-semi text-[17px] text-foreground">For {t.name}</Text>
              <Panel tone="peach" className="py-1">
                {list.map((i, n) => (
                  <NeedRow key={i.id} item={i} first={n === 0} />
                ))}
              </Panel>
            </View>
          ))
        )}

        <PaperButton tone="sage" label="Add something to buy" icon={{ sf: 'plus', ion: 'add' }} onPress={() => router.push({ pathname: '/add-item', params: { shopping: 'need' } })} />

        {bought.length ? (
          <View className="gap-2">
            <Text className="font-serif-semi text-[17px] text-foreground">Bought, ready to pack</Text>
            <Panel className="py-1">
              {bought.map((i, n) => (
                <Animated.View key={i.id} layout={reflow} entering={fadeIn} className={n ? 'flex-row items-center gap-3 border-t border-separator py-3' : 'flex-row items-center gap-3 py-3'}>
                  <Icon sf="bag.fill" ion="bag-check" size={20} color={Palette.sageInk} />
                  <View className="flex-1">
                    <Text className="text-[15px] text-foreground">{i.name}</Text>
                    <Text className="text-xs text-muted">{travelerName(travelers, i.traveler_id)} · Bought, not packed yet</Text>
                  </View>
                  <Pressable onPress={() => { Presets.System.notificationSuccess(); updateItem(i, { packed: true }); }} accessibilityLabel={`Pack ${i.name}`} className="rounded-full border border-border px-3 py-1.5">
                    <Text className="text-[13px] font-medium text-sage-ink">Pack it</Text>
                  </Pressable>
                </Animated.View>
              ))}
            </Panel>
          </View>
        ) : null}
      </ScrollView>
      <StatusScrim />
    </View>
  );
}
