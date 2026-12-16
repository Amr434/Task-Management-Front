"use client";

import React, { useState, useEffect, useRef } from 'react';
import { useSpaceStore } from '@task/core/store/useSpaceStore';
import { X, Calendar, Flag, Tag as TagIcon, Users, FileText, CheckCircle, ChevronRight, Play, Paperclip, Check, Timer, Ban } from 'lucide-react';
import { StatusMenu, PriorityMenu, DateMenu, TagMenu, AssigneeMenu, Avatar } from './TaskFieldMenus';
import { PRIORITY_META, Priority, TaskItem, TaskStatus, User, userDisplayName } from '@task/core/features/tasks/types';
import { patchTask, addTagToTask, removeTagFromTask, assignUserToTask, removeUserFromTask } from '@task/core/features/tasks/api';
import { TaskComments } from '@/features/comments/components/TaskComments';
import { useI18n } from '@/contexts/I18nContext';
import { TaskAttachments } from '@/features/attachments/components/TaskAttachments';
import { TaskHistory } from './TaskHistory';
import { TaskChecklist } from './TaskChecklist';
import { RichTextEditor } from './RichTextEditor';
import { currentSprint, NO_SPRINTS, useSprintStore } from '@task/core/features/sprints/store';
import { setTaskSprint } from '@task/core/features/sprints/api';
import { formatDayRange } from '@task/core/features/sprints/format';
import { toast, errorMessage } from '@/components/ui/Toast';

export const TaskDetailSidebar: React.FC = () => {
  const { detailTaskId, setDetailTaskId, tasksByProjectId, assignedTasks, projects, updateTaskLocally, addTaskLocally } = useSpaceStore();
  const { t } = useI18n();
  const priorityLabels: Record<number, string> = {
    3: t.priorityUrgent, 2: t.priorityHigh, 1: t.priorityNormal, 0: t.priorityLow,
  };
  
  const [openField, setOpenField] = useState<'status' | 'assignee' | 'dates' | 'priority' | 'tags' | 'sprint' | null>(null);
  
  // Find the task
  let task: TaskItem | null = null;

  for (const projectId in tasksByProjectId) {
    const tasks = tasksByProjectId[projectId];
    const found = tasks.find(t => t.id === detailTaskId);
    if (found) {
      task = found;
      break;
    }
  }

  // Fall back to the "Assigned to me" list, so rows opened from that page
  // (whose projects may not be loaded into tasksByProjectId) still resolve.
  if (!task) {
    const found = assignedTasks.find(t => t.id === detailTaskId);
    if (found) task = found;
  }

  // The task's project sprints, for the Sprint field.
  const taskProjectId = task?.projectId;
  const sprints = useSprintStore((s) => (taskProjectId ? s.byProjectId[taskProjectId] : undefined));
  const loadSprints = useSprintStore((s) => s.load);
  useEffect(() => {
    if (!taskProjectId) return;
    loadSprints(taskProjectId).catch((e) => console.warn('Failed to load sprints', e instanceof Error ? e.message : String(e)));
  }, [taskProjectId, loadSprints]);

  // Ref to handle clicking outside popup menus to close them,
  // but we don't strictly need it if the menus manage their own clicks,
  // however our menus rely on parent state.
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openField) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenField(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [openField]);

  // Bumped when a comment or attachment changes; those aren't fields of the
  // task, so the history's changeKey wouldn't otherwise notice them.
  const [sideChanges, setSideChanges] = useState(0);
  const bumpHistory = () => setSideChanges((n) => n + 1);

  // Description draft.
  //
  // The draft is kept with the task it was typed into, never "whatever task is
  // open now". The editor is an iframe, and an iframe's blur arrives in a later
  // task than the click that caused it — by then this sidebar has already
  // switched tasks, so saving against the current one wrote the previous task's
  // description onto the newly opened task.
  const [descDraft, setDescDraft] = useState(task?.description || '');
  const pendingDesc = useRef<{ task: TaskItem; text: string } | null>(null);

  useEffect(() => {
    if (task) setDescDraft(task.description || '');
  }, [task?.description, task?.id]);

  const flushDesc = () => {
    const p = pendingDesc.current;
    pendingDesc.current = null;
    if (!p || p.text === (p.task.description || '')) return;
    updateTaskLocally(p.task.id, { description: p.text });
    patchTask(p.task, { description: p.text }).catch((e) => console.error(e));
  };
  // Read through a ref so the cleanup below always runs the latest one.
  const flushRef = useRef(flushDesc);
  useEffect(() => {
    flushRef.current = flushDesc;
  });

  // Switching task (or closing the panel) saves what was typed into the
  // previous one, without waiting for a blur that may never arrive in time.
  useEffect(() => {
    return () => flushRef.current();
  }, [task?.id]);

  if (!detailTaskId || !task) {
    return null;
  }

  const toggle = (field: 'status' | 'assignee' | 'dates' | 'priority' | 'tags' | 'sprint') => 
    setOpenField(cur => cur === field ? null : field);

  // Status mapping
  const statusLabels: Record<TaskStatus, { label: string; color: string; bg: string }> = {
    0: { label: t.statusToDo, color: '#87909e', bg: 'transparent' },
    1: { label: t.statusInProgress, color: '#2684ff', bg: 'rgba(38, 132, 255, 0.1)' },
    2: { label: t.statusComplete, color: '#00c875', bg: 'rgba(0, 200, 117, 0.1)' },
  };
  const customStatuses = projects.find((p) => p.id === task.projectId)?.statuses ?? [];
  const custom = customStatuses.find((c) => c.id === task.status);
  const st = statusLabels[task.status]
    ?? (custom ? { label: custom.name, color: custom.color, bg: `${custom.color}1a` } : statusLabels[0]);

  const handleUpdate = (patch: Partial<TaskItem>) => {
    if (!task) return;
    updateTaskLocally(task.id, patch);
    patchTask(task, patch).catch(e => console.error(e));
  };

  const toggleAssignee = (user: User) => {
    if (!task) return;
    const assignees = task.assignees ?? [];
    const isAssigned = assignees.some((a) => a.id === user.id);
    const next = isAssigned ? assignees.filter((a) => a.id !== user.id) : [...assignees, user];
    updateTaskLocally(task.id, { assignees: next });
    (isAssigned ? removeUserFromTask(task.id, user.id) : assignUserToTask(task.id, user.id)).catch((e) => {
      console.warn('Failed to update assignees', e instanceof Error ? e.message : String(e));
      updateTaskLocally(task.id, { assignees });
    });
  };

  const sprintList = sprints ?? NO_SPRINTS;
  const taskSprint = sprintList.find((s) => s.id === task.sprintId) ?? null;
  const runningSprint = currentSprint(sprintList);

  const changeSprint = (sprintId: number | null) => {
    if (!task) return;
    setOpenField(null);
    const previous = task.sprintId ?? null;
    if (previous === sprintId) return;
    const id = task.id;
    updateTaskLocally(id, { sprintId });
    setTaskSprint(id, sprintId)
      .then(() => bumpHistory())
      .catch((err) => {
        updateTaskLocally(id, { sprintId: previous });
        toast.error(errorMessage(err, t.setSprintFailed));
      });
  };

  const handleDescChange = (markdown: string) => {
    setDescDraft(markdown);
    if (task) pendingDesc.current = { task, text: markdown };
  };

  return (
    <>
      <div className="task-detail-backdrop" onClick={() => setDetailTaskId(null)} />
      <div className="task-detail-sidebar">
        
        <div className="tds-header">
          <button className="tds-close-btn" onClick={() => setDetailTaskId(null)}>
            <X size={20} />
          </button>
        </div>

        <div className="tds-content" ref={rootRef}>
          <div className="tds-title-section">
            <h1 className="tds-title">{task.title}</h1>
          </div>

          <div className="tds-fields-grid">
            {/* Status (duplicate for the grid view like clickup) */}
            <div className="tds-field-row">
              <div className="tds-field-label"><CheckCircle size={14} /> {t.statusLabel}</div>
              <div className="tds-field-value">
                <div className="tds-status-group">
                  <div className="tds-status-picker" onClick={() => toggle('status')} style={{ borderColor: st.color }}>
                    <div className="tds-status-label" style={{ color: st.color, backgroundColor: st.bg }}>
                      {st.label}
                    </div>
                    <div className="tds-status-caret">
                      <ChevronRight size={14} style={{ transform: openField === 'status' ? 'rotate(90deg)' : 'none', color: st.color }} />
                    </div>
                  </div>
                  {task.status !== 2 && (
                    <button className="tds-complete-btn" onClick={() => handleUpdate({ status: 2 })} title={t.markComplete}>
                      <Check size={16} strokeWidth={3} />
                    </button>
                  )}
                </div>
                {openField === 'status' && (
                  <div className="popup-anchor bottom-left" style={{ marginTop: 8 }}>
                    <StatusMenu 
                      value={task.status}
                      customStatuses={customStatuses}
                      onSelect={(s) => { handleUpdate({ status: s }); setOpenField(null); }} 
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Assignee */}
            <div className="tds-field-row">
              <div className="tds-field-label"><Users size={14} /> {t.assigneesLabel}</div>
              <div className="tds-field-value">
                <button className="tds-field-btn" onClick={() => toggle('assignee')}>
                  {task.assignees && task.assignees.length > 0 ? (
                    <div className="tds-assignees-list">
                      {task.assignees.map((u) => (
                        <span key={u.id} className="tds-assignee-chip">
                          <Avatar user={u} size="sm" title={false} /> {userDisplayName(u)}
                        </span>
                      ))}
                    </div>
                  ) : t.emptyValue}
                </button>
                {openField === 'assignee' && (
                  <div className="popup-anchor bottom-left">
                    <AssigneeMenu projectId={task.projectId} selected={task.assignees ?? []} onToggle={toggleAssignee} />
                  </div>
                )}
              </div>
            </div>

            {/* Dates */}
            <div className="tds-field-row">
              <div className="tds-field-label"><Calendar size={14} /> {t.datesLabel}</div>
              <div className="tds-field-value">
                <button className="tds-field-btn" onClick={() => toggle('dates')}>
                  {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : t.emptyValue}
                </button>
                {openField === 'dates' && (
                  <div className="popup-anchor bottom-left">
                    <DateMenu 
                      value={task.dueDate ? new Date(task.dueDate) : null}
                      onSelect={(d) => { handleUpdate({ dueDate: d.toISOString() }); setOpenField(null); }}
                      onClear={() => { handleUpdate({ dueDate: undefined }); setOpenField(null); }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Priority */}
            <div className="tds-field-row">
              <div className="tds-field-label"><Flag size={14} /> {t.priorityLabel}</div>
              <div className="tds-field-value">
                <button className="tds-field-btn" onClick={() => toggle('priority')}>
                  {task.priority !== Priority.Low ? (
                    <span style={{ color: PRIORITY_META[task.priority].color }}>
                      <Flag size={14} style={{ marginRight: 4, display: 'inline-block', verticalAlign: 'middle' }} />
                      {priorityLabels[task.priority]}
                    </span>
                  ) : t.emptyValue}
                </button>
                {openField === 'priority' && (
                  <div className="popup-anchor bottom-left">
                    <PriorityMenu 
                      value={task.priority !== Priority.Low ? task.priority : null}
                      onSelect={(p) => { handleUpdate({ priority: p }); setOpenField(null); }}
                      onClear={() => { handleUpdate({ priority: Priority.Low }); setOpenField(null); }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Tags */}
            <div className="tds-field-row">
              <div className="tds-field-label"><TagIcon size={14} /> {t.tagsLabel}</div>
              <div className="tds-field-value">
                <button className="tds-field-btn" onClick={() => toggle('tags')}>
                  {task.tags && task.tags.length > 0 ? (
                    <div className="tds-tags-list">
                      {task.tags.map(t => (
                        <span key={t.id} className="tds-tag-pill" style={{ backgroundColor: t.colorHex }}>{t.name}</span>
                      ))}
                    </div>
                  ) : t.emptyValue}
                </button>
                {openField === 'tags' && (
                  <div className="popup-anchor bottom-left">
                    <TagMenu 
                      selected={task.tags || []}
                      onChange={(next) => {
                        const tags = task!.tags || [];
                        const added = next.filter(n => !tags.some(t => t.id === n.id));
                        const removed = tags.filter(t => !next.some(n => n.id === t.id));
                        
                        updateTaskLocally(task!.id, { tags: next });
                        
                        added.forEach(t => addTagToTask(task!.id, t.id));
                        removed.forEach(t => removeTagFromTask(task!.id, t.id));
                        
                        setOpenField(null);
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Sprint */}
            <div className="tds-field-row">
              <div className="tds-field-label"><Timer size={14} /> {t.sprintLabel}</div>
              <div className="tds-field-value">
                <button className="tds-field-btn" onClick={() => toggle('sprint')}>
                  {taskSprint ? (
                    <span className="tds-sprint-value">
                      {taskSprint.name}
                      <span className="tds-sprint-dates">{formatDayRange(taskSprint.startDate, taskSprint.endDate)}</span>
                    </span>
                  ) : t.emptyValue}
                </button>
                {openField === 'sprint' && (
                  <div className="popup-anchor bottom-left">
                    <div className="composer-dropdown">
                      <div className="dd-section-title">{t.sprintLabel}</div>
                      {sprintList.length === 0 && <div className="dd-empty">{t.noSprintsYet}</div>}
                      {sprintList.map((s) => (
                        <button
                          key={s.id}
                          className={`dd-row ${task!.sprintId === s.id ? 'selected' : ''}`}
                          onClick={() => changeSprint(s.id)}
                        >
                          <Timer size={16} />
                          <span className="tds-sprint-option">
                            <span>
                              {s.name}
                              {runningSprint?.id === s.id && <span className="sprint-current-pill">{t.currentSprint}</span>}
                            </span>
                            <span className="tds-sprint-dates">{formatDayRange(s.startDate, s.endDate)}</span>
                          </span>
                        </button>
                      ))}
                      {task.sprintId != null && (
                        <>
                          <div className="dd-divider" />
                          <button className="dd-row" onClick={() => changeSprint(null)}>
                            <Ban size={17} /> <span>{t.noSprint}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

          </div>

          <div className="tds-divider" />

          {/* Description */}
          <div className="tds-description-section">
            <RichTextEditor
              placeholder={t.addDescription}
              value={descDraft}
              onChange={handleDescChange}
              onBlur={flushDesc}
            />
          </div>

          <div className="tds-divider" />

          {/* Checklist */}
          <TaskChecklist
            key={task.id}
            taskId={task.id}
            onSaved={(p) => {
              updateTaskLocally(task!.id, { checklistTotal: p.total, checklistDone: p.done });
              bumpHistory();
            }}
          />
          <div className="tds-divider" />

          {/* Attachments Section */}
          <TaskAttachments taskId={task.id} onChange={bumpHistory} />
          <div className="tds-divider" />

          {/* Comments Section */}
          <TaskComments taskId={task.id} projectId={task.projectId} onChange={bumpHistory} />

          {/* History: who changed what */}
          <TaskHistory
            taskId={task.id}
            changeKey={[
              task.title,
              task.description,
              task.status,
              task.priority,
              task.dueDate,
              task.projectId,
              (task.assignees ?? []).map((a) => a.id).join(','),
              (task.tags ?? []).map((tg) => tg.id).join(','),
              sideChanges,
            ].join('|')}
          />

        </div>
      </div>
    </>
  );
};
