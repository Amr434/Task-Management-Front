import apiClient from '../../../services/apiClient';
import { AuthUser, JobTitle, UserRole } from '../../auth/types';
import { ManagedUser, UserDeletionPreview } from '../types';
import type { UploadFile } from '../../attachments/api';

export const usersApi = {
  getAll: async (): Promise<AuthUser[]> => {
    return apiClient.get<never, AuthUser[]>('/Users');
  },

  // ---- Profile picture (the signed-in user's own) ----

  uploadAvatar: async (file: UploadFile): Promise<AuthUser> => {
    const form = new FormData();
    // Cast: the DOM and React Native FormData typings disagree, both accept this at runtime.
    form.append('file', file as never);
    return apiClient.post<FormData, AuthUser>('/Users/me/avatar', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  removeAvatar: async (): Promise<AuthUser> => {
    return apiClient.delete<never, AuthUser>('/Users/me/avatar');
  },

  // ---- User management (Admin: Members only, Super Admin: Admins + Members) ----

  getManaged: async (): Promise<ManagedUser[]> => {
    return apiClient.get<never, ManagedUser[]>('/Users/manage');
  },

  // Super Admin only. role must be Member or Admin.
  updateRole: async (id: number, role: UserRole): Promise<ManagedUser> => {
    return apiClient.put<{ role: UserRole }, ManagedUser>(`/Users/${id}/role`, { role });
  },

  // Position label only; anyone who can manage the user can change it.
  updateJobTitle: async (id: number, jobTitle: JobTitle): Promise<ManagedUser> => {
    return apiClient.put<{ jobTitle: JobTitle }, ManagedUser>(`/Users/${id}/job-title`, { jobTitle });
  },

  setStatus: async (id: number, isActive: boolean): Promise<ManagedUser> => {
    return apiClient.put<{ isActive: boolean }, ManagedUser>(`/Users/${id}/status`, { isActive });
  },

  // Permanent. Their comments and history stay as "Deleted user"; spaces,
  // dashboards and tasks they own pass to the person deleting them.
  // What deleting would remove or move, for the warning shown before confirming.
  getDeletionPreview: async (id: number): Promise<UserDeletionPreview> => {
    return apiClient.get<never, UserDeletionPreview>(`/Users/${id}/delete-preview`);
  },

  deleteUser: async (id: number): Promise<void> => {
    return apiClient.delete(`/Users/${id}`);
  },

  resetPassword: async (id: number, newPassword: string): Promise<ManagedUser> => {
    return apiClient.post<{ newPassword: string }, ManagedUser>(`/Users/${id}/reset-password`, { newPassword });
  },
};
