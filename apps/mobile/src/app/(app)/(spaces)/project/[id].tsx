import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { getTasksByProject, patchTask } from '@task/core/features/tasks/api';
import { Priority, TaskStatus, priorityMeta, userDisplayName, type TaskItem, type User } from '@task/core/features/tasks/types';
import { InvitationTargetType } from '@task/core/features/invitations/types';
import { NO_SPRINTS, useSprintStore } from '@task/core/features/sprints/store';
import { dayKeyOf, toDayKey } from '@task/core/features/sprints/dates';
import { matchesPeopleAndSprint } from '@task/core/features/sprints/report';
import type { SprintFilter } from '@task/core/features/sprints/types';
import { usePreferencesStore, type TaskView } from '@task/core/features/users/preferences';

import { AddRow, Chip, ErrorState, Loading, Sheet, StatusGlyph, StatusPill } from '@/components/ui';
import { InviteSheet, type InviteTarget } from '@/components/invite-sheet';
import { DONE_GREEN, STATUS_META, STATUS_ORDER, checklistLabel, formatDueDate, nextStatus } from '@/features/tasks/display';
import { Icon } from '@/components/icon';
import { FilterBar, PeopleFilterSheet, SprintFilterSheet } from '@/components/project-filters';
import { formatDay } from '@task/core/features/sprints/format';
import { useTheme } from '@/theme';

type ViewMode = TaskView;

const VIEWS: { key: ViewMode; label: string; icon: 'list' | 'grid' | 'calendar' }[] = [
  { key: 'list', label: 'List', icon: 'list' },
  { key: 'board', label: 'Board', icon: 'grid' },
  { key: 'calendar', label: 'Calendar', icon: 'calendar' },
];

export default function ProjectScreen() {
  const theme = useTheme();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const projectId = Number(id);

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});

  // Null until the user's saved default view is known (it is per person, and
  // shared with the web app).
  const [view, setView] = useState<ViewMode | null>(null);
  const [viewsOpen, setViewsOpen] = useState(false);
  const defaultView = usePreferencesStore((s) => s.defaultView);
  const loadPreferences = usePreferencesStore((s) => s.load);
  const setDefaultView = usePreferencesStore((s) => s.setDefaultView);

  const [inviteTarget, setInviteTarget] = useState<InviteTarget | null>(null);

  // Filters: assigned to any of these people, and/or one sprint.
  const [peopleFilter, setPeopleFilter] = useState<number[]>([]);
  const [chosenSprint, setSprintFilter] = useState<SprintFilter>(null);
  const [filterSheet, setFilterSheet] = useState<'sprint' | 'people' | null>(null);
  const sprints = useSprintStore((s) => s.byProjectId[projectId]) ?? NO_SPRINTS;
  const loadSprints = useSprintStore((s) => s.load);

  useEffect(() => {
    let cancelled = false;
    loadPreferences().then((v) => {
      if (!cancelled) setView((cur) => cur ?? v);
    });
    return () => { cancelled = true; };
  }, [loadPreferences]);

  const activeView = VIEWS.find((v) => v.key === (view ?? 'list'))!;

  // The header carries the list name with the current view under it, the way
  // ClickUp stacks them, so switching views never leaves the screen.
  useFocusEffect(
    useCallback(() => {
      navigation.setOptions({
        headerTitle: () => (
          <Pressable onPress={() => setViewsOpen(true)} style={styles.headerTitle} accessibilityLabel="Change view">
            <Text style={[styles.headerName, { color: theme.textPrimary }]} numberOfLines={1}>
              {name ?? 'List'}
            </Text>
            <View style={styles.headerView}>
              <Icon name={activeView.icon} size={13} color={theme.textSecondary} />
              <Text style={[styles.headerViewText, { color: theme.textSecondary }]}>{activeView.label}</Text>
              <Icon name="chevronDown" size={12} color={theme.textSecondary} />
            </View>
          </Pressable>
        ),
        headerRight: () => (
          <Pressable
            onPress={() =>
              setInviteTarget({ type: InvitationTargetType.Project, id: projectId, name: name ?? 'this list' })
            }
            hitSlop={10}
            accessibilityLabel="Share list"
          >
            <Icon name="people" size={22} color={theme.accent} />
          </Pressable>
        ),
      });
    }, [name, navigation, projectId, theme.accent, theme.textPrimary, theme.textSecondary, activeView])
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      setTasks(await getTasksByProject(projectId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load tasks');
    }
    // Sprints are a nice-to-have here; the tasks still show without them.
    loadSprints(projectId, true).catch(() => undefined);
  }, [projectId, loadSprints]);

  // A filter on a sprint that was deleted would hide everything; ignore it.
  const sprintFilter: SprintFilter =
    typeof chosenSprint === 'number' && !sprints.some((s) => s.id === chosenSprint) ? null : chosenSprint;

  const people = useMemo(() => {
    const byId = new Map<number, User>();
    for (const t of tasks) for (const a of t.assignees ?? []) if (!byId.has(a.id)) byId.set(a.id, a);
    return [...byId.values()].sort((a, b) => userDisplayName(a).localeCompare(userDisplayName(b)));
  }, [tasks]);

  const visibleTasks = useMemo(
    () => tasks.filter((t) => matchesPeopleAndSprint(t, { assigneeIds: peopleFilter, sprint: sprintFilter })),
    [tasks, peopleFilter, sprintFilter],
  );

  const sprintLabel =
    sprintFilter === 'none' ? 'No sprint'
      : typeof sprintFilter === 'number' ? sprints.find((s) => s.id === sprintFilter)?.name ?? 'Sprint'
        : 'Sprint';
  const onlyPerson = peopleFilter.length === 1 ? people.find((p) => p.id === peopleFilter[0]) : undefined;
  const peopleLabel =
    peopleFilter.length === 0 ? 'People'
      : onlyPerson ? userDisplayName(onlyPerson)
        : `${peopleFilter.length} ${peopleFilter.length === 1 ? 'person' : 'people'}`;

  const makeDefault = async (v: ViewMode) => {
    try {
      await setDefaultView(v);
    } catch (err) {
      Alert.alert('Could not save your default view', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const openReport = () =>
    router.push({
      pathname: '/report/[projectId]',
      params: {
        projectId: String(projectId),
        name: name ?? '',
        people: peopleFilter.join(','),
        sprint: sprintFilter === null ? '' : String(sprintFilter),
      },
    });

  useFocusEffect(
    useCallback(() => {
      load().finally(() => setLoading(false));
    }, [load])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    load().finally(() => setRefreshing(false));
  }, [load]);

  const childrenOf = useMemo(() => {
    const map: Record<number, TaskItem[]> = {};
    for (const t of visibleTasks) if (t.parentTaskId) (map[t.parentTaskId] ||= []).push(t);
    return map;
  }, [visibleTasks]);

  // Both views group by status, keeping every status visible even when empty so
  // the shape of the work stays legible.
  const groups = useMemo(
    () =>
      STATUS_ORDER.map((status) => ({
        status,
        meta: STATUS_META[status],
        items: visibleTasks.filter((t) => !t.parentTaskId && t.status === status),
      })),
    [visibleTasks]
  );

  // Optimistic: PUT /Tasks/{id} answers with empty tags/assignees, so the
  // response must never be spread into state — apply the patch, revert on error.
  const cycleStatus = async (task: TaskItem) => {
    const status = nextStatus(task.status);
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status } : t)));
    try {
      await patchTask(task, { status });
    } catch {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: task.status } : t)));
    }
  };

  // Creating opens the full-screen composer so a task can carry a long
  // description and attachments, rather than a one-line sheet.
  const openCreate = (status: TaskStatus) => {
    router.push({
      pathname: '/task/new',
      params: { projectId: String(projectId), status: String(status), listName: name ?? '' },
    });
  };

  if (loading || view === null) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={onRefresh} />;

  const columnWidth = Math.min(300, width * 0.78);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bgMain }}>
      <FilterBar
        sprintLabel={sprintLabel}
        sprintActive={sprintFilter !== null}
        peopleLabel={peopleLabel}
        peopleActive={peopleFilter.length > 0}
        onSprint={() => setFilterSheet('sprint')}
        onPeople={() => setFilterSheet('people')}
        onReport={openReport}
      />
      {view === 'calendar' ? (
        <CalendarAgenda tasks={visibleTasks} refreshing={refreshing} onRefresh={onRefresh} onToggle={cycleStatus} />
      ) : view === 'list' ? (
        <ScrollView
          contentContainerStyle={styles.body}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
        >
          {groups.map((group) => {
            const isCollapsed = collapsed[group.status];
            return (
              <View key={group.status} style={styles.group}>
                <View style={[styles.rail, { backgroundColor: group.meta.color }]} />
                <View style={styles.groupBody}>
                  <Pressable
                    onPress={() => setCollapsed((p) => ({ ...p, [group.status]: !isCollapsed }))}
                    style={styles.groupHead}
                  >
                    <View style={styles.caret}>
                      <Icon name={isCollapsed ? 'caretRight' : 'caretDown'} size={14} color={theme.textSecondary} />
                    </View>
                    <StatusPill label={group.meta.label} count={group.items.length} color={group.meta.color} />
                  </Pressable>

                  {!isCollapsed ? (
                    <>
                      <View style={[styles.colHead, { borderBottomColor: theme.border }]}>
                        <Text style={[styles.colHeadText, { color: theme.textFaint }]}>Name</Text>
                      </View>

                      {group.items.map((task) => (
                        <View key={task.id}>
                          <TaskRow task={task} onToggle={cycleStatus} />
                          {(childrenOf[task.id] ?? []).map((child) => (
                            <View key={child.id} style={styles.childWrap}>
                              <TaskRow task={child} onToggle={cycleStatus} nested />
                            </View>
                          ))}
                        </View>
                      ))}

                      <AddRow label="Add Task" onPress={() => openCreate(group.status)} />
                    </>
                  ) : null}
                </View>
              </View>
            );
          })}
        </ScrollView>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.boardBody}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
        >
          {groups.map((group) => (
            <View key={group.status} style={[styles.column, { width: columnWidth, backgroundColor: theme.bgCanvas }]}>
              <View style={[styles.columnTop, { backgroundColor: group.meta.color }]} />
              <View style={styles.columnHead}>
                <StatusPill label={group.meta.label} count={group.items.length} color={group.meta.color} />
              </View>

              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.columnBody}>
                {group.items.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    subtasks={(childrenOf[task.id] ?? []).length}
                    onToggle={cycleStatus}
                  />
                ))}
                <AddRow label="Add Task" onPress={() => openCreate(group.status)} />
              </ScrollView>
            </View>
          ))}
        </ScrollView>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add task"
        onPress={() => openCreate(TaskStatus.ToDo)}
        style={({ pressed }) => [
          styles.fab,
          { backgroundColor: theme.accent, shadowColor: theme.shadow, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Icon name="add" size={30} color="#ffffff" />
      </Pressable>

      <InviteSheet visible={!!inviteTarget} target={inviteTarget} onClose={() => setInviteTarget(null)} />

      <Sheet visible={viewsOpen} title="Views" onClose={() => setViewsOpen(false)}>
        {VIEWS.map((v) => (
          <Pressable
            key={v.key}
            onPress={() => {
              setView(v.key);
              setViewsOpen(false);
            }}
            style={({ pressed }) => [
              styles.viewRow,
              { borderBottomColor: theme.border, backgroundColor: pressed ? theme.bgHover : 'transparent' },
            ]}
          >
            <View style={[styles.viewIcon, { backgroundColor: theme.accentMuted }]}>
              <Icon name={v.icon} size={18} color={theme.accent} />
            </View>
            <Text style={[styles.viewLabel, { color: view === v.key ? theme.accent : theme.textPrimary }]}>
              {v.label}
            </Text>
            {defaultView === v.key ? (
              <View style={[styles.defaultPill, { backgroundColor: theme.accentMuted }]}>
                <Text style={[styles.defaultPillText, { color: theme.accent }]}>Default</Text>
              </View>
            ) : null}
            {view === v.key ? <Icon name="check" size={19} color={theme.accent} /> : null}
          </Pressable>
        ))}
        {view !== defaultView ? (
          <Pressable
            onPress={() => void makeDefault(activeView.key)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.setDefault, { borderColor: theme.accentBorder, opacity: pressed ? 0.7 : 1 }]}
          >
            <Icon name="star" size={17} color={theme.accent} />
            <Text style={[styles.setDefaultText, { color: theme.accent }]}>Set {activeView.label} as my default</Text>
          </Pressable>
        ) : null}
        <Text style={[styles.defaultHint, { color: theme.textSecondary }]}>
          Lists open in your default view, on this phone and on the web. Nobody else is affected.
        </Text>
      </Sheet>

      <SprintFilterSheet
        visible={filterSheet === 'sprint'}
        sprints={sprints}
        tasks={tasks}
        value={sprintFilter}
        onPick={(v) => { setSprintFilter(v); setFilterSheet(null); }}
        onManage={() => {
          setFilterSheet(null);
          router.push({ pathname: '/sprints/[projectId]', params: { projectId: String(projectId), name: name ?? '' } });
        }}
        onClose={() => setFilterSheet(null)}
      />

      <PeopleFilterSheet
        visible={filterSheet === 'people'}
        people={people}
        selected={peopleFilter}
        onToggle={(id) => setPeopleFilter((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))}
        onClear={() => { setPeopleFilter([]); setFilterSheet(null); }}
        onClose={() => setFilterSheet(null)}
      />

    </View>
  );
}

function TaskRow({
  task,
  onToggle,
  nested,
}: {
  task: TaskItem;
  onToggle: (t: TaskItem) => void;
  nested?: boolean;
}) {
  const theme = useTheme();
  const meta = STATUS_META[task.status] ?? STATUS_META[TaskStatus.ToDo];
  const prio = priorityMeta(task.priority);
  const done = task.status === TaskStatus.Complete;
  const due = formatDueDate(task.dueDate);
  const checklist = checklistLabel(task);

  return (
    <Pressable
      onPress={() =>
        router.push({ pathname: '/task/[id]', params: { id: String(task.id), projectId: String(task.projectId) } })
      }
      style={({ pressed }) => [
        styles.task,
        { borderBottomColor: theme.border, backgroundColor: pressed ? theme.bgHover : 'transparent' },
      ]}
    >
      <Pressable hitSlop={10} onPress={() => onToggle(task)} accessibilityLabel={`Mark as ${meta.label}`}>
        <StatusGlyph color={meta.color} done={done} inProgress={task.status === TaskStatus.InProgress} />
      </Pressable>

      <View style={styles.taskMain}>
        <Text
          style={[
            styles.taskTitle,
            { color: theme.textPrimary },
            nested ? { fontSize: 14 } : null,
            done ? { textDecorationLine: 'line-through', color: theme.textSecondary } : null,
          ]}
          numberOfLines={2}
        >
          {task.title}
        </Text>
        {due || checklist || task.priority !== Priority.Low || task.assignees?.length ? (
          <View style={styles.meta}>
            {task.priority !== Priority.Low ? <Chip text={prio.label} color={prio.color} /> : null}
            {due ? <Chip text={due.label} color={due.overdue ? theme.danger : theme.textSecondary} /> : null}
            {checklist ? <Chip text={checklist.label} color={checklist.complete ? DONE_GREEN : theme.textSecondary} /> : null}
            {task.assignees?.length ? <Chip text={`${task.assignees.length}`} color={theme.accent} /> : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * Calendar on a phone: an agenda of the tasks by due date (overdue first,
 * then each upcoming day), with undated tasks at the end.
 */
function CalendarAgenda({
  tasks,
  refreshing,
  onRefresh,
  onToggle,
}: {
  tasks: TaskItem[];
  refreshing: boolean;
  onRefresh: () => void;
  onToggle: (t: TaskItem) => void;
}) {
  const theme = useTheme();
  const today = toDayKey(new Date());
  const sections = useMemo(() => {
    const byDay = new Map<string, TaskItem[]>();
    const overdue: TaskItem[] = [];
    const undated: TaskItem[] = [];
    for (const t of tasks) {
      const key = dayKeyOf(t.dueDate);
      if (!key) undated.push(t);
      else if (key < today && t.status !== TaskStatus.Complete) overdue.push(t);
      else (byDay.get(key) ?? byDay.set(key, []).get(key)!).push(t);
    }
    const days = [...byDay.keys()].sort();
    return [
      ...(overdue.length ? [{ key: 'overdue', title: 'Overdue', tone: theme.danger, items: overdue }] : []),
      ...days.map((d) => ({
        key: d,
        title: d === today ? `Today · ${formatDay(d)}` : formatDay(d),
        tone: d === today ? theme.accent : theme.textSecondary,
        items: byDay.get(d)!,
      })),
      ...(undated.length ? [{ key: 'none', title: 'No due date', tone: theme.textFaint, items: undated }] : []),
    ];
  }, [tasks, today, theme.accent, theme.danger, theme.textFaint, theme.textSecondary]);

  return (
    <ScrollView
      contentContainerStyle={styles.body}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
    >
      {sections.length === 0 ? (
        <Text style={{ color: theme.textSecondary, textAlign: 'center', marginTop: 40 }}>No tasks match these filters.</Text>
      ) : null}
      {sections.map((s) => (
        <View key={s.key}>
          <Text style={[styles.dayTitle, { color: s.tone }]}>{s.title}</Text>
          {s.items.map((t) => <TaskRow key={t.id} task={t} onToggle={onToggle} />)}
        </View>
      ))}
    </ScrollView>
  );
}

/** Board cards carry the same data as a row, laid out to stack in a column. */
function TaskCard({
  task,
  subtasks,
  onToggle,
}: {
  task: TaskItem;
  subtasks: number;
  onToggle: (t: TaskItem) => void;
}) {
  const theme = useTheme();
  const meta = STATUS_META[task.status] ?? STATUS_META[TaskStatus.ToDo];
  const prio = priorityMeta(task.priority);
  const done = task.status === TaskStatus.Complete;
  const due = formatDueDate(task.dueDate);
  const checklist = checklistLabel(task);

  return (
    <Pressable
      onPress={() =>
        router.push({ pathname: '/task/[id]', params: { id: String(task.id), projectId: String(task.projectId) } })
      }
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.bgSurface, borderColor: theme.border, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <View style={styles.cardHead}>
        <Pressable hitSlop={10} onPress={() => onToggle(task)} accessibilityLabel={`Mark as ${meta.label}`}>
          <StatusGlyph color={meta.color} done={done} inProgress={task.status === TaskStatus.InProgress} size={19} />
        </Pressable>
        <Text
          style={[
            styles.cardTitle,
            { color: theme.textPrimary },
            done ? { textDecorationLine: 'line-through', color: theme.textSecondary } : null,
          ]}
          numberOfLines={3}
        >
          {task.title}
        </Text>
      </View>

      <View style={styles.meta}>
        {task.priority !== Priority.Low ? <Chip text={prio.label} color={prio.color} /> : null}
        {due ? <Chip text={due.label} color={due.overdue ? theme.danger : theme.textSecondary} /> : null}
        {subtasks ? <Chip text={`${subtasks} subtasks`} color={theme.textSecondary} /> : null}
        {checklist ? <Chip text={checklist.label} color={checklist.complete ? DONE_GREEN : theme.textSecondary} /> : null}
        {task.assignees?.length ? <Chip text={`${task.assignees.length} assigned`} color={theme.accent} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headerTitle: { alignItems: 'center', gap: 1 },
  headerName: { fontSize: 16, fontWeight: '700', maxWidth: 200 },
  headerView: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerViewText: { fontSize: 12, fontWeight: '600' },

  body: { padding: 16, paddingBottom: 170, gap: 18 },
  group: { flexDirection: 'row', gap: 12 },
  rail: { width: 4, borderRadius: 2 },
  groupBody: { flex: 1 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  caret: { width: 16, alignItems: 'center' },
  colHead: { borderBottomWidth: 1, paddingVertical: 8, marginTop: 8 },
  colHeadText: { fontSize: 12, fontWeight: '600' },
  task: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  childWrap: { paddingLeft: 22 },
  taskMain: { flex: 1, gap: 6 },
  taskTitle: { fontSize: 15, fontWeight: '500' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },

  boardBody: { padding: 16, paddingBottom: 170, gap: 12 },
  column: { borderRadius: 14, overflow: 'hidden', maxHeight: '100%' },
  columnTop: { height: 4 },
  columnHead: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4 },
  columnBody: { padding: 12, gap: 10 },
  card: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 8 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitle: { flex: 1, fontSize: 14, fontWeight: '600' },

  pickerLabel: { fontSize: 13, fontWeight: '600', marginTop: 10, marginBottom: 4 },
  viewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  viewIcon: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  viewLabel: { flex: 1, fontSize: 15, fontWeight: '600' },
  defaultPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  defaultPillText: { fontSize: 11, fontWeight: '700' },
  setDefault: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 10,
    height: 46,
    marginTop: 14,
  },
  setDefaultText: { fontSize: 15, fontWeight: '600' },
  defaultHint: { fontSize: 12, marginTop: 10, marginBottom: 6, textAlign: 'center' },
  dayTitle: { fontSize: 13, fontWeight: '700', marginTop: 4, marginBottom: 2, textTransform: 'uppercase', letterSpacing: 0.3 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 30,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowOpacity: 1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
  },
});
