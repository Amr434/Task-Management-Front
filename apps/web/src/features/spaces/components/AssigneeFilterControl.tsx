"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Users as UsersIcon, Check, Ban } from 'lucide-react';
import { useSpaceStore } from '@task/core/store/useSpaceStore';
import { TaskItem, User, userDisplayName } from '@task/core/features/tasks/types';
import { Avatar } from '@/features/tasks/components/TaskFieldMenus';
import { useI18n } from '@/contexts/I18nContext';

interface AssigneeFilterControlProps {
  // The tasks whose assignees are offered. Defaults to every loaded project.
  tasks?: TaskItem[];
}

// Toolbar control that narrows List, Board and Calendar to tasks assigned to
// any of the chosen people. The choice lives in the shared filter state, so it
// carries across views.
export const AssigneeFilterControl: React.FC<AssigneeFilterControlProps> = ({ tasks }) => {
  const { t } = useI18n();
  const filterAssigneeIds = useSpaceStore((s) => s.filterAssigneeIds);
  const toggleFilterAssignee = useSpaceStore((s) => s.toggleFilterAssignee);
  const setFilterAssigneeIds = useSpaceStore((s) => s.setFilterAssigneeIds);
  const tasksByProjectId = useSpaceStore((s) => s.tasksByProjectId);

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Offer only people actually assigned to tasks in view — not the whole user
  // directory, which members of this project may not be allowed to see.
  const users = useMemo(() => {
    const source = tasks ?? Object.values(tasksByProjectId).flat();
    const byId = new Map<number, User>();
    for (const task of source) {
      for (const assignee of task.assignees ?? []) {
        if (!byId.has(assignee.id)) byId.set(assignee.id, assignee);
      }
    }
    return [...byId.values()].sort((a, b) => userDisplayName(a).localeCompare(userDisplayName(b)));
  }, [tasks, tasksByProjectId]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const selected = users.filter((u) => filterAssigneeIds.includes(u.id));
  const active = filterAssigneeIds.length > 0;
  const label =
    filterAssigneeIds.length === 0 ? t.colAssignee
      : filterAssigneeIds.length === 1 && selected[0] ? userDisplayName(selected[0])
        : t.peopleSelected.replace('{n}', String(filterAssigneeIds.length));

  return (
    <div className="group-control" ref={rootRef}>
      <button
        className={`icon-text-btn ${active ? 'active' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <UsersIcon size={14} /> {label}
        {filterAssigneeIds.length > 1 && <span className="filter-count-badge">{filterAssigneeIds.length}</span>}
      </button>

      {open && (
        <div className="group-popover align-right" role="listbox" aria-multiselectable="true">
          <div className="group-popover-title">{t.filterByPeople}</div>

          {users.length === 0 && <div className="dd-empty">{t.noAssignedTasks}</div>}

          {users.map((u) => {
            const isOn = filterAssigneeIds.includes(u.id);
            return (
              <button
                key={u.id}
                role="option"
                aria-selected={isOn}
                className={`group-option ${isOn ? 'selected' : ''}`}
                onClick={() => toggleFilterAssignee(u.id)}
              >
                <span className={`filter-check ${isOn ? 'on' : ''}`} aria-hidden>
                  {isOn && <Check size={11} strokeWidth={3} />}
                </span>
                <Avatar user={u} size="sm" title={false} />
                <span>{userDisplayName(u)}</span>
              </button>
            );
          })}

          {active && (
            <>
              <div className="group-popover-divider" />
              <button className="group-option danger" onClick={() => { setFilterAssigneeIds([]); setOpen(false); }}>
                <Ban size={16} />
                <span>{t.clearFilter}</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
