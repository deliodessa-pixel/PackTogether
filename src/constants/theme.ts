/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#3B3129',
    background: '#F6EEE2',
    backgroundElement: '#F1E6D6',
    backgroundSelected: '#EADCC8',
    textSecondary: '#7D6F62',
  },
  // PackTogether stays on cream paper in both modes: the painted art needs it.
  dark: {
    text: '#3B3129',
    background: '#F6EEE2',
    backgroundElement: '#F1E6D6',
    backgroundSelected: '#EADCC8',
    textSecondary: '#7D6F62',
  },
} as const;

/** Raw colours for native props that take no className (SVG strokes, symbol tints). */
export const Palette = {
  ink: '#3B3129',
  muted: '#7D6F62',
  paper: '#F6EEE2',
  card: '#FBF6EE',
  linen: '#F1E6D6',
  forest: '#5E7A4F',
  sage: '#DCE4CC',
  sageInk: '#4C6540',
  terracotta: '#C8694A',
  peach: '#F7DCCB',
  peachInk: '#9A4529',
  pending: '#ECE4D8',
  border: '#E6D9C7',
  white: '#FFFDF8',
  online: '#7FA36B',
  alert: '#D2553A',
  /** Dusty blue marks who is handling an item. */
  dusty: '#7FA9C8',
  dustySoft: '#E3EDF4',
  dustyInk: '#3F6683',
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
