import { create } from 'zustand';
import { createSprint, deleteSprint, getProjectSprints, updateSprint } from './api';
import { SaveSprintDTO, Sprint } from './types';
import { sprintDay, toDayKey } from './dates';

// A stable empty list for selectors, so "no sprints yet" doesn't re-render every time.
export const NO_SPRINTS: Sprint[] = [];

const byStart = (a: Sprint, b: Sprint) => a.startDate.localeCompare(b.startDate) || a.id - b.id;

interface SprintState {
  // A project's sprints, earliest first; missing until loaded.
  byProjectId: Record<number, Sprint[]>;
  load: (projectId: number, force?: boolean) => Promise<Sprint[]>;
  add: (projectId: number, data: SaveSprintDTO) => Promise<Sprint>;
  update: (projectId: number, sprintId: number, data: SaveSprintDTO) => Promise<Sprint>;
  remove: (projectId: number, sprintId: number) => Promise<void>;
}

// Shared by the sprint filter, the sprint editor, the task panel and the report,
// so a sprint created in one shows up in the others at once.
export const useSprintStore = create<SprintState>((set, get) => {
  const put = (projectId: number, sprints: Sprint[]) =>
    set((s) => ({ byProjectId: { ...s.byProjectId, [projectId]: [...sprints].sort(byStart) } }));

  return {
    byProjectId: {},

    load: async (projectId, force = false) => {
      const cached = get().byProjectId[projectId];
      if (cached && !force) return cached;
      const sprints = await getProjectSprints(projectId);
      put(projectId, sprints);
      return get().byProjectId[projectId];
    },

    add: async (projectId, data) => {
      const created = await createSprint(projectId, data);
      put(projectId, [...(get().byProjectId[projectId] ?? []), created]);
      return created;
    },

    update: async (projectId, sprintId, data) => {
      const saved = await updateSprint(projectId, sprintId, data);
      put(projectId, (get().byProjectId[projectId] ?? []).map((s) => (s.id === sprintId ? saved : s)));
      return saved;
    },

    remove: async (projectId, sprintId) => {
      await deleteSprint(projectId, sprintId);
      put(projectId, (get().byProjectId[projectId] ?? []).filter((s) => s.id !== sprintId));
    },
  };
});

// The sprint running today, if any (the latest-starting one when they overlap).
export const currentSprint = (sprints: Sprint[], today = toDayKey(new Date())): Sprint | null =>
  [...sprints].reverse().find((s) => sprintDay(s.startDate) <= today && sprintDay(s.endDate) >= today) ?? null;
