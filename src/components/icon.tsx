import Ionicons from '@expo/vector-icons/Ionicons';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Platform } from 'react-native';

import { Palette } from '@/constants/theme';

type IconProps = {
  /** SF Symbol name (iOS). */
  sf: string;
  /** Ionicons name (Android and web). */
  ion: string;
  size?: number;
  color?: string;
};

/** One icon call for both platforms: SF Symbols on iOS, Ionicons elsewhere. */
export function Icon({ sf, ion, size = 20, color = Palette.ink }: IconProps) {
  if (Platform.OS === 'ios') {
    return <SymbolView name={sf as SFSymbol} size={size} tintColor={color} resizeMode="scaleAspectFit" style={{ width: size, height: size }} />;
  }
  return <Ionicons name={ion as keyof typeof Ionicons.glyphMap} size={size} color={color} />;
}
