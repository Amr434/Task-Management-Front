import apiClient from '../../services/apiClient';
import { SaveSprintDTO, Sprint } from './types';

export const getProjectSprints = async (projectId: number): Promise<Sprint[]> =>
  apiClient.get<never, Sprint[]>(`/Projects/${projectId}/sprints`);

export const createSprint = async (projectId: number, data: SaveSprintDTO): Promise<Sprint> =>
  apiClient.post<SaveSprintDTO, Sprint>(`/Projects/${projectId}/sprints`, data);

export const updateSprint = async (projectId: number, sprintId: number, data: SaveSprintDTO): Promise<Sprint> =>
  apiClient.put<SaveSprintDTO, Sprint>(`/Projects/${projectId}/sprints/${sprintId}`, data);

export const deleteSprint = async (projectId: number, sprintId: number): Promise<void> => {
  await apiClient.delete(`/Projects/${projectId}/sprints/${sprintId}`);
};

// Its own endpoint, not part of PUT /Tasks/{id}: null takes the task out of its sprint.
export const setTaskSprint = async (taskId: number, sprintId: number | null): Promise<{ taskId: number; sprintId: number | null }> =>
  apiClient.put<{ sprintId: number | null }, { taskId: number; sprintId: number | null }>(`/Tasks/${taskId}/sprint`, { sprintId });
