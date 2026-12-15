import apiClient from '../../../services/apiClient';
import { ChecklistItem, TaskActivity, TaskItem, Tag, User } from '../types';

// ---- Checklist (tick-box lines inside a task) ----

export const getChecklist = async (taskId: number): Promise<ChecklistItem[]> =>
  apiClient.get<ChecklistItem[], ChecklistItem[]>(`/Tasks/${taskId}/checklist`);

export const addChecklistItem = async (taskId: number, text: string): Promise<ChecklistItem> =>
  apiClient.post<{ text: string }, ChecklistItem>(`/Tasks/${taskId}/checklist`, { text });

export const updateChecklistItem = async (
  taskId: number,
  itemId: number,
  patch: { text?: string; isDone?: boolean },
): Promise<ChecklistItem> =>
  apiClient.put<typeof patch, ChecklistItem>(`/Tasks/${taskId}/checklist/${itemId}`, patch);

// The server answers `true`; swallow it so callers never mistake it for a list.
export const deleteChecklistItem = async (taskId: number, itemId: number): Promise<void> => {
  await apiClient.delete(`/Tasks/${taskId}/checklist/${itemId}`);
};

// itemIds: every item of the task, in the new order.
export const reorderChecklist = async (taskId: number, itemIds: number[]): Promise<ChecklistItem[]> =>
  apiClient.put<{ itemIds: number[] }, ChecklistItem[]>(`/Tasks/${taskId}/checklist/order`, { itemIds });


export interface CreateTaskDTO {
  title: string;
  description?: string;
  projectId: number;
  status: number;
  priority?: number;
  order?: number;
  dueDate?: string;
  parentTaskId?: number;
}

export const createTask = async (data: CreateTaskDTO): Promise<TaskItem> => {
  // Assuming the endpoint is POST /Tasks
  return apiClient.post<CreateTaskDTO, TaskItem>('/Tasks', data);
};



export const getTasksByProject = async (projectId: number): Promise<TaskItem[]> => {
  return apiClient.get<TaskItem[], TaskItem[]>(`/Tasks/project/${projectId}`);
};

// Search box: by task number ("2", "#2", "task 2") or name, among tasks the user can access.
export const searchTasks = async (query: string): Promise<TaskItem[]> => {
  return apiClient.get<TaskItem[], TaskItem[]>('/Tasks/search', { params: { q: query } });
};

export const getAssignedTasks = async (): Promise<TaskItem[]> => {
  return apiClient.get<TaskItem[], TaskItem[]>('/Tasks/assigned');
};


export const deleteTask = async (id: number): Promise<void> => {
  return apiClient.delete(`/Tasks/${id}`);
};

// Who changed what on a task, newest first. Backend: GET /Tasks/{id}/activity.
export const getTaskActivity = async (taskId: number): Promise<TaskActivity[]> => {
  return apiClient.get<TaskActivity[], TaskActivity[]>(`/Tasks/${taskId}/activity`);
};


export interface UpdateTaskDTO {
  title: string;
  description?: string;
  dueDate?: string;
  priority: number;
  order: number;
  projectId: number;
  status: number;
  parentTaskId?: number;
}

// PUT /Tasks/{id} — used to move a task between lists (drag & drop) and to edit fields.
export const updateTask = async (id: number, data: UpdateTaskDTO): Promise<TaskItem> => {
  return apiClient.put<UpdateTaskDTO, TaskItem>(`/Tasks/${id}`, data);
};

// Convenience: build the full UpdateTaskDTO from an existing task, applying a patch.
export const patchTask = async (task: TaskItem, patch: Partial<UpdateTaskDTO>): Promise<TaskItem> => {
  return updateTask(task.id, {
    title: task.title,
    description: task.description,
    dueDate: task.dueDate,
    priority: task.priority,
    order: task.order,
    projectId: task.projectId,
    status: task.status,
    parentTaskId: task.parentTaskId,
    ...patch,
  });
};


// ---- Tags ----

const TAG_COLORS = ['#e2445c', '#ffb800', '#2684ff', '#00c875', '#7b68ee', '#ff7b72', '#00b4d8'];
const pickTagColor = () => TAG_COLORS[Math.floor(Math.random() * TAG_COLORS.length)];

export const getTags = async (): Promise<Tag[]> => {
  return apiClient.get<Tag[], Tag[]>('/Tags');
};

export const createTag = async (name: string, colorHex: string): Promise<Tag> => {
  return apiClient.post<{ name: string; colorHex: string }, Tag>('/Tags', { name, colorHex });
};

// Attach an existing tag to a task. Backend: POST /Tasks/{taskId}/tags/{tagId}.
export const addTagToTask = async (taskId: number, tagId: number): Promise<void> => {
  return apiClient.post(`/Tasks/${taskId}/tags/${tagId}`, {});
};

// Detach a tag from a task. Backend: DELETE /Tasks/{taskId}/tags/{tagId}.
export const removeTagFromTask = async (taskId: number, tagId: number): Promise<void> => {
  return apiClient.delete(`/Tasks/${taskId}/tags/${tagId}`);
};

// Find a tag by name (case-insensitive, so names stay unique) or create it if missing.
export const findOrCreateTag = async (name: string, existing: Tag[]): Promise<Tag> => {
  const trimmed = name.trim();
  const match = existing.find((t) => t.name.toLowerCase() === trimmed.toLowerCase());
  if (match) return match;
  return createTag(trimmed, pickTagColor());
};


// ---- Users / Assignees ----

// Users who can be assigned in a project: the space owner plus everyone who
// accepted a space- or project-level invitation. Backend: GET /Projects/{id}/members.
export const getProjectMembers = async (projectId: number): Promise<User[]> => {
  return apiClient.get<User[], User[]>(`/Projects/${projectId}/members`);
};

// Assign a user to a task. Backend: POST /Tasks/{taskId}/assignees/{userId}.
export const assignUserToTask = async (taskId: number, userId: number): Promise<void> => {
  return apiClient.post(`/Tasks/${taskId}/assignees/${userId}`, {});
};

// Unassign a user from a task. Backend: DELETE /Tasks/{taskId}/assignees/{userId}.
export const removeUserFromTask = async (taskId: number, userId: number): Promise<void> => {
  return apiClient.delete(`/Tasks/${taskId}/assignees/${userId}`);
};
