import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { shortDate, TASK_TEMPLATES, taskCategory, templateDue } from '@/features/tasks/utils';
import { ErrorNote, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { useTasks, useTrip } from '@/features/trip/hooks/use-trip-sync';
import { useTripStore } from '@/features/trip/store/trip-store';

const norm = (s: string) => s.trim().toLowerCase();

/** Starter to-dos the family reviews. Nothing is picked for them and nothing starts done. */
export default function TaskTemplatesModal() {
  const data = useTrip();
  const tasks = useTasks();
  const addTasks = useTripStore((s) => s.addTasks);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const have = new Set(tasks.map((t) => norm(t.title)));
  const start = data?.trip.start_date ?? '';
  const toggle = (key: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      await addTasks(
        TASK_TEMPLATES.filter((t) => picked.has(t.key)).map((t) => ({
          title: t.title,
          category: t.category,
          notes: t.notes ?? '',
          dueDate: templateDue(t, start),
          link: t.link ?? '',
          subtasks: t.subtasks ?? [],
        })),
      );
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t add them. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5">
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1 gap-1">
            <Text className="font-serif text-[24px] text-foreground">Start from templates</Text>
            <Text className="text-[14px] text-muted">Pick what fits this trip. Each one starts as To Do, with a due date counted back from departure.</Text>
          </View>
          <Pressable onPress={() => router.back()} accessibilityLabel="Close" hitSlop={8} className="size-9 items-center justify-center rounded-full bg-surface-secondary">
            <Icon sf="xmark" ion="close" size={15} color={Palette.ink} />
          </Pressable>
        </View>

        <Panel className="py-1">
          {TASK_TEMPLATES.map((t, n) => {
            const on = picked.has(t.key);
            const already = have.has(norm(t.title));
            const cat = taskCategory(t.category);
            const due = templateDue(t, start);
            const extra = [cat.label, due ? `Due ${shortDate(due)}` : '', t.subtasks?.length ? `${t.subtasks.length} steps` : '', already ? 'Already on your list' : '']
              .filter(Boolean)
              .join(' · ');
            return (
              <Pressable
                key={t.key}
                onPress={() => toggle(t.key)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t.title}
                className={n ? 'flex-row items-center gap-3 border-t border-separator py-3' : 'flex-row items-center gap-3 py-3'}>
                <View className={on ? 'size-6 items-center justify-center rounded-full bg-accent' : 'size-6 items-center justify-center rounded-full border-[1.5px] border-border'}>
                  {on ? <Icon sf="checkmark" ion="checkmark" size={13} color={Palette.white} /> : null}
                </View>
                <View className="flex-1 gap-0.5">
                  <Text className={already ? 'text-[15px] text-muted' : 'text-[15px] text-foreground'}>{t.title}</Text>
                  <Text className="text-xs text-muted">{extra}</Text>
                </View>
                <Icon sf={cat.sf} ion={cat.ion} size={16} color={Palette.sageInk} />
              </Pressable>
            );
          })}
        </Panel>

        <ErrorNote message={error} />
        <PaperButton
          label={picked.size ? `Add ${picked.size} to-do${picked.size === 1 ? '' : 's'}` : 'Pick a few to add'}
          onPress={add}
          busy={busy}
          disabled={!picked.size}
        />
      </ScrollView>
    </View>
  );
}
