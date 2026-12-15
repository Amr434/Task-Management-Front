import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addChecklistItem,
  deleteChecklistItem,
  getChecklist,
  reorderChecklist,
  updateChecklistItem,
} from '../api';
import { ChecklistItem } from '../types';

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

export interface ChecklistProgress {
  done: number;
  total: number;
}

export const checklistProgress = (items: ChecklistItem[]): ChecklistProgress => ({
  done: items.filter((i) => i.isDone).length,
  total: items.length,
});

/**
 * One task's checklist, shared by web and mobile. Changes show at once and are
 * rolled back if the server refuses them (the error is passed to onError).
 * onSaved runs after each saved change, with the new progress, so the caller
 * can refresh the task's history and its "2/5" badge.
 *
 * Mount it once per task (e.g. give the component key={taskId}) so switching
 * tasks starts from an empty, loading list.
 */
export function useChecklist(
  taskId: number,
  options: { onSaved?: (progress: ChecklistProgress) => void; onError?: (message: string) => void } = {},
) {
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Latest callbacks and items, so the actions below stay stable.
  const optionsRef = useRef(options);
  const itemsRef = useRef(items);
  useEffect(() => {
    optionsRef.current = options;
  });
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    let cancelled = false;
    getChecklist(taskId)
      .then((data) => { if (!cancelled) setItems(data); })
      .catch((err) => { if (!cancelled) setError(messageOf(err)); })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [taskId]);

  // Applies `next` now; if `save` fails, puts the previous list back.
  const apply = useCallback(
    async (next: ChecklistItem[], save: () => Promise<ChecklistItem[] | void>) => {
      const previous = itemsRef.current;
      setItems(next);
      try {
        const result = await save();
        // Only a list replaces the optimistic one; anything else means "saved as is".
        const fromServer = Array.isArray(result) ? result : null;
        const final = fromServer ?? next;
        if (fromServer) setItems(fromServer);
        optionsRef.current.onSaved?.(checklistProgress(final));
      } catch (err) {
        setItems(previous);
        optionsRef.current.onError?.(messageOf(err));
      }
    },
    [],
  );

  const add = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      try {
        const created = await addChecklistItem(taskId, clean);
        const next = [...itemsRef.current, created];
        setItems(next);
        optionsRef.current.onSaved?.(checklistProgress(next));
      } catch (err) {
        optionsRef.current.onError?.(messageOf(err));
      }
    },
    [taskId],
  );

  const replace = (list: ChecklistItem[], updated: ChecklistItem) =>
    list.map((i) => (i.id === updated.id ? updated : i));

  const toggle = useCallback(
    (item: ChecklistItem) =>
      apply(replace(itemsRef.current, { ...item, isDone: !item.isDone }), async () => {
        const saved = await updateChecklistItem(taskId, item.id, { isDone: !item.isDone });
        return replace(itemsRef.current, saved);
      }),
    [apply, taskId],
  );

  const rename = useCallback(
    (item: ChecklistItem, text: string) => {
      const clean = text.trim();
      if (!clean || clean === item.text) return Promise.resolve();
      return apply(replace(itemsRef.current, { ...item, text: clean }), async () => {
        const saved = await updateChecklistItem(taskId, item.id, { text: clean });
        return replace(itemsRef.current, saved);
      });
    },
    [apply, taskId],
  );

  const remove = useCallback(
    (item: ChecklistItem) =>
      apply(itemsRef.current.filter((i) => i.id !== item.id), () => deleteChecklistItem(taskId, item.id)),
    [apply, taskId],
  );

  // Moves an item to a new position (0 = top).
  const move = useCallback(
    (itemId: number, toIndex: number) => {
      const list = [...itemsRef.current];
      const from = list.findIndex((i) => i.id === itemId);
      if (from < 0) return Promise.resolve();
      const target = Math.max(0, Math.min(toIndex, list.length - 1));
      if (from === target) return Promise.resolve();
      const [moved] = list.splice(from, 1);
      list.splice(target, 0, moved);
      const next = list.map((i, index) => ({ ...i, order: index }));
      return apply(next, () => reorderChecklist(taskId, next.map((i) => i.id)));
    },
    [apply, taskId],
  );

  return { items, isLoading, error, progress: checklistProgress(items), add, toggle, rename, remove, move };
}
