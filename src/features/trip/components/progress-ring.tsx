import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Palette } from '@/constants/theme';
import { timing } from '@/lib/motion';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type ProgressRingProps = {
  pct: number;
  size?: number;
  stroke?: number;
  /** Small caption under the number ("Packed"). */
  caption?: string;
};

/** The forest ring from the mockups. It sweeps to its value and glides on every change. */
export function ProgressRing({ pct, size = 112, stroke = 11, caption }: ProgressRingProps) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(withTiming(Math.max(0, Math.min(1, pct / 100)), timing.draw));
  }, [pct, progress]);

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - progress.get()) }));

  return (
    <View style={{ width: size, height: size }} className="items-center justify-center">
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={Palette.linen} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={Palette.forest}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${c} ${c}`}
          animatedProps={animatedProps}
        />
      </Svg>
      <Text className="font-serif text-foreground" style={{ fontSize: size * 0.24, fontVariant: ['tabular-nums'] }}>
        {pct}%
      </Text>
      {caption ? <Text className="text-xs text-muted -mt-0.5">{caption}</Text> : null}
    </View>
  );
}
