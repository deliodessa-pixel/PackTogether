import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Image } from '@/components/image';
import { TabHeader } from '@/features/trip/components/brand-header';
import { Chip } from '@/features/trip/components/chips';
import { DocCard } from '@/features/trip/components/doc-card';
import { PaperButton } from '@/features/trip/components/form';
import { PlanBanner } from '@/features/trip/components/plan-banner';
import { Panel } from '@/features/trip/components/panel';
import { StatusScrim } from '@/features/trip/components/status-scrim';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';
import type { DocKind } from '@/features/trip/types';
import { DOC_FILTERS } from '@/features/trip/utils';
import { fadeIn, reflow } from '@/lib/motion';

const passport = require('@/assets/images/passport.jpg');

export default function WalletScreen() {
  const data = useTrip();
  const [filter, setFilter] = useState<DocKind | 'all'>('all');
  if (!data) return <View className="flex-1 bg-background" />;
  const docs = data.documents.filter((d) => filter === 'all' || d.kind === filter);

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="px-5 pt-safe-offset-2 pb-safe-offset-22 gap-5" showsVerticalScrollIndicator={false}>
        <TabHeader />
        <View className="flex-row items-center gap-4">
          <Image source={passport} className="size-20 rounded-2xl" contentFit="cover" />
          <View className="flex-1 gap-1">
            <Text className="font-serif text-[30px] text-foreground">Travel Wallet</Text>
            <Text className="text-[15px] text-muted">All trip documents in one place</Text>
          </View>
        </View>

        {data.access ? <PlanBanner access={data.access} files={data.documents.filter((d) => d.has_file).length} /> : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerClassName="gap-2" contentContainerStyle={{ paddingHorizontal: 20 }}>
          {DOC_FILTERS.map((f) => (
            <Chip key={f.key} label={f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} />
          ))}
        </ScrollView>

        <View className="gap-3">
          {docs.length === 0 ? (
            <Panel className="items-center py-8">
              <Text className="text-[14px] text-muted">No documents here yet.</Text>
            </Panel>
          ) : (
            docs.map((d) => (
              <Animated.View key={d.id} layout={reflow} entering={fadeIn}>
                <DocCard doc={d} />
              </Animated.View>
            ))
          )}
        </View>

        <PaperButton tone="sage" label={data.access?.canUpload ? 'Add document or file' : 'Add booking details'} icon={{ sf: 'plus', ion: 'add' }} onPress={() => router.push('/add-document')} />
      </ScrollView>
      <StatusScrim />
    </View>
  );
}
