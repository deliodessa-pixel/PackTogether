import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { Switch } from 'heroui-native';
import { useState } from 'react';
import { Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Icon } from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Segmented } from '@/components/segmented';
import { Palette } from '@/constants/theme';
import { cancelReminder, reminderFor, remindersAvailable, setReminder } from '@/features/tasks/reminders';
import { addDays, fromYmd, shortDate, TASK_CATEGORIES, TASK_STATUSES, ymd } from '@/features/tasks/utils';
import { Chip } from '@/features/trip/components/chips';
import { ErrorNote, Field, PaperButton } from '@/features/trip/components/form';
import { useTasks, useTrip } from '@/features/trip/hooks/use-trip-sync';
import { useTripStore } from '@/features/trip/store/trip-store';
import type { TaskCategory, TaskInput, TaskStatus, TaskSubtask } from '@/features/trip/types';
import { isRTL } from '@/features/trip/utils';
import { confirmDelete } from '@/lib/confirm';

const STATUS_KEYS = TASK_STATUSES.map((s) => s.key) as TaskStatus[];
const newId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function pickOnAndroid(value: Date, mode: 'date' | 'time', onPick: (d: Date) => void, minimumDate?: Date) {
  DateTimePickerAndroid.open({ value, mode, minimumDate, onValueChange: (_e, d) => d && onPick(d) });
}

/** "Sat, Dec 2 at 9:00" */
const whenLabel = (d: Date) => `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} at ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;

export default function TaskSheet() {
  const { id, link: linkParam } = useLocalSearchParams<{ id?: string; link?: string }>();
  const data = useTrip();
  const tasks = useTasks();
  const addTask = useTripStore((s) => s.addTask);
  const updateTask = useTripStore((s) => s.updateTask);
  const deleteTask = useTripStore((s) => s.deleteTask);
  const task = id ? tasks.find((t) => t.id === id) : undefined;
  const travelers = data?.travelers ?? [];
  const docs = data?.documents ?? [];
  const today = ymd(new Date());
  const beforeTrip = data?.trip.start_date ? addDays(data.trip.start_date, -1) : '';

  const [title, setTitle] = useState(task?.title ?? '');
  const [category, setCategory] = useState<TaskCategory>(task?.category ?? 'other');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [due, setDue] = useState(task?.due_date ?? '');
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? 'todo');
  const [responsibleId, setResponsibleId] = useState<string | null>(task?.responsible_id ?? null);
  const [subtasks, setSubtasks] = useState<TaskSubtask[]>(task?.subtasks ?? []);
  const [newSub, setNewSub] = useState('');
  const [link, setLink] = useState(task?.link ?? linkParam ?? '');
  const savedReminder = task ? reminderFor(task.id) : null;
  const [remind, setRemind] = useState(!!savedReminder);
  const defaultRemindAt = () => {
    const base = due && due >= today ? fromYmd(due) : fromYmd(addDays(today, 1));
    base.setHours(9, 0, 0, 0);
    if (base.getTime() < Date.now()) base.setDate(base.getDate() + 1);
    return base;
  };
  const [remindAt, setRemindAt] = useState<Date>(savedReminder ?? defaultRemindAt());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  if (id && !task) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-background px-8">
        <Text className="text-center text-[15px] text-muted">This to-do was removed by someone in the family.</Text>
        <PaperButton label="Close" onPress={() => router.back()} />
      </View>
    );
  }

  const dueChoices = [
    { key: '', label: 'No date' },
    { key: today, label: 'Today' },
    { key: addDays(today, 1), label: 'Tomorrow' },
    ...(beforeTrip && beforeTrip > addDays(today, 1) ? [{ key: beforeTrip, label: 'Day before we leave' }] : []),
  ];
  const customDue = !!due && !dueChoices.some((c) => c.key === due);

  const addSub = () => {
    const t = newSub.trim();
    if (!t) return;
    setSubtasks((s) => [...s, { id: newId(), title: t, done: false }]);
    setNewSub('');
  };

  const applyReminder = async (taskId: string, taskTitle: string) => {
    if (!remind) {
      await cancelReminder(taskId);
      return true;
    }
    if (savedReminder && savedReminder.getTime() === remindAt.getTime()) return true;
    const r = await setReminder(taskId, taskTitle, remindAt);
    if (r.ok) return true;
    setRemind(false);
    setNote(
      r.reason === 'denied'
        ? 'Saved. Notifications are off for TikYarok, so no reminder was set. You can turn them on in your phone’s Settings.'
        : r.reason === 'past'
          ? 'Saved. That reminder time has passed, so no reminder was set.'
          : 'Saved. Reminders need the latest version of the app on this phone.',
    );
    return false;
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    setNote(null);
    const body: TaskInput = { title: title.trim(), category, notes: notes.trim(), dueDate: due, responsibleId, subtasks, link };
    try {
      if (!task) {
        const created = await addTask(body);
        if (created && !(await applyReminder(created.id, created.title))) return;
      } else {
        const patch: TaskInput = {};
        if (body.title !== task.title) patch.title = body.title;
        if (category !== task.category) patch.category = category;
        if (body.notes !== task.notes) patch.notes = body.notes;
        if (due !== task.due_date) patch.dueDate = due;
        if (status !== task.status) patch.status = status;
        if (responsibleId !== task.responsible_id) patch.responsibleId = responsibleId;
        if (JSON.stringify(subtasks) !== JSON.stringify(task.subtasks)) patch.subtasks = subtasks;
        if (link !== task.link) patch.link = link;
        if (Object.keys(patch).length) await updateTask(task, patch);
        const open = status === 'todo' || status === 'doing';
        if (!open) await cancelReminder(task.id);
        else if (!(await applyReminder(task.id, body.title ?? task.title))) return;
      }
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t save that. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    task &&
    confirmDelete({
      title: 'Delete this to-do?',
      message: 'It disappears for the whole family.',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await deleteTask(task.id);
          await cancelReminder(task.id);
          router.back();
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Couldn’t delete it. Try again.');
        }
      },
    });

  const pickDue = (d: Date) => setDue(ymd(d));
  const dueDate = due ? fromYmd(due) : fromYmd(addDays(today, 1));
  const linkedDoc = link.startsWith('doc:') ? docs.find((d) => d.id === link.slice(4)) : undefined;

  return (
    <View className="flex-1 bg-background">
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pt-6 android:pt-safe-offset-4 pb-safe-offset-4 gap-5">
        <View className="flex-row items-center justify-between gap-3">
          <Text className="flex-1 font-serif text-[24px] text-foreground">{task ? 'Edit to-do' : 'New to-do'}</Text>
          {task ? (
            <Pressable onPress={remove} accessibilityLabel="Delete to-do" hitSlop={8} className="size-9 items-center justify-center rounded-full bg-blush">
              <Icon sf="trash" ion="trash-outline" size={16} color={Palette.peachInk} />
            </Pressable>
          ) : null}
        </View>

        <Field
          label="What needs doing"
          value={title}
          onChangeText={setTitle}
          placeholder="Buy travel insurance"
          autoFocus={!task}
          returnKeyType="done"
          style={isRTL(title) ? { writingDirection: 'rtl', textAlign: 'right' } : undefined}
        />

        {task ? (
          <View className="gap-2">
            <Text className="text-[13px] font-medium text-muted">Status</Text>
            <Segmented values={STATUS_KEYS} labels={TASK_STATUSES.map((s) => s.label)} value={status} onChange={setStatus} />
          </View>
        ) : null}

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">Category</Text>
          <View className="flex-row flex-wrap gap-2">
            {TASK_CATEGORIES.map((c) => (
              <Chip key={c.key} label={c.label} icon={c} selected={category === c.key} onPress={() => setCategory(c.key)} />
            ))}
          </View>
        </View>

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">Due</Text>
          <View className="flex-row flex-wrap items-center gap-2">
            {dueChoices.map((c) => (
              <Chip key={c.key || 'none'} label={c.label} tone="dusty" selected={due === c.key} onPress={() => setDue(c.key)} />
            ))}
            {Platform.OS === 'android' ? (
              <Chip label={customDue ? shortDate(due) : 'Pick a date'} tone="dusty" selected={customDue} icon={{ sf: 'calendar', ion: 'calendar-outline' }} onPress={() => pickOnAndroid(dueDate, 'date', pickDue)} />
            ) : null}
            {Platform.OS === 'ios' ? (
              <View className={customDue ? 'rounded-full bg-dusty px-1' : ''}>
                <DateTimePicker value={dueDate} mode="date" display="compact" accentColor={Palette.forest} onValueChange={(_e, d) => d && pickDue(d)} />
              </View>
            ) : null}
          </View>
        </View>

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">Who’s doing it (optional)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
            <Chip label="No one yet" tone="dusty" selected={!responsibleId} onPress={() => setResponsibleId(null)} />
            {travelers.map((t) => (
              <Chip key={t.id} label={t.id === data?.meTravelerId ? `${t.name} (me)` : t.name} tone="dusty" selected={responsibleId === t.id} onPress={() => setResponsibleId(t.id)} />
            ))}
          </ScrollView>
        </View>

        {Platform.OS !== 'web' ? (
          <View className="gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1">
                <Text className="text-[15px] text-foreground">Remind me on this phone</Text>
                {!remindersAvailable() ? <Text className="text-xs text-muted">Needs the latest version of the app.</Text> : null}
              </View>
              <Switch isSelected={remind} onSelectedChange={(v) => { setNote(null); setRemind(v); }} isDisabled={!remindersAvailable()} />
            </View>
            {remind ? (
              Platform.OS === 'ios' ? (
                <View className="flex-row items-center justify-between">
                  <Text className="text-[14px] text-muted">When</Text>
                  <DateTimePicker value={remindAt} mode="datetime" display="compact" accentColor={Palette.forest} minimumDate={new Date()} onValueChange={(_e, d) => d && setRemindAt(d)} />
                </View>
              ) : (
                <Pressable
                  onPress={() => pickOnAndroid(remindAt, 'date', (d) => {
                    const next = new Date(d);
                    next.setHours(remindAt.getHours(), remindAt.getMinutes(), 0, 0);
                    pickOnAndroid(next, 'time', setRemindAt);
                  }, new Date())}
                  className="flex-row items-center justify-between">
                  <Text className="text-[14px] text-muted">When</Text>
                  <Text className="text-[14px] font-semibold text-sage-ink">{whenLabel(remindAt)}</Text>
                </Pressable>
              )
            ) : null}
          </View>
        ) : null}

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">Steps (optional)</Text>
          {subtasks.length ? (
            <View className="rounded-2xl border border-border bg-surface px-4">
              {subtasks.map((s, n) => (
                <View key={s.id} className={n ? 'flex-row items-center gap-3 border-t border-separator py-2.5' : 'flex-row items-center gap-3 py-2.5'}>
                  <Pressable
                    onPress={() => setSubtasks((all) => all.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: s.done }}
                    accessibilityLabel={s.title}
                    hitSlop={8}
                    className={s.done ? 'size-5 items-center justify-center rounded-md bg-accent' : 'size-5 items-center justify-center rounded-md border-[1.5px] border-border'}>
                    {s.done ? <Icon sf="checkmark" ion="checkmark" size={12} color={Palette.white} /> : null}
                  </Pressable>
                  <Text className={s.done ? 'flex-1 text-[14px] text-muted' : 'flex-1 text-[14px] text-foreground'} style={isRTL(s.title) ? { writingDirection: 'rtl', textAlign: 'right' } : undefined}>{s.title}</Text>
                  <Pressable onPress={() => setSubtasks((all) => all.filter((x) => x.id !== s.id))} accessibilityLabel={`Remove ${s.title}`} hitSlop={8}>
                    <Icon sf="xmark" ion="close" size={13} color={Palette.muted} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
          <View className="flex-row items-center gap-2">
            <TextInput
              value={newSub}
              onChangeText={setNewSub}
              onSubmitEditing={addSub}
              submitBehavior="submit"
              placeholder="Add a step"
              placeholderTextColor={Palette.muted}
              returnKeyType="done"
              className="flex-1 rounded-2xl border border-border bg-surface px-4 py-3 text-[15px] leading-none text-foreground"
            />
            <Pressable onPress={addSub} isDisabled={!newSub.trim()} accessibilityLabel="Add step" className="size-11 items-center justify-center rounded-full bg-surface-secondary">
              <Icon sf="plus" ion="add" size={18} color={Palette.sageInk} />
            </Pressable>
          </View>
        </View>

        <View className="gap-2">
          <Text className="text-[13px] font-medium text-muted">Link to the Wallet (optional)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
            <Chip label="None" selected={!link} onPress={() => setLink('')} />
            <Chip label="Travel Wallet" icon={{ sf: 'wallet.pass', ion: 'wallet-outline' }} selected={link === 'wallet'} onPress={() => setLink('wallet')} />
            {docs.map((d) => (
              <Chip key={d.id} label={d.placeholder ? `${d.title} (example)` : d.title} selected={link === `doc:${d.id}`} onPress={() => setLink(`doc:${d.id}`)} />
            ))}
          </ScrollView>
          {linkedDoc?.placeholder ? (
            <Text className="text-xs text-peach-ink">That one is an example booking, not a real document. Add the real one in the Wallet.</Text>
          ) : null}
          {task?.link ? (
            <Pressable onPress={() => { const docId = task.link.startsWith('doc:') ? task.link.slice(4) : ''; router.back(); if (docId && docs.some((d) => d.id === docId)) router.push({ pathname: '/wallet-entry', params: { id: docId } }); else router.navigate('/wallet'); }} className="flex-row items-center gap-1.5 self-start py-1">
              <Icon sf="arrow.up.right.square" ion="open-outline" size={14} color={Palette.dustyInk} />
              <Text className="text-[14px] font-medium text-dusty-ink">Open in Wallet</Text>
            </Pressable>
          ) : null}
        </View>

        <Field label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Policy number, website, who to call" multiline />

        {note ? <Text className="rounded-2xl bg-dusty px-4 py-3 text-[14px] text-dusty-ink">{note}</Text> : null}
        <ErrorNote message={error} />
        {note ? (
          <PaperButton label="Done" onPress={() => router.back()} />
        ) : (
          <PaperButton label={task ? 'Save changes' : 'Add to Before We Go'} onPress={save} busy={busy} disabled={!title.trim()} />
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}
