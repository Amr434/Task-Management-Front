import { JobTitle, UserRole } from '../auth/types';
import { ManagedUser, UserDeletionPreview } from './types';

// Shared user-management helpers for web and mobile. Pure functions only (no
// DOM, no React Native) so both apps render the same rules and labels.
// The backend is the real gate; these only decide what the UI offers.

export const MIN_PASSWORD_LENGTH = 8;

// Only the Super Admin can promote/demote between Member and Admin.
export const canChangeRoles = (role: UserRole | undefined | null): boolean =>
  role === UserRole.SuperAdmin;

// Roles the current user may give to a new account.
export const creatableRoles = (role: UserRole | undefined | null): UserRole[] =>
  role === UserRole.SuperAdmin ? [UserRole.Member, UserRole.Admin] : [UserRole.Member];

export const isValidTemporaryPassword = (password: string): boolean =>
  password.length >= MIN_PASSWORD_LENGTH;

// Labels come from the i18n dictionary so each app can pass its own `t`.
export interface RoleLabels {
  roleMember: string;
  roleAdmin: string;
  roleSuperAdmin: string;
}

export const roleLabel = (role: UserRole, t: RoleLabels): string =>
  role === UserRole.SuperAdmin ? t.roleSuperAdmin : role === UserRole.Admin ? t.roleAdmin : t.roleMember;

// Positions in the order the pickers list them.
export const JOB_TITLES: JobTitle[] = [
  JobTitle.None,
  JobTitle.Pmo,
  JobTitle.ProjectManager,
  JobTitle.SoftwareDevelopmentLead,
  JobTitle.SoftwareDeveloper,
  JobTitle.AiDeveloper,
  JobTitle.OdooImplementor,
];

export interface JobTitleLabels {
  jobTitleNone: string;
  jobTitlePmo: string;
  jobTitleProjectManager: string;
  jobTitleSoftwareDevelopmentLead: string;
  jobTitleSoftwareDeveloper: string;
  jobTitleAiDeveloper: string;
  jobTitleOdooImplementor: string;
}

export const jobTitleLabel = (jobTitle: JobTitle | undefined | null, t: JobTitleLabels): string => {
  switch (jobTitle) {
    case JobTitle.Pmo:
      return t.jobTitlePmo;
    case JobTitle.ProjectManager:
      return t.jobTitleProjectManager;
    case JobTitle.SoftwareDevelopmentLead:
      return t.jobTitleSoftwareDevelopmentLead;
    case JobTitle.SoftwareDeveloper:
      return t.jobTitleSoftwareDeveloper;
    case JobTitle.AiDeveloper:
      return t.jobTitleAiDeveloper;
    case JobTitle.OdooImplementor:
      return t.jobTitleOdooImplementor;
    default:
      return t.jobTitleNone;
  }
};

export interface DeletionPreviewLabels {
  deleteUserPersonalTasks: string;
  deleteUserPersonalTasksWithSubtasks: string;
  deleteUserWillMove: string;
  deleteUserCommentsKept: string;
}

// The warning lines for the delete confirmation, from the preview counts.
// `danger` is what will be lost for good; `info` is what moves or stays.
export const deletionPreviewLines = (
  p: UserDeletionPreview,
  t: DeletionPreviewLabels,
): { danger: string | null; info: string[] } => {
  const danger =
    p.personalTasks === 0
      ? null
      : (p.personalSubtasks > 0 ? t.deleteUserPersonalTasksWithSubtasks : t.deleteUserPersonalTasks)
          .replace('{count}', String(p.personalTasks))
          .replace('{subtasks}', String(p.personalSubtasks));
  const info: string[] = [];
  if (p.spacesToTransfer > 0 || p.tasksToTransfer > 0) {
    info.push(
      t.deleteUserWillMove
        .replace('{spaces}', String(p.spacesToTransfer))
        .replace('{tasks}', String(p.tasksToTransfer)),
    );
  }
  if (p.commentsKept > 0) info.push(t.deleteUserCommentsKept.replace('{count}', String(p.commentsKept)));
  return { danger, info };
};

export const userFullName = (u: Pick<ManagedUser, 'firstName' | 'lastName'>): string =>
  `${u.firstName} ${u.lastName}`.trim();

export const userInitials = (u: Pick<ManagedUser, 'firstName' | 'lastName'>): string =>
  (u.firstName.charAt(0) + u.lastName.charAt(0)).toUpperCase() || '?';

export const filterUsers = (users: ManagedUser[], query: string): ManagedUser[] => {
  const q = query.trim().toLowerCase();
  if (!q) return users;
  return users.filter(
    (u) => userFullName(u).toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
  );
};
