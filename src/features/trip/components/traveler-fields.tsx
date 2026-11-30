import { Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Segmented } from '@/components/segmented';
import { Palette } from '@/constants/theme';
import { cn } from '@/lib/cn';

import type { StarterChoice, Traveler, TravelerInput, TravelerKind } from '../types';
import { rtlInput } from '../utils';
import { Field } from './form';

export const KINDS = ['adult', 'child', 'baby'] as const satisfies readonly TravelerKind[];
const KIND_LABELS = ['Adult', 'Child', 'Baby'] as const;

export type TravelerDraft = { key: string; name: string; kind: TravelerKind; ageMode: 'age' | 'birth'; age: string; birth: string };

let n = 0;
export const newDraft = (name = '', kind: TravelerKind = 'adult'): TravelerDraft => ({ key: `d${++n}`, name, kind, ageMode: 'age', age: '', birth: '' });

export const draftFrom = (t: Traveler): TravelerDraft => ({
  key: t.id,
  name: t.name,
  kind: t.kind,
  ageMode: t.birth_date ? 'birth' : 'age',
  age: typeof t.age === 'number' ? String(t.age) : '',
  birth: t.birth_date ?? '',
});

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** What is wrong with a draft, in plain words, or null. */
export function draftProblem(d: TravelerDraft): string | null {
  const who = d.name.trim() || 'this traveler';
  if (!d.name.trim()) return 'Every traveler needs a name.';
  if (d.ageMode === 'age' && d.age.trim()) {
    const a = Number(d.age);
    if (!Number.isInteger(a) || a < 0 || a > 120) return `Check the age for ${who}: a whole number from 0 to 120.`;
  }
  if (d.ageMode === 'birth' && d.birth.trim()) {
    if (!DATE.test(d.birth.trim()) || Number.isNaN(Date.parse(d.birth.trim()))) return `Write the date of birth for ${who} like 2019-04-27.`;
    if (Date.parse(d.birth.trim()) > Date.now()) return `The date of birth for ${who} is in the future.`;
  }
  return null;
}

/** Only the field in use is sent; the other is cleared so an old value never lingers. */
export const draftToInput = (d: TravelerDraft): TravelerInput => ({
  name: d.name.trim(),
  kind: d.kind,
  age: d.ageMode === 'age' && d.age.trim() ? Number(d.age) : null,
  birthDate: d.ageMode === 'birth' && d.birth.trim() ? d.birth.trim() : null,
});

type Props = {
  draft: TravelerDraft;
  onChange: (d: TravelerDraft) => void;
  nameLabel?: string;
  autoFocus?: boolean;
};

/** Name, adult/child/baby, and an optional age or date of birth. */
export function TravelerFields({ draft, onChange, nameLabel = 'Name', autoFocus }: Props) {
  const set = (patch: Partial<TravelerDraft>) => onChange({ ...draft, ...patch });
  return (
    <View className="gap-3">
      <Field label={nameLabel} value={draft.name} onChangeText={(name) => set({ name })} placeholder="Name" autoFocus={autoFocus} style={rtlInput(draft.name)} />
      <Segmented values={KINDS} labels={KIND_LABELS} value={draft.kind} onChange={(kind) => set({ kind })} />
      <View className="flex-row items-end gap-3">
        <View className="flex-1">
          {draft.ageMode === 'age' ? (
            <Field label="Age (optional)" value={draft.age} onChangeText={(age) => set({ age: age.replace(/[^0-9]/g, '').slice(0, 3) })} placeholder="Years" keyboardType="number-pad" />
          ) : (
            <Field label="Date of birth (optional)" value={draft.birth} onChangeText={(birth) => set({ birth: birth.slice(0, 10) })} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
          )}
        </View>
        <Pressable
          onPress={() => set({ ageMode: draft.ageMode === 'age' ? 'birth' : 'age' })}
          accessibilityRole="button"
          className="rounded-xl bg-sage px-3 py-3.5">
          <Text className="text-[13px] font-semibold text-sage-ink">{draft.ageMode === 'age' ? 'Use date of birth' : 'Use age'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const STARTERS: { value: StarterChoice; title: string; hint: string; sf: string; ion: string }[] = [
  { value: 'personal', title: 'Suggestions for each person', hint: 'Based on whether they’re an adult, child or baby, and their age', sf: 'sparkles', ion: 'sparkles-outline' },
  { value: 'basic', title: 'A basic starter list', hint: 'The same essentials for every adult, child and baby', sf: 'checklist', ion: 'list-outline' },
  { value: 'empty', title: 'Start with an empty list', hint: 'Add your own items as you go', sf: 'square.dashed', ion: 'square-outline' },
];

/** Which suggestions to add. Suggestions are never marked packed or bought. */
export function StarterPicker({ value, onChange, options = STARTERS.map((s) => s.value) }: { value: StarterChoice; onChange: (v: StarterChoice) => void; options?: StarterChoice[] }) {
  return (
    <View className="gap-2" accessibilityRole="radiogroup">
      {STARTERS.filter((s) => options.includes(s.value)).map((s) => {
        const on = s.value === value;
        return (
          <Pressable
            key={s.value}
            onPress={() => onChange(s.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            className={cn('flex-row items-center gap-3 rounded-xl border px-4 py-3', on ? 'border-accent bg-sage' : 'border-field-border bg-field')}>
            <Icon sf={s.sf} ion={s.ion} size={18} color={on ? Palette.forest : Palette.muted} />
            <View className="flex-1">
              <Text className="text-[15px] font-medium text-foreground">{s.title}</Text>
              <Text className="text-xs text-muted">{s.hint}</Text>
            </View>
            <Icon sf={on ? 'checkmark.circle.fill' : 'circle'} ion={on ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={on ? Palette.forest : Palette.muted} />
          </Pressable>
        );
      })}
    </View>
  );
}
