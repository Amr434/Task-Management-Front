import { fromDayKey, sprintDay } from './dates';

const short: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
const withYear: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };

// "Dec 1 – Dec 14", with the year only when the range leaves the current year.
export const formatDayRange = (start: string, end: string): string => {
  const a = fromDayKey(sprintDay(start));
  const b = fromDayKey(sprintDay(end));
  const thisYear = new Date().getFullYear();
  const opts = a.getFullYear() === thisYear && b.getFullYear() === thisYear ? short : withYear;
  return `${a.toLocaleDateString(undefined, opts)} – ${b.toLocaleDateString(undefined, opts)}`;
};

// "Dec 1, 2026"
export const formatDay = (key: string): string => fromDayKey(key).toLocaleDateString(undefined, withYear);
