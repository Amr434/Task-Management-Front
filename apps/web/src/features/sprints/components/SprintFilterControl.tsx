"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Flag as FlagIcon, Settings2, Timer } from 'lucide-react';
import { useSpaceStore } from '@task/core/store/useSpaceStore';
import { currentSprint, NO_SPRINTS, useSprintStore } from '@task/core/features/sprints/store';
import { TaskItem } from '@task/core/features/tasks/types';
import { useI18n } from '@/contexts/I18nContext';
import { formatDayRange } from '@task/core/features/sprints/format';
import { SprintManagerModal } from './SprintManagerModal';

interface SprintFilterControlProps {
  projectId: number;
  tasks: TaskItem[];
}

// Narrows every view of a project to one sprint (or to tasks in no sprint), and
// opens the sprint editor.
export const SprintFilterControl: React.FC<SprintFilterControlProps> = ({ projectId, tasks }) => {
  const { t } = useI18n();
  const filterSprintId = useSpaceStore((s) => s.filterSprintId);
  const setFilterSprintId = useSpaceStore((s) => s.setFilterSprintId);
  const sprints = useSprintStore((s) => s.byProjectId[projectId]);
  const load = useSprintStore((s) => s.load);

  const [open, setOpen] = useState(false);
  const [managing, setManaging] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    load(projectId).catch((e) => console.warn('Failed to load sprints', e instanceof Error ? e.message : String(e)));
  }, [projectId, load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // A filter on a sprint that was deleted would hide everything; drop it.
  useEffect(() => {
    if (typeof filterSprintId === 'number' && sprints && !sprints.some((s) => s.id === filterSprintId)) {
      setFilterSprintId(null);
    }
  }, [sprints, filterSprintId, setFilterSprintId]);

  const list = sprints ?? NO_SPRINTS;
  const running = useMemo(() => currentSprint(list), [list]);
  const countFor = (id: number | 'none') =>
    tasks.filter((task) => (id === 'none' ? task.sprintId == null : task.sprintId === id)).length;

  const selected = typeof filterSprintId === 'number' ? list.find((s) => s.id === filterSprintId) : null;
  const label = filterSprintId === 'none' ? t.noSprint : selected ? selected.name : t.sprintLabel;

  const pick = (value: number | 'none' | null) => {
    setFilterSprintId(value);
    setOpen(false);
  };

  return (
    <div className="group-control" ref={rootRef}>
      <button
        className={`icon-text-btn ${filterSprintId !== null ? 'active' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <Timer size={14} /> {label}
      </button>

      {open && (
        <div className="group-popover align-right sprint-popover" role="listbox">
          <div className="group-popover-title">{t.filterBySprint}</div>

          <button className={`group-option ${filterSprintId === null ? 'selected' : ''}`} onClick={() => pick(null)}>
            <span>{t.allSprints}</span>
            {filterSprintId === null && <Check size={16} className="group-check" />}
          </button>

          {list.map((s) => (
            <button
              key={s.id}
              role="option"
              aria-selected={filterSprintId === s.id}
              className={`group-option sprint-option ${filterSprintId === s.id ? 'selected' : ''}`}
              onClick={() => pick(s.id)}
            >
              <span className="sprint-option-text">
                <span className="sprint-option-name">
                  {s.name}
                  {running?.id === s.id && <span className="sprint-current-pill">{t.currentSprint}</span>}
                </span>
                <span className="sprint-option-meta">
                  {formatDayRange(s.startDate, s.endDate)} · {t.sprintTaskCount.replace('{n}', String(countFor(s.id)))}
                </span>
              </span>
              {filterSprintId === s.id && <Check size={16} className="group-check" />}
            </button>
          ))}

          <button className={`group-option ${filterSprintId === 'none' ? 'selected' : ''}`} onClick={() => pick('none')}>
            <FlagIcon size={14} className="text-secondary" />
            <span>{t.noSprint}</span>
            <span className="sprint-option-meta">{t.sprintTaskCount.replace('{n}', String(countFor('none')))}</span>
            {filterSprintId === 'none' && <Check size={16} className="group-check" />}
          </button>

          <div className="group-popover-divider" />
          <button className="group-option" onClick={() => { setOpen(false); setManaging(true); }}>
            <Settings2 size={16} />
            <span>{t.manageSprints}</span>
          </button>
        </div>
      )}

      {managing && <SprintManagerModal projectId={projectId} tasks={tasks} onClose={() => setManaging(false)} />}
    </div>
  );
};
