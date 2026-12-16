import { UserRole } from '../../auth/types';

export interface Tag {
  id: number;
  name: string;
  colorHex: string;
}

// Mirrors backend Task_Management.Application.Features.Users.DTOs.UserDto
export interface User {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  // Profile picture, relative to the API base URL (see avatarSrc).
  avatarUrl?: string | null;
}

// Two-letter initials from a user's name (falls back to the email).
export const userInitials = (u: User): string => {
  const f = u.firstName?.trim()?.[0] ?? '';
  const l = u.lastName?.trim()?.[0] ?? '';
  const initials = `${f}${l}`.trim();
  return (initials || u.email?.trim()?.[0] || '?').toUpperCase();
};

export const userDisplayName = (u: User): string =>
  `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email;

// Deterministic avatar colour derived from the user id, so a given user
// always renders with the same background.
const AVATAR_COLORS = ['#e2445c', '#ff7b72', '#ffb800', '#00c875', '#2684ff', '#7b68ee', '#00b4d8', '#ff9f45'];
export const avatarColor = (u: User): string => AVATAR_COLORS[Math.abs(u.id) % AVATAR_COLORS.length];

// Mirrors backend Task_Management.Domain.Enums.PriorityLevel
export enum Priority {
  Low = 0,
  Medium = 1,
  High = 2,
  Urgent = 3,
}

export const PRIORITY_META: Record<Priority, { label: string; color: string }> = {
  [Priority.Low]: { label: 'Low', color: '#87909e' },
  [Priority.Medium]: { label: 'Normal', color: '#2684ff' },
  [Priority.High]: { label: 'High', color: '#ffb800' },
  [Priority.Urgent]: { label: 'Urgent', color: '#e2445c' },
};

// Normalise any incoming priority (number, numeric string, enum name, or a legacy
// out-of-range value like the old hardcoded `4`) into a valid Priority.
export function toPriority(value: unknown): Priority {
  if (typeof value === 'number' && value in PRIORITY_META) return value as Priority;
  if (typeof value === 'string') {
    const asNum = Number(value);
    if (!Number.isNaN(asNum) && asNum in PRIORITY_META) return asNum as Priority;
    const byName = (Priority as Record<string, unknown>)[value];
    if (typeof byName === 'number') return byName as Priority;
  }
  return Priority.Low;
}

export const priorityMeta = (value: unknown) => PRIORITY_META[toPriority(value)];

// Mirrors the backend TaskStatusLevel enum (to be added server-side).
// Optional on TaskItem until the API ships the column.
export enum TaskStatus {
  ToDo = 0,
  InProgress = 1,
  Complete = 2,
}

// Mirrors backend Task_Management.Domain.Enums.TaskActivityType
export enum TaskActivityType {
  Created = 0,
  TitleChanged = 1,
  DescriptionChanged = 2,
  StatusChanged = 3,
  PriorityChanged = 4,
  DueDateChanged = 5,
  AssigneeAdded = 6,
  AssigneeRemoved = 7,
  TagAdded = 8,
  TagRemoved = 9,
  MovedToProject = 10,
  CommentAdded = 11,
  CommentDeleted = 12,
  CommentAssigned = 13,
  CommentUnassigned = 14,
  CommentResolved = 15,
  CommentReopened = 16,
  AttachmentAdded = 17,
  AttachmentDeleted = 18,
  ChecklistItemAdded = 19,
  ChecklistItemCompleted = 20,
  ChecklistItemReopened = 21,
  ChecklistItemDeleted = 22,
}

// One tick-box line in a task's checklist.
export interface ChecklistItem {
  id: number;
  taskItemId: number;
  text: string;
  isDone: boolean;
  order: number;
  completedBy?: User | null;
  completedAtUtc?: string | null;
}

// One entry in a task's history (backend TaskActivityDto). Status and priority
// values are enum names ("InProgress"), dates are yyyy-MM-dd, people and tags
// are display names captured at the time of the change.
export interface TaskActivity {
  id: number;
  type: TaskActivityType;
  oldValue?: string | null;
  newValue?: string | null;
  createdAt: string;
  user?: User | null;
}

// Live "a task you're on changed" notification (backend TaskChangeDto).
export interface TaskChange {
  taskId: number;
  taskTitle: string;
  projectId: number;
  activity: TaskActivity;
}

export interface TaskItem {
  id: number;
  title: string;
  description?: string;
  dueDate?: string;
  priority: Priority;
  order: number;
  projectId: number;
  parentTaskId?: number;
  // The sprint (of this task's project) it belongs to; null/absent = none.
  sprintId?: number | null;
  // Only the creator may delete the task (the API enforces it).
  createdById?: number | null;
  status: TaskStatus;
  tags?: Tag[];
  assignees?: User[];
  // Checklist progress for the "2/5" badge (0/0 = no checklist).
  checklistTotal?: number;
  checklistDone?: number;
  projectName?: string;
  spaceName?: string;
}

// The task's creator may delete it, and so may the Super Admin (who can manage
// everything). The API enforces the same rule.
export const canDeleteTask = (
  task: Pick<TaskItem, 'createdById'>,
  userId: number | undefined,
  role?: UserRole | null,
): boolean => role === UserRole.SuperAdmin || (userId != null && task.createdById === userId);
