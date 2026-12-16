import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { currentSprint } from '@task/core/features/sprints/store';
import { Sprint, SprintFilter } from '@task/core/features/sprints/types';
import { TaskItem, User, avatarColor, userDisplayName } from '@task/core/features/tasks/types';

import { Avatar, Sheet } from '@/components/ui';
import { Icon, type IconName } from '@/components/icon';
import { formatDayRange } from '@task/core/features/sprints/format';
import { useTheme } from '@/theme';

/** One pill in the filter bar under the project header. */
function FilterPill({ icon, label, active, onPress }: { icon: IconName; label: string; active?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.pill,
        {
          borderColor: active ? theme.accent : theme.border,
          backgroundColor: active ? theme.accentMuted : pressed ? theme.bgHover : theme.bgSurface,
        },
      ]}
    >
      <Icon name={icon} size={15} color={active ? theme.accent : theme.textSecondary} />
      <Text style={[styles.pillText, { color: active ? theme.accent : theme.textPrimary }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Sprint, people and report: the same three tools as the web project header. */
export function FilterBar({
  sprintLabel,
  sprintActive,
  peopleLabel,
  peopleActive,
  onSprint,
  onPeople,
  onReport,
}: {
  sprintLabel: string;
  sprintActive: boolean;
  peopleLabel: string;
  peopleActive: boolean;
  onSprint: () => void;
  onPeople: () => void;
  onReport: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.barWrap, { borderBottomColor: theme.border }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bar}>
        <FilterPill icon="sprint" label={sprintLabel} active={sprintActive} onPress={onSprint} />
        <FilterPill icon="people" label={peopleLabel} active={peopleActive} onPress={onPeople} />
        <FilterPill icon="report" label="PDF report" onPress={onReport} />
      </ScrollView>
    </View>
  );
}

function Row({
  label,
  meta,
  selected,
  leading,
  badge,
  onPress,
}: {
  label: string;
  meta?: string;
  selected?: boolean;
  leading?: React.ReactNode;
  badge?: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: theme.border, backgroundColor: pressed ? theme.bgHover : 'transparent' },
      ]}
    >
      {leading}
      <View style={styles.rowText}>
        <View style={styles.rowTitle}>
          <Text style={[styles.rowLabel, { color: theme.textPrimary }]} numberOfLines={1}>{label}</Text>
          {badge ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{badge}</Text>
            </View>
          ) : null}
        </View>
        {meta ? <Text style={[styles.rowMeta, { color: theme.textSecondary }]}>{meta}</Text> : null}
      </View>
      {selected ? <Icon name="check" size={19} color={theme.accent} /> : null}
    </Pressable>
  );
}

export function SprintFilterSheet({
  visible,
  sprints,
  tasks,
  value,
  onPick,
  onManage,
  onClose,
}: {
  visible: boolean;
  sprints: Sprint[];
  tasks: TaskItem[];
  value: SprintFilter;
  onPick: (value: SprintFilter) => void;
  onManage: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const running = currentSprint(sprints);
  const count = (id: number | 'none') =>
    tasks.filter((t) => (id === 'none' ? t.sprintId == null : t.sprintId === id)).length;

  return (
    <Sheet visible={visible} title="Filter by sprint" onClose={onClose}>
      <Row label="All sprints" selected={value === null} onPress={() => onPick(null)} />
      {sprints.map((s) => (
        <Row
          key={s.id}
          label={s.name}
          badge={running?.id === s.id ? 'Current' : undefined}
          meta={`${formatDayRange(s.startDate, s.endDate)} · ${count(s.id)} tasks`}
          selected={value === s.id}
          onPress={() => onPick(s.id)}
        />
      ))}
      <Row label="No sprint" meta={`${count('none')} tasks`} selected={value === 'none'} onPress={() => onPick('none')} />
      <Pressable onPress={onManage} style={styles.manage} accessibilityRole="button">
        <Icon name="settings" size={18} color={theme.accent} />
        <Text style={[styles.manageText, { color: theme.accent }]}>Manage sprints</Text>
      </Pressable>
    </Sheet>
  );
}

export function PeopleFilterSheet({
  visible,
  people,
  selected,
  onToggle,
  onClear,
  onClose,
}: {
  visible: boolean;
  people: User[];
  selected: number[];
  onToggle: (userId: number) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  return (
    <Sheet visible={visible} title="Filter by people" onClose={onClose}>
      {people.length === 0 ? (
        <Text style={{ color: theme.textSecondary, paddingVertical: 12 }}>No one is assigned to tasks in this list yet.</Text>
      ) : (
        people.map((u) => {
          const on = selected.includes(u.id);
          return (
            <Row
              key={u.id}
              label={userDisplayName(u)}
              selected={on}
              onPress={() => onToggle(u.id)}
              leading={
                <View style={styles.leading}>
                  <Icon name={on ? 'checkbox' : 'checkboxEmpty'} size={22} color={on ? theme.accent : theme.textFaint} />
                  <Avatar firstName={u.firstName} lastName={u.lastName} avatarUrl={u.avatarUrl} color={avatarColor(u)} size={26} />
                </View>
              }
            />
          );
        })
      )}
      {selected.length > 0 ? (
        <Pressable onPress={onClear} style={styles.manage} accessibilityRole="button">
          <Icon name="close" size={18} color={theme.danger} />
          <Text style={[styles.manageText, { color: theme.danger }]}>Clear filter</Text>
        </Pressable>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  barWrap: { borderBottomWidth: StyleSheet.hairlineWidth },
  bar: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 12,
    height: 34,
    maxWidth: 220,
  },
  pillText: { fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowLabel: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
  rowMeta: { fontSize: 12 },
  badge: { backgroundColor: 'rgba(0, 200, 117, 0.14)', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  badgeText: { color: '#00a862', fontSize: 11, fontWeight: '700' },
  leading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  manage: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 16 },
  manageText: { fontSize: 15, fontWeight: '600' },
});
