"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { X, FileDown } from 'lucide-react';
import { Project } from '@task/core/features/projects/types';
import { TaskItem, TaskStatus } from '@task/core/features/tasks/types';
import { useSprintStore, currentSprint, NO_SPRINTS } from '@task/core/features/sprints/store';
import { dayKeyOf, fromDayKey, isDayInRange, sprintDay, toDayKey } from '@task/core/features/sprints/dates';
import { useSpaceStore } from '@task/core/store/useSpaceStore';
import { useAuthStore } from '@task/core/features/auth/store/useAuthStore';
import { useFilteredTasks } from '@task/core/features/tasks/hooks/useFilteredTasks';
import { useI18n } from '@/contexts/I18nContext';
import { toast, errorMessage } from '@/components/ui/Toast';
import { ReportStatus } from './buildTaskReport';

interface ReportDialogProps {
  project: Project;
  spaceName?: string;
  tasks: TaskItem[];
  onClose: () => void;
}

// Built-in statuses keep English names: the PDF font covers Latin text only.
const BUILT_IN: Record<number, ReportStatus> = {
  [TaskStatus.ToDo]: { label: 'To Do', color: '#87909e' },
  [TaskStatus.InProgress]: { label: 'In Progress', color: '#2684ff' },
  [TaskStatus.Complete]: { label: 'Complete', color: '#00c875' },
};

const weekRange = () => {
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { from: toDayKey(monday), to: toDayKey(sunday) };
};

const monthRange = () => {
  const now = new Date();
  return {
    from: toDayKey(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: toDayKey(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
};

// "Generate PDF": pick a date range (or a sprint's dates), see how many tasks
// are due in it, and download the report.
export const ReportDialog: React.FC<ReportDialogProps> = ({ project, spaceName, tasks, onClose }) => {
  const { t } = useI18n();
  const sprints = useSprintStore((s) => s.byProjectId[project.id]) ?? NO_SPRINTS;
  const filterAssigneeIds = useSpaceStore((s) => s.filterAssigneeIds);
  const filterSprintId = useSpaceStore((s) => s.filterSprintId);
  const user = useAuthStore((s) => s.user);
  const filtered = useFilteredTasks(tasks);

  const hasActiveFilters = filterAssigneeIds.length > 0 || filterSprintId !== null;

  // Start from the running sprint (or the filtered one), else this week.
  const initial = useMemo(() => {
    const pinned = typeof filterSprintId === 'number' ? sprints.find((s) => s.id === filterSprintId) : null;
    const sprint = pinned ?? currentSprint(sprints);
    return sprint
      ? { from: sprintDay(sprint.startDate), to: sprintDay(sprint.endDate), sprintId: sprint.id as number | null }
      : { ...weekRange(), sprintId: null as number | null };
    // Only on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [sprintId, setSprintId] = useState<number | null>(initial.sprintId);
  const [useFilters, setUseFilters] = useState(hasActiveFilters);
  const [building, setBuilding] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !building) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [building, onClose]);

  // A sprint stays "picked" only while its dates are the ones in the range.
  const sprint = sprints.find((s) => s.id === sprintId) ?? null;
  const sprintMatches = sprint !== null && sprintDay(sprint.startDate) === from && sprintDay(sprint.endDate) === to;

  const rangeValid = !!from && !!to && from <= to;
  const source = useFilters ? filtered : tasks;
  const inRange = useMemo(
    () => (rangeValid ? source.filter((task) => {
      const key = dayKeyOf(task.dueDate);
      return key !== null && isDayInRange(key, from, to);
    }) : []),
    [source, from, to, rangeValid],
  );

  const statusOf = (task: TaskItem): ReportStatus => {
    const builtIn = BUILT_IN[task.status];
    if (builtIn) return builtIn;
    const custom = project.statuses?.find((c) => c.id === task.status);
    return custom ? { label: custom.name, color: custom.color } : BUILT_IN[TaskStatus.ToDo];
  };

  const pickSprint = (value: string) => {
    const id = value ? Number(value) : null;
    setSprintId(id);
    const s = sprints.find((x) => x.id === id);
    if (s) {
      setFrom(sprintDay(s.startDate));
      setTo(sprintDay(s.endDate));
    }
  };

  const preset = (range: { from: string; to: string }) => {
    setSprintId(null);
    setFrom(range.from);
    setTo(range.to);
  };

  const download = async () => {
    if (!rangeValid) return;
    setBuilding(true);
    try {
      // Loaded on demand: jsPDF is large and only this dialog needs it.
      const { buildTaskReportPdf, reportFileName, hasArabic } = await import('./buildTaskReport');
      const generatedBy = user ? `${user.firstName} ${user.lastName}`.trim() || user.email : undefined;
      const texts = [
        project.name, spaceName, sprintMatches ? sprint!.name : undefined, generatedBy,
        ...inRange.flatMap((task) => [
          task.title, task.description, statusOf(task).label,
          ...(task.assignees ?? []).map((a) => `${a.firstName} ${a.lastName}`),
        ]),
      ];
      // Arabic needs an embedded font; Latin-only reports stay small.
      const fonts = texts.some(hasArabic)
        ? await (await import('./reportFonts')).loadArabicReportFonts()
        : undefined;
      const pdf = buildTaskReportPdf({
        projectName: project.name,
        spaceName,
        from,
        to,
        sprintName: sprintMatches ? sprint!.name : undefined,
        generatedBy,
        tasks: inRange,
        statusOf,
        fonts,
      });
      pdf.save(reportFileName(project.name, from, to));
      toast.success(t.reportReady);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err, t.reportFailed));
    } finally {
      setBuilding(false);
    }
  };

  const fmt = (key: string) => fromDayKey(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <div className="modal-backdrop" onClick={() => { if (!building) onClose(); }}>
      <div className="modal-content report-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t.reportDialogTitle}>
        <div className="modal-header">
          <h2><FileDown size={18} /> {t.reportDialogTitle}</h2>
          <button className="close-btn" onClick={onClose} aria-label={t.close} disabled={building}><X size={20} /></button>
        </div>

        <p className="report-hint">{t.reportBasisHint}</p>

        <div className="report-presets">
          {sprints.length > 0 && (
            <select
              className="report-sprint-select"
              aria-label={t.reportUseSprint}
              value={sprintMatches ? String(sprintId) : ''}
              onChange={(e) => pickSprint(e.target.value)}
            >
              <option value="">{t.reportUseSprint}</option>
              {sprints.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          <button type="button" className="icon-text-btn" onClick={() => preset(weekRange())}>{t.reportThisWeek}</button>
          <button type="button" className="icon-text-btn" onClick={() => preset(monthRange())}>{t.reportThisMonth}</button>
        </div>

        <div className="report-range">
          <label className="sprint-field">
            <span>{t.reportFrom}</span>
            <input type="date" className="sprint-input" value={from} max={to || undefined}
              onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="sprint-field">
            <span>{t.reportTo}</span>
            <input type="date" className="sprint-input" value={to} min={from || undefined}
              onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>

        {hasActiveFilters && (
          <label className="report-check">
            <input type="checkbox" checked={useFilters} onChange={(e) => setUseFilters(e.target.checked)} />
            <span>{t.reportApplyFilters}</span>
          </label>
        )}

        <div className={`report-summary ${rangeValid && inRange.length === 0 ? 'empty' : ''}`} aria-live="polite">
          {!rangeValid ? t.reportRangeInvalid
            : inRange.length === 0 ? t.reportNoTasks
              : <>
                  <strong>{t.reportMatching.replace('{n}', String(inRange.length))}</strong>
                  <span className="report-summary-range">{fmt(from)} – {fmt(to)}</span>
                </>}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={building}>{t.cancel}</button>
          <button type="button" className="btn-primary" onClick={() => void download()} disabled={building || !rangeValid}>
            {building ? t.reportBuilding : t.reportDownload}
          </button>
        </div>
      </div>
    </div>
  );
};
