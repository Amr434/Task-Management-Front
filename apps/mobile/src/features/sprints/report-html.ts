import { fromDayKey, dayKeyOf } from '@task/core/features/sprints/dates';
import { plainDescription, reportOrder } from '@task/core/features/sprints/report';
import { TaskItem, TaskStatus, priorityMeta, toPriority, userDisplayName } from '@task/core/features/tasks/types';

/**
 * The sprint report as an HTML page for expo-print, which renders it with the
 * phone's own web engine: Arabic shaping and right-to-left text come out
 * right, cell by cell (dir="auto"). Same content as the web PDF: a status
 * summary, then name, assignee, status, priority, due date and description.
 */

export interface ReportStatus {
  label: string;
  color: string;
}

export interface ReportHtmlInput {
  projectName: string;
  from: string; // day key
  to: string;
  sprintName?: string;
  generatedBy?: string;
  tasks: TaskItem[];
  statusOf: (task: TaskItem) => ReportStatus;
  // Android takes page margins from CSS; iOS ignores them and takes
  // printToFileAsync's margins option instead (so it gets none here).
  cssPageMargins: boolean;
}

// A4 landscape at 72 points per inch, the unit expo-print uses.
export const REPORT_PAGE = { width: 842, height: 595 };

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const longDate = (key: string) =>
  fromDayKey(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function buildReportHtml(input: ReportHtmlInput): string {
  const tasks = reportOrder(input.tasks);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const counts = new Map<string, { status: ReportStatus; n: number }>();
  let overdue = 0;
  for (const task of tasks) {
    const status = input.statusOf(task);
    const entry = counts.get(status.label) ?? { status, n: 0 };
    entry.n += 1;
    counts.set(status.label, entry);
    const key = dayKeyOf(task.dueDate);
    if (key && fromDayKey(key) < today && task.status !== TaskStatus.Complete) overdue += 1;
  }

  const chip = (label: string, color: string) =>
    `<span class="chip"><i style="background:${color}"></i>${esc(label)}</span>`;
  const chips = [
    chip(`${tasks.length} task${tasks.length === 1 ? '' : 's'}`, '#7b68ee'),
    ...[...counts.values()].map(({ status, n }) => chip(`${n} ${status.label}`, status.color)),
    ...(overdue ? [chip(`${overdue} overdue`, '#e2445c')] : []),
  ].join('');

  const rows = tasks.map((task) => {
    const status = input.statusOf(task);
    const prio = priorityMeta(toPriority(task.priority));
    const key = dayKeyOf(task.dueDate);
    const late = key !== null && fromDayKey(key) < today && task.status !== TaskStatus.Complete;
    const people = (task.assignees ?? []).map(userDisplayName).join(', ') || 'Unassigned';
    const desc = plainDescription(task.description) || '-';
    return `<tr>
      <td class="num">#${task.id}</td>
      <td class="name" dir="auto">${esc(task.title)}</td>
      <td dir="auto">${esc(people)}</td>
      <td class="nowrap" dir="auto"><i class="dot" style="background:${status.color}"></i>${esc(status.label)}</td>
      <td class="nowrap" style="color:${prio.color}">${esc(prio.label)}</td>
      <td class="nowrap${late ? ' late' : ''}">${key ? longDate(key) : '-'}</td>
      <td class="desc" dir="auto">${esc(desc)}</td>
    </tr>`;
  }).join('');

  const now = new Date();
  const stamp = `Generated ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} ${now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
  const title = input.sprintName ? `Sprint report: ${input.sprintName}` : 'Task report';

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  @page { size: A4 landscape; margin: ${input.cssPageMargins ? '12mm' : '0'}; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 9pt/1.4 -apple-system, "Segoe UI", Roboto, "Noto Sans Arabic", "Geeza Pro", sans-serif; color: #1f2329; }
  .bar { height: 4px; background: #7b68ee; border-radius: 2px; margin-bottom: 10px; }
  header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
  h1 { font-size: 17pt; margin: 0 0 2px; }
  .muted { color: #606873; }
  .chips { margin: 10px 0 12px; }
  .chip { display: inline-block; border: 1px solid #e2e5ea; border-radius: 6px; padding: 3px 8px; margin: 0 6px 4px 0; }
  .chip i, .dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 5px; vertical-align: middle; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  thead { display: table-header-group; }
  th { background: #f2f0ff; color: #606873; font-size: 7.5pt; text-transform: uppercase; text-align: start; padding: 6px; }
  td { padding: 6px; vertical-align: top; text-align: start; border-bottom: 1px solid #e2e5ea; word-wrap: break-word; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  tbody tr:nth-child(even) td { background: #f8f8fb; }
  .num { color: #606873; width: 6%; }
  .name { font-weight: 700; }
  .nowrap { white-space: nowrap; }
  .late { color: #e2445c; }
  .desc { color: #606873; white-space: pre-line; }
  .empty { padding: 14px 6px; color: #606873; font-style: italic; }
</style></head>
<body>
  <div class="bar"></div>
  <header>
    <div>
      <h1 dir="auto">${esc(title)}</h1>
      <div class="muted" dir="auto">${esc(input.projectName)}</div>
      <div class="muted">Due between ${longDate(input.from)} and ${longDate(input.to)}</div>
    </div>
    <div class="muted" dir="auto">${esc(input.generatedBy ? `${stamp} by ${input.generatedBy}` : stamp)}</div>
  </header>
  <div class="chips">${chips}</div>
  <table>
    <colgroup><col style="width:6%"><col style="width:20%"><col style="width:13%"><col style="width:10%"><col style="width:8%"><col style="width:10%"><col></colgroup>
    <thead><tr><th>#</th><th>Task</th><th>Assignee</th><th>Status</th><th>Priority</th><th>Due date</th><th>Description</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7" class="empty">No tasks are due in this range.</td></tr>'}</tbody>
  </table>
</body></html>`;
}

export const reportFileName = (projectName: string, from: string, to: string) => {
  const safe = projectName.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-') || 'project';
  return `${safe}-report-${from}-to-${to}`;
};
