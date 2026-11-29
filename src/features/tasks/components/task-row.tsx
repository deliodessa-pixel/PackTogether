import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable as RNPressable, Text, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Palette } from '@/constants/theme';
import { useTripStore } from '@/features/trip/store/trip-store';
import type { Task, Traveler } from '@/features/trip/types';
import { isRTL } from '@/features/trip/utils';
import { springs, timing } from '@/lib/motion';
import { dueLabel, isOverdue, personName, taskCategory } from '../utils';

const rtl = (s: string) => (isRTL(s) ? ({ writingDirection: 'rtl', textAlign: 'right' } as const) : undefined);

/**
 * One to-do, journal style. The circle is the signature moment: it presses in, washes sage
 * with a springy check, the title softens and a success haptic lands. Tap the row to edit.
 */
export function TaskRow({ task, travelers, onError }: { task: Task; travelers: Traveler[]; onError: (msg: string) => void }) {
  const updateTask = useTripStore((s) => s.updateTask);
  const done = task.status === 'done';
  const skipped = task.status === 'skipped';
  const late = isOverdue(task);
  const who = personName(travelers, task.responsible_id);
  const cat = taskCategory(task.category);
  const subsDone = task.subtasks.filter((s) => s.done).length;
  const [busy, setBusy] = useState(false);

  const fill = useSharedValue(done ? 1 : 0);
  const scale = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    fill.set(done ? withSpring(1, springs.settle) : withTiming(0, timing.exit));
  }, [done, fill]);

  const ring = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    backgroundColor: interpolateColor(fill.get(), [0, 1], [Palette.card, Palette.forest]),
    borderColor: interpolateColor(fill.get(), [0, 1], [late ? Palette.terracotta : '#BFB3A2', Palette.forest]),
  }));
  const mark = useAnimatedStyle(() => ({ opacity: fill.get(), transform: [{ scale: 0.3 + fill.get() * 0.7 }, { rotate: `${(1 - fill.get()) * -30}deg` }] }));

  // Done ↔ reopen. Not Needed reopens to To Do. Never completes anything on its own.
  const toggle = async () => {
    if (busy) return;
    scale.set(withSequence(withTiming(0.8, timing.exit), withSpring(1, springs.settle)));
    if (!done) Presets.System.notificationSuccess();
    else Presets.System.selection();
    setBusy(true);
    try {
      await updateTask(task, { status: done || skipped ? 'todo' : 'done' });
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Couldn’t save that.');
    } finally {
      setBusy(false);
    }
  };

  const meta: string[] = [cat.label];
  if (who) meta.push(who);
  if (task.subtasks.length) meta.push(`${subsDone}/${task.subtasks.length} steps`);

  return (
    <RNPressable
      onPress={() => router.push({ pathname: '/task', params: { id: task.id } })}
      accessibilityLabel={`${task.title}, ${skipped ? 'not needed' : task.status === 'doing' ? 'in progress' : done ? 'done' : 'to do'}`}
      className="flex-row items-center gap-3 py-3.5">
      <RNPressable onPress={toggle} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={done ? `Reopen ${task.title}` : `Complete ${task.title}`}>
        <Animated.View style={[{ width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' }, ring]}>
          <Animated.View style={mark}>
            <Icon sf="checkmark" ion="checkmark" size={14} color={Palette.white} />
          </Animated.View>
        </Animated.View>
      </RNPressable>

      <View className="flex-1 gap-0.5">
        <Text
          className={done || skipped ? 'text-[15px] text-muted' : 'text-[15px] text-foreground'}
          style={[{ textDecorationLine: skipped ? 'line-through' : 'none' }, rtl(task.title)]}
          numberOfLines={2}>
          {task.title}
        </Text>
        <View className="flex-row flex-wrap items-center gap-x-1.5">
          <Icon sf={cat.sf} ion={cat.ion} size={11} color={Palette.muted} />
          <Text className="text-xs text-muted" numberOfLines={1}>{meta.join(' · ')}</Text>
          {task.link ? <Icon sf="wallet.pass" ion="wallet-outline" size={11} color={Palette.dustyInk} /> : null}
        </View>
      </View>

      <View className="items-end gap-1">
        {task.status === 'doing' ? (
          <View className="rounded-full bg-dusty px-2 py-0.5"><Text className="text-[11px] font-semibold text-dusty-ink">In progress</Text></View>
        ) : skipped ? (
          <View className="rounded-full bg-surface-secondary px-2 py-0.5"><Text className="text-[11px] font-semibold text-muted">Not needed</Text></View>
        ) : null}
        {task.due_date && !done && !skipped ? (
          <Text className={late ? 'text-xs font-semibold text-peach-ink' : 'text-xs text-muted'} style={{ fontVariant: ['tabular-nums'] }}>{dueLabel(task)}</Text>
        ) : null}
      </View>
    </RNPressable>
  );
}
