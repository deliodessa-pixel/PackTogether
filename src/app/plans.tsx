import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { Panel } from '@/features/trip/components/panel';
import { daysLeft, shortDate } from '@/features/trip/components/plan-banner';
import { useTrip } from '@/features/trip/hooks/use-trip-sync';

type Plan = { key: 'pack' | 'explore'; name: string; tagline: string; features: string[]; missing?: string[] };

const PLANS: Plan[] = [
  {
    key: 'pack',
    name: 'Pack',
    tagline: 'Everything for packing together',
    features: ['Shared packing and shopping lists', 'Document checklist with packed / not packed', 'Import and export lists', 'Booking details in the wallet'],
    missing: ['No file uploads or file storage'],
  },
  {
    key: 'explore',
    name: 'Explore',
    tagline: 'Pack, plus a Digital Travel Wallet',
    features: [
      'Everything in Pack',
      'Upload PDFs and photos: e-tickets, boarding passes, booking and check-in confirmations, insurance',
      'View, download and share files with the people on the trip',
      'Itinerary planning, coming later',
    ],
  },
];

function Line({ text, on }: { text: string; on: boolean }) {
  return (
    <View className="flex-row items-start gap-2.5">
      <View className="pt-0.5">
        <Icon sf={on ? 'checkmark.circle.fill' : 'minus.circle'} ion={on ? 'checkmark-circle' : 'remove-circle-outline'} size={17} color={on ? Palette.sageInk : Palette.muted} />
      </View>
      <Text className={on ? 'flex-1 text-[14px] leading-5 text-foreground' : 'flex-1 text-[14px] leading-5 text-muted'}>{text}</Text>
    </View>
  );
}

export default function PlansScreen() {
  const data = useTrip();
  const access = data?.access;
  const current = access?.canUpload ? 'explore' : 'pack';
  const files = data?.documents.filter((d) => d.has_file).length ?? 0;

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5" showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center justify-between">
          <Text className="font-serif text-[26px] text-foreground">Pack & Explore</Text>
          <Pressable onPress={() => router.back()} accessibilityLabel="Close" hitSlop={8} className="size-9 items-center justify-center rounded-full bg-surface-secondary">
            <Icon sf="xmark" ion="close" size={15} color={Palette.ink} />
          </Pressable>
        </View>

        {access?.trial ? (
          <Panel tone="sage" className="gap-1">
            <Text className="text-[15px] font-semibold text-sage-ink">Explore free for the first 30 days</Text>
            <Text className="text-[13px] leading-[18px] text-sage-ink">
              {daysLeft(access.trialEndsAt)} days left, until {shortDate(access.trialEndsAt)}. After that the trip uses the plan it’s subscribed to, or Pack.
            </Text>
          </Panel>
        ) : null}

        {PLANS.map((p) => (
          <Panel key={p.key} className={p.key === current ? 'gap-3 border-accent' : 'gap-3'}>
            <View className="flex-row items-center justify-between">
              <View>
                <Text className="font-serif text-[22px] text-foreground">{p.name}</Text>
                <Text className="text-[13px] text-muted">{p.tagline}</Text>
              </View>
              {p.key === current ? (
                <View className="rounded-full bg-sage px-2.5 py-1">
                  <Text className="text-xs font-semibold text-sage-ink">{access?.trial && p.key === 'explore' ? 'Trial' : 'Current'}</Text>
                </View>
              ) : null}
            </View>
            <View className="gap-2">
              {p.features.map((f) => <Line key={f} text={f} on />)}
              {p.missing?.map((f) => <Line key={f} text={f} on={false} />)}
            </View>
          </Panel>
        ))}

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">Your documents are safe</Text>
          <Panel className="gap-3">
            <Line text="Files are stored privately for this trip. Only people who joined it can open them, signed in." on />
            <Line text="Every download goes through your account. There are no public links to any file." on />
            <Line text="Opening a file keeps no copy in the app after you’ve viewed, saved or shared it." on />
          </Panel>
        </View>

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">If the trip moves to Pack</Text>
          <Panel tone="linen" className="gap-2">
            <Text className="text-[14px] leading-5 text-foreground">
              Nothing you uploaded is deleted. {files ? `All ${files} file${files === 1 ? '' : 's'} in the wallet stay` : 'Files stay'} there for everyone on the trip to open, download, share or remove. Only adding new files waits for Explore.
            </Text>
            <Text className="text-[13px] leading-[18px] text-muted">Files are only ever removed when someone on the trip removes them.</Text>
          </Panel>
        </View>

        <Text className="text-center text-xs text-muted">Explore subscriptions aren’t on sale in the app yet.</Text>
      </ScrollView>
    </View>
  );
}
