import { JobTitle, UserRole } from '../auth/types';

// GET /Users/{id}/delete-preview: what deleting this user would do.
export interface UserDeletionPreview {
  // Tasks in their Personal List, deleted for good (subtasks included).
  personalTasks: number;
  personalSubtasks: number;
  // Moved to the person deleting them.
  spacesToTransfer: number;
  tasksToTransfer: number;
  // Stay, shown as "Deleted user".
  commentsKept: number;
}

// A user as returned by GET /Users/manage.
export interface ManagedUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  jobTitle: JobTitle;
  isActive: boolean;
  mustChangePassword: boolean;
  avatarUrl?: string | null;
  // Whether the current user may manage this one (computed by the backend).
  canManage: boolean;
}
