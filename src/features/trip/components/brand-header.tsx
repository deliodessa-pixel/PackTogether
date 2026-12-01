import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Image } from '@/components/image';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';

const praguePanorama = require('@/assets/images/hero-prague.jpg');
const travelPanorama = require('@/assets/images/hero-travel.jpg');
// The owner's approved TikYarok mark (cropped from tikyarok-logo-full.png, wordmark removed).
const logo = require('@/assets/images/logo-tikyarok.png');

export const BRAND_NAME = 'TikYarok';
export const BRAND_NAME_HE = 'תיק ירוק';
export const BRAND_SLOGAN = 'A trip is not a solo mission!';
export const BRAND_SLOGAN_2 = 'It takes a village. Get yours packing!';

/** Logo + "TikYarok" lockup, used in every tab header. The Hebrew name carries its own RTL direction. */
export function BrandLockup({ compact }: { compact?: boolean }) {
  return (
    <View className="flex-row items-center gap-2" accessible accessibilityLabel={BRAND_NAME}>
      <Image source={logo} className={compact ? 'size-9 rounded-xl' : 'size-11 rounded-2xl'} contentFit="cover" />
      <View>
        <Text className={compact ? 'font-serif text-xl text-foreground' : 'font-serif text-[26px] text-foreground leading-tight'}>{BRAND_NAME}</Text>
        <Text className="font-serif-med text-xs text-muted" style={{ writingDirection: 'rtl' }}>
          {BRAND_NAME_HE}
        </Text>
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
