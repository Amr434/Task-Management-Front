// A time box within one project. Dates are calendar days ("2026-12-01"),
// both inclusive.
export interface Sprint {
  id: number;
  projectId: number;
  name: string;
  startDate: string;
  endDate: string;
}

export interface SaveSprintDTO {
  name: string;
  startDate: string;
  endDate: string;
}

// The sprint filter: a sprint id, 'none' (tasks in no sprint) or null (any).
export type SprintFilter = number | 'none' | null;
