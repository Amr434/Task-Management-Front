import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { NO_SPRINTS, currentSprint, useSprintStore } from '@task/core/features/sprints/store';
import { dayKeyOf, sprintDay } from '@task/core/features/sprints/dates';
import { formatDay, formatDayRange } from '@task/core/features/sprints/format';
import { nextSprintDraft, sprintDraftProblem, type SprintDraft } from '@task/core/features/sprints/plan';
import type { Sprint } from '@task/core/features/sprints/types';
import { getTasksByProject } from '@task/core/features/tasks/api';
import type { TaskItem } from '@task/core/features/tasks/types';

import { DatePickerSheet } from '@/components/date-picker-sheet';
import { Icon } from '@/components/icon';
import { ErrorState, Field, Loading, PrimaryButton } from '@/components/ui';
import { useTheme } from '@/theme';

/**
 * A project's sprints: add the next one (prefilled to follow the last), edit a
 * sprint's name and dates, or delete it. Deleting keeps its tasks; they just
 * leave the sprint.
 */
export default function SprintsScreen() {
  const theme = useTheme();
  const navigation = useNavigation();
  const { projectId: pid, name } = useLocalSearchParams<{ projectId: string; name?: string }>();
  const projectId = Number(pid);

  const sprints = useSprintStore((s) => s.byProjectId[projectId]) ?? NO_SPRINTS;
  const { load, add, update, remove } = useSprintStore.getState();

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<SprintDraft>({ name: '', startDate: '', endDate: '' });
  const [picking, setPicking] = useState<'start' | 'end' | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: name ? `Sprints · ${name}` : 'Sprints' });
  }, [navigation, name]);

  const refresh = useCallback(async () => {
    try {
      const [list] = await Promise.all([load(projectId, true), getTasksByProject(projectId).then(setTasks)]);
      return list;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sprints');
      return null;
    }
  }, [load, projectId]);

  useEffect(() => {
    refresh().then((list) => {
      if (list) setDraft(nextSprintDraft(list));
    }).finally(() => setLoading(false));
  }, [refresh]);

  const running = useMemo(() => currentSprint(sprints), [sprints]);
  const countFor = (id: number) => tasks.filter((t) => t.sprintId === id).length;

  const startEdit = (s: Sprint) => {
    setEditingId(s.id);
    setDraft({ name: s.name, startDate: sprintDay(s.startDate), endDate: sprintDay(s.endDate) });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(nextSprintDraft(sprints));
  };

  const save = async () => {
    const problem = sprintDraftProblem(draft);
    if (problem) {
      Alert.alert(problem === 'name' ? 'Give the sprint a name.' : 'The end date must be on or after the start date.');
      return;
    }
    setSaving(true);
    try {
      const data = { name: draft.name.trim(), startDate: draft.startDate, endDate: draft.endDate };
      if (editingId === null) {
        const created = await add(projectId, data);
        setDraft(nextSprintDraft([...sprints, created]));
      } else {
        await update(projectId, editingId, data);
        setEditingId(null);
        setDraft(nextSprintDraft(useSprintStore.getState().byProjectId[projectId] ?? []));
      }
    } catch (err) {
      Alert.alert('Could not save the sprint', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (s: Sprint) => {
    Alert.alert('Delete sprint', `Delete "${s.name}"? Its tasks stay in the list; they just leave the sprint.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await remove(projectId, s.id);
            setTasks((cur) => cur.map((t) => (t.sprintId === s.id ? { ...t, sprintId: null } : t)));
            if (editingId === s.id) cancelEdit();
          } catch (err) {
            Alert.alert('Could not delete the sprint', err instanceof Error ? err.message : 'Please try again.');
          }
        },
      },
    ]);
  };

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={() => { setError(null); void refresh(); }} />;

  return (
    <ScrollView style={{ backgroundColor: theme.bgMain }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      {sprints.length === 0 ? (
        <Text style={[styles.empty, { color: theme.textSecondary }]}>No sprints yet. Add the first one below.</Text>
      ) : (
        <View style={[styles.list, { borderColor: theme.border }]}>
          {sprints.map((s, i) => (
            <View
              key={s.id}
              style={[
                styles.row,
                { borderTopColor: theme.border, borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth },
                editingId === s.id ? { backgroundColor: theme.accentMuted } : null,
              ]}
            >
              <Pressable style={styles.rowMain} onPress={() => startEdit(s)} accessibilityLabel={`Edit ${s.name}`}>
                <View style={styles.rowTitle}>
                  <Text style={[styles.rowName, { color: theme.textPrimary }]} numberOfLines={1}>{s.name}</Text>
                  {running?.id === s.id ? (
                    <View style={styles.badge}><Text style={styles.badgeText}>Current</Text></View>
                  ) : null}
                </View>
                <Text style={[styles.rowMeta, { color: theme.textSecondary }]}>
                  {formatDayRange(s.startDate, s.endDate)} · {countFor(s.id)} tasks
                </Text>
              </Pressable>
              <Pressable hitSlop={10} onPress={() => startEdit(s)} accessibilityLabel={`Edit ${s.name}`}>
                <Icon name="edit" size={19} color={theme.textSecondary} />
              </Pressable>
              <Pressable hitSlop={10} onPress={() => confirmDelete(s)} accessibilityLabel={`Delete ${s.name}`}>
                <Icon name="trash" size={19} color={theme.danger} />
              </Pressable>
            </View>
          ))}
        </View>
      )}

      <View style={[styles.form, { borderColor: theme.border, backgroundColor: theme.bgCanvas }]}>
        <Text style={[styles.formTitle, { color: theme.textPrimary }]}>{editingId === null ? 'Add sprint' : 'Edit sprint'}</Text>
        <Field label="Name" value={draft.name} onChangeText={(v) => setDraft({ ...draft, name: v })} placeholder="e.g. Sprint 4" maxLength={80} />
        <DateRow label="Start" value={draft.startDate} onPress={() => setPicking('start')} />
        <DateRow label="End" value={draft.endDate} onPress={() => setPicking('end')} />
        <View style={{ height: 14 }} />
        <PrimaryButton label={editingId === null ? 'Add sprint' : 'Save changes'} onPress={save} busy={saving} />
        {editingId !== null ? (
          <Pressable onPress={cancelEdit} style={styles.cancel} accessibilityRole="button">
            <Text style={{ color: theme.textSecondary, fontWeight: '600' }}>Cancel</Text>
          </Pressable>
        ) : null}
      </View>

      <DatePickerSheet
        visible={picking !== null}
        value={picking === 'start' ? `${draft.startDate}T12:00:00` : picking === 'end' ? `${draft.endDate}T12:00:00` : undefined}
        onClose={() => setPicking(null)}
        onSave={(iso) => {
          const key = dayKeyOf(iso);
          if (key) setDraft((d) => (picking === 'start' ? { ...d, startDate: key } : { ...d, endDate: key }));
          setPicking(null);
        }}
      />
    </ScrollView>
  );
}

function DateRow({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.dateRow, { borderColor: theme.border, backgroundColor: pressed ? theme.bgHover : theme.bgSurface }]}
    >
      <Icon name="calendar" size={18} color={theme.textSecondary} />
      <Text style={[styles.dateLabel, { color: theme.textSecondary }]}>{label}</Text>
      <Text style={[styles.dateValue, { color: theme.textPrimary }]}>{value ? formatDay(value) : 'Pick a date'}</Text>
      <Icon name="chevronRight" size={18} color={theme.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 140, gap: 18 },
  empty: { fontSize: 14, textAlign: 'center', marginTop: 8 },
  list: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 14, paddingVertical: 12 },
  rowMain: { flex: 1, gap: 2 },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowName: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  rowMeta: { fontSize: 12 },
  badge: { backgroundColor: 'rgba(0, 200, 117, 0.14)', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  badgeText: { color: '#00a862', fontSize: 11, fontWeight: '700' },
  form: { borderWidth: 1, borderRadius: 12, padding: 14 },
  formTitle: { fontSize: 15, fontWeight: '700', marginBottom: 10 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, height: 48, marginTop: 10 },
  dateLabel: { fontSize: 14, width: 44 },
  dateValue: { flex: 1, fontSize: 15, fontWeight: '600' },
  cancel: { alignItems: 'center', paddingVertical: 12 },
});
