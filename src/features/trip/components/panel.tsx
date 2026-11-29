import type { ReactNode } from 'react';
import { View } from 'react-native';

import { cn } from '@/lib/cn';

type PanelProps = {
  children: ReactNode;
  className?: string;
  /** peach for the "Still missing" card, sage for the sync card. */
  tone?: 'card' | 'peach' | 'sage' | 'linen';
};

const tones = {
  card: 'bg-surface border-border',
  peach: 'bg-blush border-peach',
  sage: 'bg-sage/50 border-sage',
  linen: 'bg-surface-secondary border-border',
} as const;

/** The journal card: cream paper, a hairline edge and a soft lift, as in the mockups. */
export function Panel({ children, className, tone = 'card' }: PanelProps) {
  return (
    <View
      className={cn('rounded-2xl border p-4', tones[tone], className)}
      style={{ shadowColor: '#6B5440', shadowOpacity: 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 }}>
      {children}
    </View>
  );
}
