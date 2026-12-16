import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useAuthStore } from '@task/core/features/auth/store/useAuthStore';
import { NO_SPRINTS, currentSprint, useSprintStore } from '@task/core/features/sprints/store';
import { dayKeyOf, sprintDay } from '@task/core/features/sprints/dates';
import { formatDay } from '@task/core/features/sprints/format';
import { matchesPeopleAndSprint, tasksDueIn, thisMonth, thisWeek, type DayRange } from '@task/core/features/sprints/report';
import type { SprintFilter } from '@task/core/features/sprints/types';
import { getTasksByProject } from '@task/core/features/tasks/api';
import { TaskStatus, type TaskItem } from '@task/core/features/tasks/types';

import { DatePickerSheet } from '@/components/date-picker-sheet';
import { Icon } from '@/components/icon';
import { ErrorState, Loading, PrimaryButton } from '@/components/ui';
import { STATUS_META } from '@/features/tasks/display';
import { REPORT_PAGE, buildReportHtml, type ReportStatus } from '@/features/sprints/report-html';
import { useTheme } from '@/theme';

const statusOf = (task: TaskItem): ReportStatus => {
  const meta = STATUS_META[task.status as TaskStatus];
  return meta ? { label: meta.label, color: meta.color } : { label: 'Custom status', color: '#87909e' };
};

/**
 * "PDF report" on a phone: pick a date range (or a sprint's dates), see how
 * many tasks are due in it, then create the PDF and share or save it from the
 * system share sheet.
 */
export default function ReportScreen() {
  const theme = useTheme();
  const navigation = useNavigation();
  const params = useLocalSearchParams<{ projectId: string; name?: string; people?: string; sprint?: string }>();
  const projectId = Number(params.projectId);
  const projectName = params.name || 'Project';
  const user = useAuthStore((s) => s.user);

  // The project screen's filters, passed along so the report can follow them.
  const filter = useMemo(() => {
    const assigneeIds = (params.people ?? '').split(',').filter(Boolean).map(Number);
    const sprint: SprintFilter = params.sprint === 'none' ? 'none' : params.sprint ? Number(params.sprint) : null;
    return { assigneeIds, sprint };
  }, [params.people, params.sprint]);
  const hasFilters = filter.assigneeIds.length > 0 || filter.sprint !== null;

  const sprints = useSprintStore((s) => s.byProjectId[projectId]) ?? NO_SPRINTS;
  const loadSprints = useSprintStore((s) => s.load);

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<DayRange>(thisWeek());
  const [sprintId, setSprintId] = useState<number | null>(null);
  const [useFilters, setUseFilters] = useState(hasFilters);
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const [building, setBuilding] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: 'PDF report' });
  }, [navigation]);

  const load = useCallback(async () => {
    try {
      const [list, sprintList] = await Promise.all([getTasksByProject(projectId), loadSprints(projectId)]);
      setTasks(list);
      // Start on the filtered sprint, else the running one, else this week.
      const pinned = typeof filter.sprint === 'number' ? sprintList.find((s) => s.id === filter.sprint) : undefined;
      const start = pinned ?? currentSprint(sprintList);
      if (start) {
        setSprintId(start.id);
        setRange({ from: sprintDay(start.startDate), to: sprintDay(start.endDate) });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load tasks');
    }
  }, [projectId, loadSprints, filter.sprint]);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  // A sprint stays "picked" only while its dates are the range.
  const sprint = sprints.find((s) => s.id === sprintId) ?? null;
  const sprintMatches = !!sprint && sprintDay(sprint.startDate) === range.from && sprintDay(sprint.endDate) === range.to;
  const valid = !!range.from && !!range.to && range.from <= range.to;

  const included = useMemo(() => {
    const source = useFilters ? tasks.filter((t) => matchesPeopleAndSprint(t, filter)) : tasks;
    return tasksDueIn(source, range);
  }, [tasks, useFilters, filter, range]);

  const preset = (r: DayRange, id: number | null = null) => {
    setSprintId(id);
    setRange(r);
  };

  const create = async () => {
    if (!valid) return;
    setBuilding(true);
    try {
      const html = buildReportHtml({
        projectName,
        from: range.from,
        to: range.to,
        sprintName: sprintMatches ? sprint!.name : undefined,
        generatedBy: user ? `${user.firstName} ${user.lastName}`.trim() || user.email : undefined,
        tasks: included,
        statusOf,
        cssPageMargins: Platform.OS !== 'ios',
      });
      const { uri } = await Print.printToFileAsync({
        html,
        width: REPORT_PAGE.width,
        height: REPORT_PAGE.height,
        ...(Platform.OS === 'ios' ? { margins: { top: 34, right: 34, bottom: 34, left: 34 } } : {}),
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Share the report' });
      } else {
        Alert.alert('PDF created', 'Sharing is not available on this device.');
      }
    } catch (err) {
      Alert.alert('Could not create the PDF', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBuilding(false);
    }
  };

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={() => { setError(null); void load(); }} />;

  return (
    <ScrollView style={{ backgroundColor: theme.bgMain }} contentContainerStyle={styles.body}>
      <Text style={[styles.hint, { color: theme.textSecondary }]}>
        Tasks are included when their due date falls within the range.
      </Text>

      <Text style={[styles.section, { color: theme.textPrimary }]}>Quick ranges</Text>
      <View style={styles.presets}>
        {sprints.map((s) => (
          <Preset
            key={s.id}
            label={s.name}
            active={sprintMatches && sprintId === s.id}
            onPress={() => preset({ from: sprintDay(s.startDate), to: sprintDay(s.endDate) }, s.id)}
          />
        ))}
        <Preset label="This week" onPress={() => preset(thisWeek())} />
        <Preset label="This month" onPress={() => preset(thisMonth())} />
      </View>

      <Text style={[styles.section, { color: theme.textPrimary }]}>Range</Text>
      <DateRow label="From" value={range.from} onPress={() => setPicking('from')} />
      <DateRow label="To" value={range.to} onPress={() => setPicking('to')} />

      {hasFilters ? (
        <View style={[styles.toggle, { borderColor: theme.border }]}>
          <Text style={[styles.toggleText, { color: theme.textPrimary }]}>Only tasks matching the current people and sprint filters</Text>
          <Switch value={useFilters} onValueChange={setUseFilters} trackColor={{ true: theme.accent, false: theme.border }} />
        </View>
      ) : null}

      <View style={[styles.summary, { backgroundColor: valid && included.length ? theme.accentMuted : theme.bgHover }]}>
        <Icon name="report" size={20} color={valid && included.length ? theme.accent : theme.textSecondary} />
        <Text style={[styles.summaryText, { color: theme.textPrimary }]}>
          {!valid
            ? 'The end date must be on or after the start date.'
            : included.length === 0
              ? 'No tasks are due in this range.'
              : `${included.length} task${included.length === 1 ? '' : 's'} due ${formatDay(range.from)} – ${formatDay(range.to)}`}
        </Text>
      </View>

      <PrimaryButton label="Create PDF" onPress={create} disabled={!valid} busy={building} />

      <DatePickerSheet
        visible={picking !== null}
        value={picking === 'from' ? `${range.from}T12:00:00` : picking === 'to' ? `${range.to}T12:00:00` : undefined}
        onClose={() => setPicking(null)}
        onSave={(iso) => {
          const key = dayKeyOf(iso);
          if (!key) return;
          setSprintId(null);
          setRange((r) => (picking === 'from' ? { ...r, from: key } : { ...r, to: key }));
        }}
      />
    </ScrollView>
  );
}

function Preset({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={({ pressed }) => [
        styles.preset,
        {
          borderColor: active ? theme.accent : theme.border,
          backgroundColor: active ? theme.accentMuted : pressed ? theme.bgHover : theme.bgSurface,
        },
      ]}
    >
      <Text style={{ color: active ? theme.accent : theme.textPrimary, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    </Pressable>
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
  body: { padding: 16, paddingBottom: 140, gap: 12 },
  hint: { fontSize: 13 },
  section: { fontSize: 14, fontWeight: '700', marginTop: 8 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, height: 50 },
  dateLabel: { fontSize: 14, width: 44 },
  dateValue: { flex: 1, fontSize: 15, fontWeight: '600' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 10, padding: 12 },
  toggleText: { flex: 1, fontSize: 14 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 10, padding: 14, marginTop: 4 },
  summaryText: { flex: 1, fontSize: 14, fontWeight: '600' },
});
