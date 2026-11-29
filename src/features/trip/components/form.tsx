import { ActivityIndicator, Text, TextInput, View, type TextInputProps } from 'react-native';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { cn } from '@/lib/cn';

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View className="gap-1.5">
      <Text className="text-[13px] font-medium text-muted">{label}</Text>
      <TextInput
        placeholderTextColor="#A89A8B"
        className="rounded-xl border border-field-border bg-field px-4 py-3.5 text-base leading-none text-foreground"
        {...props}
      />
    </View>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  tone?: 'forest' | 'sage';
  icon?: { sf: string; ion: string };
  className?: string;
};

/** Forest primary button, or the soft sage "+ Add document" pill from the mockups. */
export function PaperButton({ label, onPress, busy, disabled, tone = 'forest', icon, className }: ButtonProps) {
  const forest = tone === 'forest';
  const color = forest ? Palette.white : Palette.sageInk;
  return (
    <Pressable
      onPress={busy || disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!busy }}
      className={cn(
        'flex-row items-center justify-center gap-2 rounded-full px-6 py-3.5',
        forest ? 'bg-accent' : 'bg-sage',
        (disabled || busy) && 'opacity-50',
        className,
      )}>
      {busy ? <ActivityIndicator color={color} /> : icon ? <Icon sf={icon.sf} ion={icon.ion} size={16} color={color} /> : null}
      <Text className={cn('text-base font-semibold', forest ? 'text-accent-foreground' : 'text-sage-ink')}>{label}</Text>
    </Pressable>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View className="rounded-xl bg-blush px-4 py-3">
      <Text className="text-sm text-peach-ink">{message}</Text>
    </View>
  );
}
