import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Presets } from 'react-native-pulsar';

import { Icon } from '@/components/icon';
import { Image } from '@/components/image';
import { Pressable } from '@/components/pressable';
import { Palette } from '@/constants/theme';
import { TaskRow } from '@/features/tasks/components/task-row';
import { pruneReminders } from '@/features/tasks/reminders';
import { filterTasks, isOpen, TASK_FILTERS, taskStats, type TaskFilter } from '@/features/tasks/utils';
import { Chip } from '@/features/trip/components/chips';
import { ErrorNote, PaperButton } from '@/features/trip/components/form';
import { Panel } from '@/features/trip/components/panel';
import { ProgressRing } from '@/features/trip/components/progress-ring';
import { StatusScrim } from '@/features/trip/components/status-scrim';
import { useTasks, useTrip } from '@/features/trip/hooks/use-trip-sync';
import { fadeIn, reflow, springs, timing } from '@/lib/motion';

const journal = require('@/assets/images/before-we-go.jpg');

/** The sage ribbon that springs up once everything is done. */
function Celebration({ show }: { show: number }) {
  const y = useSharedValue(0);
  const o = useSharedValue(0);
  useEffect(() => {
    if (!show) return;
    o.set(withSequence(withTiming(1, timing.enter), withDelay(2000, withTiming(0, timing.exit))));
    y.set(withSequence(withTiming(16, { duration: 0 }), withSpring(0, springs.settle)));
  }, [show, o, y]);
  const style = useAnimatedStyle(() => ({ opacity: o.get(), transform: [{ translateY: y.get() }, { scale: 0.94 + o.get() * 0.06 }] }));
  return (
    <Animated.View pointerEvents="none" style={style} className="absolute inset-x-0 -top-2 z-10 items-center">
      <View className="flex-row items-center gap-2 rounded-full bg-accent px-5 py-2.5 shadow-md">
        <Icon sf="checkmark.seal.fill" ion="checkmark-done-circle" size={18} color={Palette.white} />
        <Text className="font-serif text-[16px] text-accent-foreground">All set. Adventure ready!</Text>
      </View>
    </Animated.View>
  );
}

const EMPTY: Record<TaskFilter, string> = {
  upcoming: 'Nothing coming up. Enjoy the calm.',
  overdue: 'Nothing is late.',
  completed: 'Nothing ticked off yet.',
  all: 'No to-dos yet. Add one, or start from the templates.',
};

export default function BeforeWeGoScreen() {
  const data = useTrip();
  const tasks = useTasks();
  const [filter, setFilter] = useState<TaskFilter>('upcoming');
  const [mine, setMine] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [party, setParty] = useState(0);

  const me = data?.meTravelerId ?? null;
  const scoped = mine && me ? tasks.filter((t) => t.responsible_id === me) : tasks;
  const stats = taskStats(tasks);
  const skipped = tasks.filter((t) => t.status === 'skipped').length;
  const list = filterTasks(scoped, filter);

  // Reminders for tasks someone finished or removed are cancelled on this phone.
  const openKey = tasks.filter(isOpen).map((t) => t.id).join(',');
  useEffect(() => {
    pruneReminders(new Set(openKey ? openKey.split(',') : []));
  }, [openKey]);

  // Celebrate only on the move to 100%, never on opening the screen.
  const prev = useRef<number | null>(null);
  useEffect(() => {
    const was = prev.current;
    prev.current = stats.pct;
    if (was !== null && was < 100 && stats.pct === 100 && stats.total > 0) {
      Presets.System.notificationSuccess();
      setParty((n) => n + 1);
    }
  }, [stats.pct, stats.total]);

  if (!data) return <View className="flex-1 bg-background" />;
  const travelers = data.travelers;

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="px-5 pt-safe-offset-2 pb-safe-offset-6 gap-5" showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center">
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            accessibilityLabel="Back"
            hitSlop={8}
            className="size-9 items-center justify-center rounded-full bg-surface-secondary">
            <Icon sf="chevron.left" ion="chevron-back" size={16} color={Palette.ink} />
          </Pressable>
        </View>

        <View className="flex-row items-center gap-4">
          <View className="flex-1 gap-1.5">
            <Text className="font-serif text-[30px] leading-[36px] text-foreground">Before We Go</Text>
            <Text className="text-[15px] text-muted">Everything to do before the adventure begins.</Text>
          </View>
          <Image source={journal} className="size-[96px] rounded-3xl" contentFit="cover" />
        </View>

        <Panel tone="sage" className="flex-row items-center gap-4">
          <ProgressRing pct={stats.pct} size={78} stroke={7} caption="Ready" />
          <View className="flex-1 gap-1">
            <Text className="font-serif text-[19px] text-foreground" style={{ fontVariant: ['tabular-nums'] }}>
              {stats.total ? `${stats.done} of ${stats.total} done` : 'A fresh page'}
            </Text>
            <Text className="text-[13px] text-sage-ink">
              {stats.open ? `${stats.open} still to do` : stats.total ? 'Everything is taken care of.' : 'Plan the bookings, papers and chores.'}
              {skipped ? ` · ${skipped} not needed` : ''}
            </Text>
            {stats.overdue ? (
              <Pressable onPress={() => setFilter('overdue')} className="mt-1 flex-row items-center gap-1.5 self-start rounded-full bg-blush px-2.5 py-1">
                <Icon sf="exclamationmark.circle" ion="alert-circle-outline" size={13} color={Palette.peachInk} />
                <Text className="text-xs font-semibold text-peach-ink">{stats.overdue} overdue</Text>
              </Pressable>
            ) : null}
          </View>
        </Panel>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" className="-mx-5" contentContainerStyle={{ paddingHorizontal: 20 }}>
          {TASK_FILTERS.map((f) => {
            const n = filterTasks(scoped, f.key).length;
            return <Chip key={f.key} label={n ? `${f.label} ${n}` : f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} />;
          })}
          {me ? (
            <Chip label="Mine" tone="dusty" icon={{ sf: 'person.crop.circle', ion: 'person-circle-outline' }} selected={mine} onPress={() => setMine((m) => !m)} />
          ) : null}
        </ScrollView>

        <ErrorNote message={error} />

        <View>
          <Celebration show={party} />
          <Panel className="py-1">
            {list.length === 0 ? (
              <Text className="py-6 text-center text-[14px] text-muted">{mine && tasks.length ? 'Nothing here is yours.' : EMPTY[filter]}</Text>
            ) : (
              list.map((t, n) => (
                <Animated.View key={t.id} layout={reflow} entering={fadeIn} className={n ? 'border-t border-separator' : ''}>
                  <TaskRow task={t} travelers={travelers} onError={setError} />
                </Animated.View>
              ))
            )}
          </Panel>
        </View>

        <View className="gap-3">
          <PaperButton label="Add a to-do" icon={{ sf: 'plus', ion: 'add' }} onPress={() => { setError(null); router.push('/task'); }} />
          <PaperButton tone="sage" label="Start from templates" icon={{ sf: 'list.bullet.clipboard', ion: 'clipboard-outline' }} onPress={() => router.push('/task-templates')} />
          <Text className="text-center text-xs text-muted">Tap the circle to tick it off · tap a to-do to edit it</Text>
        </View>
      </ScrollView>
      <StatusScrim />
    </View>
  );
}
