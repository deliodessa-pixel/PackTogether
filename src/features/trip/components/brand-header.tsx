import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Image } from '@/components/image';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';

const praguePanorama = require('@/assets/images/hero-prague.jpg');
const travelPanorama = require('@/assets/images/hero-travel.jpg');
const logo = require('@/assets/images/logo-suitcase.jpg');

/** Logo + "PackTogether" lockup, used in every tab header. */
export function BrandLockup({ compact }: { compact?: boolean }) {
  return (
    <View className="flex-row items-center gap-2">
      <Image source={logo} className={compact ? 'size-9 rounded-xl' : 'size-11 rounded-2xl'} contentFit="cover" />
      <View>
        <Text className={compact ? 'font-serif text-xl text-foreground' : 'font-serif text-[26px] text-foreground leading-tight'}>PackTogether</Text>
        <Text className="font-serif-med text-xs text-muted">Our Shared Travel Organizer</Text>
      </View>
    </View>
  );
}

function RoundButton({ sf, ion, onPress, dot, label }: { sf: string; ion: string; onPress: () => void; dot?: boolean; label: string }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} className="size-10 items-center justify-center rounded-full">
      <Icon sf={sf} ion={ion} size={22} color={Palette.ink} />
      {dot ? <View className="absolute right-2 top-2 size-2 rounded-full" style={{ backgroundColor: Palette.alert }} /> : null}
    </Pressable>
  );
}

/**
 * Bell, centred brand, gear, then a painted panorama. The Prague painting only shows for a
 * trip that actually stops in Prague; every other trip gets the place-neutral one.
 */
export function BrandHeader({ unread, stopNames = [] }: { unread?: boolean; stopNames?: string[] }) {
  const hero = stopNames.some((n) => /prague|praha/i.test(n)) ? praguePanorama : travelPanorama;
  return (
    <View className="-mx-5">
      <View className="flex-row items-start justify-between px-5 z-10">
        <RoundButton sf="bell" ion="notifications-outline" dot={unread} label="Recent activity" onPress={() => router.push('/family')} />
        <BrandLockup />
        <RoundButton sf="gearshape" ion="settings-outline" label="Trip settings" onPress={() => router.push('/edit-trip')} />
      </View>
      <Image source={hero} className="w-full aspect-[3/2] -mt-6" contentFit="cover" />
    </View>
  );
}

/** Compact header for the other tabs: lockup on the left, painted strip behind it. */
export function TabHeader({ right }: { right?: React.ReactNode }) {
  return (
    <View className="flex-row items-center justify-between">
      <BrandLockup compact />
      {right}
    </View>
  );
}
