// Day-level date helpers. Sprints and the report work in whole calendar days
// in the viewer's own time zone, so a task due "Dec 3" belongs to Dec 3 even
// though its due date is stored as an instant in UTC.

const pad = (n: number) => String(n).padStart(2, '0');

// "YYYY-MM-DD" for a Date, in local time.
export const toDayKey = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// The local day an ISO instant falls on ("2026-12-02T22:00:00Z" in Cairo -> "2026-12-03").
export const dayKeyOf = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : toDayKey(d);
};

// A sprint date from the API ("2026-12-01T00:00:00") as its day key, with no
// time-zone shift: these are calendar days, not instants.
export const sprintDay = (value: string): string => value.slice(0, 10);

// A day key as a local Date at midnight.
export const fromDayKey = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

export const isDayInRange = (key: string, from: string, to: string): boolean => key >= from && key <= to;
