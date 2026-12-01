"use client";

import React from 'react';
import { ListChecks } from 'lucide-react';
import { TaskItem } from '@task/core/features/tasks/types';
import { useI18n } from '@/contexts/I18nContext';

// "2/5" checklist progress on a task row or board card; nothing when the task
// has no checklist.
export const ChecklistBadge: React.FC<{ task: Pick<TaskItem, 'checklistDone' | 'checklistTotal'> }> = ({ task }) => {
  const { t } = useI18n();
  const total = task.checklistTotal ?? 0;
  if (total === 0) return null;
  const done = task.checklistDone ?? 0;
  const label = t.checklistProgress.replace('{done}', String(done)).replace('{total}', String(total));
  return (
    <span className={`checklist-badge ${done === total ? 'complete' : ''}`} title={label} aria-label={label}>
      <ListChecks size={12} /> {done}/{total}
    </span>
  );
};
