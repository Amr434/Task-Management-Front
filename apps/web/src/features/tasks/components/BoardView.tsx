"use client";

import React, { useEffect, useRef, useState } from 'react';
import { Plus, Flag, Calendar, MoreHorizontal, ChevronDown, ChevronRight, UserCircle2, Tag as TagIcon, AlignLeft, Pencil, Trash2 } from 'lucide-react';
import { TaskItem, priorityMeta, TaskStatus, Priority, Tag, User } from '@task/core/features/tasks/types';
import { ProjectStatus } from '@task/core/features/projects/types';
import { InlineTaskComposer, ComposerResult } from './InlineTaskComposer';
import { PriorityMenu, AssigneeMenu, DateMenu, TagMenu, TagPills, AvatarStack } from './TaskFieldMenus';
import { assignUserToTask, removeUserFromTask } from '@task/core/features/tasks/api';
import { useSpaceStore } from '@task/core/store/useSpaceStore';
import { useFilteredTasks } from '@task/core/features/tasks/hooks/useFilteredTasks';
import { ChecklistBadge } from './ChecklistBadge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { toast, errorMessage } from '@/components/ui/Toast';

export interface TaskPatch {
  priority?: number;
  dueDate?: string;
}

interface BoardViewProps {
  tasks: TaskItem[];
  projectId: number;
  projectName: string;
  // Custom status columns; with onSaveStatuses the board can add/rename/delete them.
  customStatuses?: ProjectStatus[];
  onSaveStatuses?: (statuses: ProjectStatus[]) => Promise<void>;
  onMoveTask: (taskId: number, toStatus: TaskStatus) => void;
  onCreateTask: (data: ComposerResult, status: TaskStatus) => Promise<void> | void;
  onUpdateTask: (taskId: number, patch: TaskPatch) => void;
  onAddTag: (taskId: number, tagId: number) => void;
  onRemoveTag: (taskId: number, tagId: number) => void;
}

const getStatusColor = (status: TaskStatus) => {
  switch (status) {
    case TaskStatus.ToDo: return '#87909e';
    case TaskStatus.InProgress: return '#2684ff';
    case TaskStatus.Complete: return '#00c875';
    default: return '#7b68ee';
  }
};

const getStatusName = (status: TaskStatus) => {
  switch (status) {
    case TaskStatus.ToDo: return 'TO DO';
    case TaskStatus.InProgress: return 'IN PROGRESS';
    case TaskStatus.Complete: return 'COMPLETE';
    default: return 'UNKNOWN';
  }
};

// Relative due-date label ("Today", "Tomorrow", "5 days ago", or a short date).
// Anything in the past is flagged overdue so it can render red.
const formatDue = (iso: string): { label: string; overdue: boolean } => {
  const due = new Date(iso); due.setHours(0, 0, 0, 0);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((due.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return { label: 'Today', overdue: false };
  if (diff === 1) return { label: 'Tomorrow', overdue: false };
  if (diff === -1) return { label: 'Yesterday', overdue: true };
  if (diff < -1) return { label: `${-diff} days ago`, overdue: true };
  if (diff > 1 && diff < 7) return { label: `${diff} days`, overdue: false };
  return { label: due.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), overdue: false };
};

type CardField = 'assignee' | 'dates' | 'priority' | 'tag' | null;

const TaskCard: React.FC<{
  task: TaskItem;
  onUpdate: (taskId: number, patch: TaskPatch) => void;
  onAddTag: (taskId: number, tagId: number) => void;
  onRemoveTag: (taskId: number, tagId: number) => void;
}> = ({ task, onUpdate, onAddTag, onRemoveTag }) => {
  const prioritySet = task.priority !== Priority.Low;
  const priority = priorityMeta(task.priority);
  const due = task.dueDate ? formatDue(task.dueDate) : null;

  // Tags are DB-backed: additions persist via onAddTag; removals are local
  // (backend has no detach endpoint). Assignees persist via assign/unassign endpoints.
  const assignees = task.assignees ?? [];
  const [openTagMenu, setOpenTagMenu] = useState(false);
  const tags = task.tags ?? [];
  const [openField, setOpenField] = useState<CardField>(null);

  const toggleAssignee = (user: User) => {
    const isAssigned = assignees.some((a) => a.id === user.id);
    const next = isAssigned ? assignees.filter((a) => a.id !== user.id) : [...assignees, user];
    useSpaceStore.getState().updateTaskLocally(task.id, { assignees: next });
    (isAssigned ? removeUserFromTask(task.id, user.id) : assignUserToTask(task.id, user.id)).catch((e) => {
      console.warn('Failed to update assignees', e instanceof Error ? e.message : String(e));
      useSpaceStore.getState().updateTaskLocally(task.id, { assignees });
    });
  };

  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openField) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpenField(null);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [openField]);

  const toggle = (field: CardField) => setOpenField((cur) => (cur === field ? null : field));

  return (
    <div
      className={`board-card ${task.status === TaskStatus.Complete ? 'completed' : ''}`}
      ref={rootRef}
      draggable={!openField}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/task-id', String(task.id));
        e.dataTransfer.effectAllowed = 'move';
      }}
      onClick={() => useSpaceStore.getState().setDetailTaskId(task.id)}
    >
      <div className="board-card-title">{task.title}</div>

      {(task.description || (task.checklistTotal ?? 0) > 0) && (
        <div className="board-card-desc-indicator">
          {task.description && <span title="Has description"><AlignLeft size={15} /></span>}
          <ChecklistBadge task={task} />
        </div>
      )}

      {/* Chip clicks open their own menus — don't let them also open the task. */}
      <div className="board-card-chips" onClick={(e) => e.stopPropagation()}>
        {/* Assignee */}
        <div className="board-chip-wrap">
          <button className={`board-chip ${assignees.length > 0 ? '' : 'icon-only'}`} title="Assign" onClick={() => toggle('assignee')}>
            {assignees.length > 0 ? <AvatarStack users={assignees} /> : <UserCircle2 size={17} />}
          </button>
          {openField === 'assignee' && (
            <AssigneeMenu projectId={task.projectId} selected={assignees} onToggle={toggleAssignee} />
          )}
        </div>

        {/* Due date */}
        <div className="board-chip-wrap">
          {due ? (
            <button className={`board-chip ${due.overdue ? 'overdue' : ''}`} title="Due date" onClick={() => toggle('dates')}>
              <Calendar size={14} /> {due.label}
            </button>
          ) : (
            <button className="board-chip icon-only" title="Add date" onClick={() => toggle('dates')}>
              <Calendar size={15} />
            </button>
          )}
          {openField === 'dates' && (
            <DateMenu
              value={task.dueDate ? new Date(task.dueDate) : null}
              onSelect={(d) => { onUpdate(task.id, { dueDate: d.toISOString() }); setOpenField(null); }}
              onClear={() => { onUpdate(task.id, { dueDate: undefined }); setOpenField(null); }}
            />
          )}
        </div>

        {/* Priority (Low is treated as "unset" and shows the placeholder flag) */}
        <div className="board-chip-wrap">
          {prioritySet ? (
            <button className="board-chip" title={`${priority.label} priority`} onClick={() => toggle('priority')}>
              <Flag size={14} style={{ color: priority.color }} /> {priority.label}
            </button>
          ) : (
            <button className="board-chip icon-only" title="Set priority" onClick={() => toggle('priority')}>
              <Flag size={15} />
            </button>
          )}
          {openField === 'priority' && (
            <PriorityMenu
              value={prioritySet ? task.priority : null}
              onSelect={(p) => { onUpdate(task.id, { priority: p }); setOpenField(null); }}
              onClear={() => { onUpdate(task.id, { priority: Priority.Low }); setOpenField(null); }}
            />
          )}
        </div>

        {/* Tags — additions persist to the backend; removals are local only. */}
        <div className="board-chip-wrap">
          {tags.length > 0 ? (
            <button className="board-chip tag-pills-chip" title={tags.map((t) => t.name).join(', ')} onClick={() => toggle('tag')}>
              <TagPills tags={tags} />
            </button>
          ) : (
            <button className="board-chip icon-only" title="Add tag" onClick={() => toggle('tag')}>
              <TagIcon size={15} />
            </button>
          )}
          {openField === 'tag' && (
            <TagMenu
              selected={tags}
              onChange={(next: Tag[]) => {
                const added = next.filter((n) => !tags.some((t) => t.id === n.id));
                const removed = tags.filter((t) => !next.some((n) => n.id === t.id));
    
                // We expect the parent to optimistic update or refresh.
                // In this codebase, the parent (ProjectBoard) has onAddTag/onRemoveTag callbacks.
                added.forEach(t => onAddTag(task.id, t.id));
                removed.forEach(t => onRemoveTag(task.id, t.id));
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};

const STATUS_COLORS = ['#7b68ee', '#ff7800', '#e2445c', '#f9d900', '#00c2e0', '#a25ddc', '#0f9d9f', '#5a5d63'];

// Inline name + colour editor used to add or rename a custom status column.
const StatusEditor: React.FC<{
  initialName?: string;
  initialColor?: string;
  onSave: (name: string, color: string) => Promise<void> | void;
  onCancel: () => void;
}> = ({ initialName = '', initialColor = STATUS_COLORS[0], onSave, onCancel }) => {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      await onSave(trimmed, color);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="board-status-editor" onClick={(e) => e.stopPropagation()}>
      <input
        autoFocus
        className="board-status-input"
        placeholder="Status name"
        maxLength={40}
        value={name}
        style={{ borderColor: color }}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit();
          if (e.key === 'Escape') onCancel();
        }}
      />
      <div className="board-status-swatches">
        {STATUS_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className={`board-status-swatch ${c === color ? 'selected' : ''}`}
            style={{ backgroundColor: c }}
            onClick={() => setColor(c)}
            title={c}
          />
        ))}
      </div>
      <div className="board-status-editor-actions">
        <button type="button" className="board-status-btn" onClick={onCancel}>Cancel</button>
        <button type="button" className="board-status-btn primary" disabled={!name.trim() || saving} onClick={submit}>Save</button>
      </div>
    </div>
  );
};

interface BoardColumnDef {
  status: TaskStatus;
  name: string;
  color: string;
  custom?: ProjectStatus;
}

export const BoardView: React.FC<BoardViewProps> = ({ tasks, projectId, projectName, customStatuses = [], onSaveStatuses, onMoveTask, onCreateTask, onUpdateTask, onAddTag, onRemoveTag }) => {
  const [dragOverStatus, setDragOverStatus] = useState<TaskStatus | null>(null);
  const [composerStatus, setComposerStatus] = useState<TaskStatus | null>(null);
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  const [menuStatus, setMenuStatus] = useState<TaskStatus | null>(null);
  const [renamingStatus, setRenamingStatus] = useState<TaskStatus | null>(null);
  const [addingStatus, setAddingStatus] = useState(false);
  const [statusToDelete, setStatusToDelete] = useState<ProjectStatus | null>(null);
  const [deletingStatus, setDeletingStatus] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const filteredTasks = useFilteredTasks(tasks);

  useEffect(() => {
    if (menuStatus === null) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuStatus(null);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuStatus]);

  // To Do and In Progress first, custom statuses next, Complete always last.
  const builtIn = (status: TaskStatus): BoardColumnDef => ({ status, name: getStatusName(status), color: getStatusColor(status) });
  const columns: BoardColumnDef[] = [
    builtIn(TaskStatus.ToDo),
    builtIn(TaskStatus.InProgress),
    ...customStatuses.map((c) => ({ status: c.id as TaskStatus, name: c.name.toUpperCase(), color: c.color, custom: c })),
    builtIn(TaskStatus.Complete),
  ];

  const addStatus = async (name: string, color: string) => {
    await onSaveStatuses?.([...customStatuses, { id: 0, name, color }]);
    setAddingStatus(false);
  };

  const renameStatus = async (id: number, name: string, color: string) => {
    await onSaveStatuses?.(customStatuses.map((c) => (c.id === id ? { ...c, name, color } : c)));
    setRenamingStatus(null);
  };

  const deleteStatus = (status: ProjectStatus) => {
    setMenuStatus(null);
    setStatusToDelete(status);
  };

  const confirmDeleteStatus = async () => {
    if (!statusToDelete) return;
    setDeletingStatus(true);
    try {
      await onSaveStatuses?.(customStatuses.filter((c) => c.id !== statusToDelete.id));
      setStatusToDelete(null);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the status. Please try again.'));
    } finally {
      setDeletingStatus(false);
    }
  };

  const tasksInDeletedStatus = statusToDelete
    ? tasks.filter((t) => t.status === statusToDelete.id).length
    : 0;

  return (
    <div className="board-view">
      {columns.map(({ status, name, color, custom }) => {
        const columnTasks = filteredTasks.filter(t => t.status === status);
        const isCollapsed = !!collapsed[status];
        const isComposing = composerStatus === status;

        if (isCollapsed) {
          return (
            <div key={status} className="board-column collapsed">
              <div className="board-column-header collapsed-header">
                <button className="board-col-action" onClick={() => setCollapsed(p => ({ ...p, [status]: false }))} title="Expand">
                  <ChevronRight size={16} />
                </button>
                <span className="board-column-badge" style={{ backgroundColor: color }}>{name}</span>
                <span className="board-column-count">{columnTasks.length}</span>
              </div>
            </div>
          );
        }

        return (
          <div
            key={status}
            className={`board-column ${dragOverStatus === status ? 'drag-over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragOverStatus(status); }}
            onDragLeave={() => setDragOverStatus((cur) => (cur === status ? null : cur))}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverStatus(null);
              const taskId = parseInt(e.dataTransfer.getData('text/task-id'), 10);
              if (!isNaN(taskId)) onMoveTask(taskId, status);
            }}
          >
            {custom && renamingStatus === status ? (
              <StatusEditor
                initialName={custom.name}
                initialColor={custom.color}
                onSave={(n, c) => renameStatus(custom.id, n, c)}
                onCancel={() => setRenamingStatus(null)}
              />
            ) : (
              <div className="board-column-header">
                <span className="board-column-badge" style={{ backgroundColor: color }}>
                  {name}
                </span>
                <span className="board-column-count">{columnTasks.length}</span>
                <div className={`board-column-actions ${menuStatus === status ? 'open' : ''}`}>
                  <button className="board-col-action" onClick={() => setCollapsed(p => ({ ...p, [status]: true }))} title="Collapse">
                    <ChevronDown size={16} />
                  </button>
                  <div className="board-chip-wrap" ref={menuStatus === status ? menuRef : undefined}>
                    <button className="board-col-action" onClick={() => setMenuStatus((cur) => (cur === status ? null : status))} title="More options">
                      <MoreHorizontal size={16} />
                    </button>
                    {menuStatus === status && (
                      <div className="composer-dropdown board-status-menu">
                        <button className="dd-row" onClick={() => { setMenuStatus(null); setComposerStatus(status); }}>
                          <Plus size={14} /> Add task
                        </button>
                        <button className="dd-row" onClick={() => { setMenuStatus(null); setCollapsed(p => ({ ...p, [status]: true })); }}>
                          <ChevronRight size={14} /> Collapse column
                        </button>
                        {onSaveStatuses && (
                          <button className="dd-row" onClick={() => { setMenuStatus(null); setAddingStatus(true); }}>
                            <Plus size={14} /> Add status
                          </button>
                        )}
                        {custom && onSaveStatuses && (
                          <>
                            <button className="dd-row" onClick={() => { setMenuStatus(null); setRenamingStatus(status); }}>
                              <Pencil size={14} /> Rename status
                            </button>
                            <button className="dd-row board-status-delete" onClick={() => deleteStatus(custom)}>
                              <Trash2 size={14} /> Delete status
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                  <button className="board-col-action" onClick={() => setComposerStatus(status)} title="Add task">
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            )}

            <div className="board-column-body">
              {isComposing && (
                <InlineTaskComposer
                  projectId={projectId}
                  projectName={projectName}
                  onCancel={() => setComposerStatus(null)}
                  onCreate={async (data) => {
                    await onCreateTask(data, status);
                    setComposerStatus(null);
                  }}
                />
              )}
              {columnTasks.map((task) => (
                <TaskCard key={task.id} task={task} onUpdate={onUpdateTask} onAddTag={onAddTag} onRemoveTag={onRemoveTag} />
              ))}
            </div>

            {!isComposing && (
              <button className="board-add-card" onClick={() => setComposerStatus(status)}>
                <Plus size={14} /> Add Task
              </button>
            )}
          </div>
        );
      })}

      {onSaveStatuses && (
        <div className="board-column board-add-status">
          {addingStatus ? (
            <StatusEditor onSave={addStatus} onCancel={() => setAddingStatus(false)} />
          ) : (
            <button className="board-add-card" style={{ marginTop: 0 }} onClick={() => setAddingStatus(true)}>
              <Plus size={14} /> Add status
            </button>
          )}
        </div>
      )}

      {statusToDelete && (
        <ConfirmDialog
          danger
          title="Delete status"
          message={
            tasksInDeletedStatus > 0
              ? `Delete "${statusToDelete.name}"? Its ${tasksInDeletedStatus} task${tasksInDeletedStatus === 1 ? '' : 's'} will move to TO DO.`
              : `Delete "${statusToDelete.name}"? This cannot be undone.`
          }
          confirmLabel="Delete"
          loading={deletingStatus}
          onConfirm={() => void confirmDeleteStatus()}
          onClose={() => { if (!deletingStatus) setStatusToDelete(null); }}
        />
      )}
    </div>
  );
};
