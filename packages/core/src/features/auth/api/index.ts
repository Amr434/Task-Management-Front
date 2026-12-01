import apiClient from '../../../services/apiClient';
import {
  AuthUser,
  ChangePasswordRequest,
  ChangePasswordWithCodeRequest,
  PasswordChangeCodeSent,
  RegisterUserRequest,
} from '../types';

// Token-free session calls live in ./session so the auth store and apiClient
// can use them without a require cycle through this module.
export { login, refreshSession, requestPasswordReset, resetPassword } from './session';

// Authenticated endpoints go through apiClient (bearer token attached there).
export const logout = async (refreshToken: string): Promise<void> => {
  return apiClient.post('/Auth/logout', { refreshToken });
};

export const getMe = async (): Promise<AuthUser> => {
  return apiClient.get<AuthUser, AuthUser>('/Auth/me');
};

export const changePassword = async (data: ChangePasswordRequest): Promise<void> => {
  return apiClient.post('/Auth/change-password', data);
};

// For a signed-in user who doesn't remember their current password: emails a
// 6-digit code, then changePasswordWithCode sets the new password with it.
export const sendPasswordChangeCode = async (): Promise<PasswordChangeCodeSent> => {
  return apiClient.post<never, PasswordChangeCodeSent>('/Auth/change-password/send-code');
};

export const changePasswordWithCode = async (data: ChangePasswordWithCodeRequest): Promise<void> => {
  return apiClient.post('/Auth/change-password/with-code', data);
};

// Admin only: creates an account with a temporary password.
export const registerUser = async (data: RegisterUserRequest): Promise<AuthUser> => {
  return apiClient.post<RegisterUserRequest, AuthUser>('/Auth/register', data);
};
