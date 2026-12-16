import { fromDayKey, sprintDay, toDayKey } from './dates';
import { Sprint } from './types';

export interface SprintDraft {
  name: string;
  startDate: string; // day key
  endDate: string;
}

export const addDays = (key: string, days: number): string => {
  const d = fromDayKey(key);
  d.setDate(d.getDate() + days);
  return toDayKey(d);
};

// The sprint to suggest next: it starts the day after the last one ends, lasts
// as long, and continues its numbering ("Sprint 8" -> "Sprint 9"). The first
// sprint starts today and lasts two weeks.
export const nextSprintDraft = (sprints: Sprint[], today = toDayKey(new Date())): SprintDraft => {
  const last = sprints[sprints.length - 1];
  if (!last) return { name: 'Sprint 1', startDate: today, endDate: addDays(today, 13) };
  const lastStart = fromDayKey(sprintDay(last.startDate));
  const lastEnd = fromDayKey(sprintDay(last.endDate));
  const length = Math.max(0, Math.round((lastEnd.getTime() - lastStart.getTime()) / 86_400_000));
  const start = addDays(sprintDay(last.endDate), 1);
  const numbered = /^(.*?)(\d+)\s*$/.exec(last.name);
  const name = numbered ? `${numbered[1]}${Number(numbered[2]) + 1}` : `Sprint ${sprints.length + 1}`;
  return { name, startDate: start, endDate: addDays(start, length) };
};

// Null when the draft can be saved, else what to fix.
export const sprintDraftProblem = (d: SprintDraft): 'name' | 'dates' | null => {
  if (!d.name.trim()) return 'name';
  if (!d.startDate || !d.endDate || d.endDate < d.startDate) return 'dates';
  return null;
};
