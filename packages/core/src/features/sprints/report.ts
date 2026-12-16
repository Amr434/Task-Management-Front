import { TaskItem } from '../tasks/types';
import { dayKeyOf, isDayInRange, toDayKey } from './dates';
import { SprintFilter } from './types';

// Shared by the web and mobile report screens, so both pick the same tasks.

export interface DayRange {
  from: string; // "YYYY-MM-DD", inclusive
  to: string;
}

// Monday to Sunday of the current week.
export const thisWeek = (now = new Date()): DayRange => {
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { from: toDayKey(monday), to: toDayKey(sunday) };
};

export const thisMonth = (now = new Date()): DayRange => ({
  from: toDayKey(new Date(now.getFullYear(), now.getMonth(), 1)),
  to: toDayKey(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
});

// The report includes a task when its due date falls in the range; tasks
// without a due date are left out.
export const tasksDueIn = (tasks: TaskItem[], range: DayRange): TaskItem[] =>
  range.from && range.to && range.from <= range.to
    ? tasks.filter((t) => {
        const key = dayKeyOf(t.dueDate);
        return key !== null && isDayInRange(key, range.from, range.to);
      })
    : [];

export interface PeopleSprintFilter {
  // Assigned to any of these (empty = everyone).
  assigneeIds: number[];
  sprint: SprintFilter;
}

export const matchesPeopleAndSprint = (task: TaskItem, f: PeopleSprintFilter): boolean => {
  if (f.assigneeIds.length > 0 && !(task.assignees ?? []).some((a) => f.assigneeIds.includes(a.id))) return false;
  if (f.sprint === 'none') return task.sprintId == null;
  if (f.sprint !== null) return task.sprintId === f.sprint;
  return true;
};

// Tasks sorted the way the report lists them: by due date, then priority.
export const reportOrder = (tasks: TaskItem[]): TaskItem[] =>
  [...tasks].sort((a, b) =>
    (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || b.priority - a.priority || a.id - b.id);

// A task description (Markdown) as plain text for a report.
export const plainDescription = (md: string | undefined): string => {
  if (!md) return '';
  return md
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/, '')
        .replace(/^\s*-\s\[x\]\s+/i, '[x] ')
        .replace(/^\s*-\s\[\s\]\s+/, '[ ] ')
        .replace(/^\s*[-*]\s+/, '\u2022 ')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/__(.+?)__/g, '$1')
        .replace(/~~(.+?)~~/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1$2')
        .replace(/\u200b/g, '')
        .trimEnd(),
    )
    .filter((line, i, all) => line !== '' || (i > 0 && all[i - 1] !== ''))
    .join('\n')
    .trim();
};
