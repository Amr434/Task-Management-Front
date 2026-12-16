"use client";

import React, { useMemo, useState } from 'react';
import { X, Pencil, Trash2, Plus } from 'lucide-react';
import { currentSprint, NO_SPRINTS, useSprintStore } from '@task/core/features/sprints/store';
import { sprintDay } from '@task/core/features/sprints/dates';
import { nextSprintDraft, sprintDraftProblem, SprintDraft } from '@task/core/features/sprints/plan';
import { Sprint } from '@task/core/features/sprints/types';
import { TaskItem } from '@task/core/features/tasks/types';
import { useSpaceStore } from '@task/core/store/useSpaceStore';
import { useI18n } from '@/contexts/I18nContext';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { toast, errorMessage } from '@/components/ui/Toast';
import { formatDayRange } from '@task/core/features/sprints/format';

interface SprintManagerModalProps {
  projectId: number;
  tasks: TaskItem[];
  onClose: () => void;
}

type Draft = SprintDraft;

const nextDraft = (sprints: Sprint[]): Draft => nextSprintDraft(sprints);

const validate = (d: Draft, t: { sprintNameRequired: string; sprintDatesInvalid: string }): string | null => {
  const problem = sprintDraftProblem(d);
  return problem === 'name' ? t.sprintNameRequired : problem === 'dates' ? t.sprintDatesInvalid : null;
};

// Create, rename, re-date and delete a project's sprints.
export const SprintManagerModal: React.FC<SprintManagerModalProps> = ({ projectId, tasks, onClose }) => {
  const { t } = useI18n();
  const sprints = useSprintStore((s) => s.byProjectId[projectId]) ?? NO_SPRINTS;
  const { add, update, remove } = useSprintStore.getState();
  const updateTaskLocally = useSpaceStore((s) => s.updateTaskLocally);

  const [draft, setDraft] = useState<Draft>(() => nextDraft(sprints));
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>({ name: '', startDate: '', endDate: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Sprint | null>(null);
  const [deleting, setDeleting] = useState(false);

  const running = useMemo(() => currentSprint(sprints), [sprints]);
  const countFor = (id: number) => tasks.filter((task) => task.sprintId === id).length;

  const submitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validate(draft, t);
    if (problem) { setError(problem); return; }
    setSaving(true);
    setError(null);
    try {
      const created = await add(projectId, { name: draft.name.trim(), startDate: draft.startDate, endDate: draft.endDate });
      setDraft(nextDraft([...sprints, created]));
    } catch (err) {
      setError(errorMessage(err, t.sprintSaveFailed));
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (s: Sprint) => {
    setEditingId(s.id);
    setEditDraft({ name: s.name, startDate: sprintDay(s.startDate), endDate: sprintDay(s.endDate) });
    setError(null);
  };

  const saveEdit = async () => {
    if (editingId === null) return;
    const problem = validate(editDraft, t);
    if (problem) { setError(problem); return; }
    setSaving(true);
    setError(null);
    try {
      await update(projectId, editingId, { name: editDraft.name.trim(), startDate: editDraft.startDate, endDate: editDraft.endDate });
      setEditingId(null);
    } catch (err) {
      setError(errorMessage(err, t.sprintSaveFailed));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await remove(projectId, toDelete.id);
      // The server took its tasks out of the sprint; mirror that here.
      for (const task of tasks) {
        if (task.sprintId === toDelete.id) updateTaskLocally(task.id, { sprintId: null });
      }
      setToDelete(null);
    } catch (err) {
      toast.error(errorMessage(err, t.sprintSaveFailed));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-content sprint-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t.sprintsTitle}>
        <div className="modal-header">
          <h2>{t.sprintsTitle}</h2>
          <button className="close-btn" onClick={onClose} aria-label={t.close}><X size={20} /></button>
        </div>

        {error && <div className="error-message">{error}</div>}

        <ul className="sprint-list">
          {sprints.length === 0 && <li className="sprint-empty">{t.noSprintsYet}</li>}
          {sprints.map((s) =>
            editingId === s.id ? (
              <li key={s.id} className="sprint-row editing">
                <input
                  className="sprint-input name"
                  value={editDraft.name}
                  maxLength={80}
                  autoFocus
                  aria-label={t.sprintName}
                  onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') void saveEdit(); if (e.key === 'Escape') setEditingId(null); }}
                />
                <input type="date" className="sprint-input" aria-label={t.sprintStart} value={editDraft.startDate}
                  onChange={(e) => setEditDraft({ ...editDraft, startDate: e.target.value })} />
                <input type="date" className="sprint-input" aria-label={t.sprintEnd} value={editDraft.endDate}
                  onChange={(e) => setEditDraft({ ...editDraft, endDate: e.target.value })} />
                <div className="sprint-row-actions">
                  <button type="button" className="btn-secondary" onClick={() => setEditingId(null)} disabled={saving}>{t.cancel}</button>
                  <button type="button" className="btn-primary" onClick={() => void saveEdit()} disabled={saving}>{t.saveSprint}</button>
                </div>
              </li>
            ) : (
              <li key={s.id} className="sprint-row">
                <div className="sprint-row-text">
                  <span className="sprint-option-name">
                    {s.name}
                    {running?.id === s.id && <span className="sprint-current-pill">{t.currentSprint}</span>}
                  </span>
                  <span className="sprint-option-meta">
                    {formatDayRange(s.startDate, s.endDate)} · {t.sprintTaskCount.replace('{n}', String(countFor(s.id)))}
                  </span>
                </div>
                <div className="sprint-row-actions">
                  <button type="button" className="row-action-btn" title={t.editSprint} aria-label={t.editSprint} onClick={() => startEdit(s)}>
                    <Pencil size={14} />
                  </button>
                  <button type="button" className="row-action-btn danger" title={t.deleteSprint} aria-label={t.deleteSprint} onClick={() => setToDelete(s)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
            ),
          )}
        </ul>

        <form className="sprint-add" onSubmit={submitNew}>
          <div className="sprint-add-title">{t.addSprint}</div>
          <div className="sprint-add-fields">
            <label className="sprint-field grow">
              <span>{t.sprintName}</span>
              <input className="sprint-input" value={draft.name} maxLength={80} placeholder={t.sprintNamePlaceholder}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </label>
            <label className="sprint-field">
              <span>{t.sprintStart}</span>
              <input type="date" className="sprint-input" value={draft.startDate}
                onChange={(e) => setDraft({ ...draft, startDate: e.target.value })} />
            </label>
            <label className="sprint-field">
              <span>{t.sprintEnd}</span>
              <input type="date" className="sprint-input" value={draft.endDate}
                onChange={(e) => setDraft({ ...draft, endDate: e.target.value })} />
            </label>
            <button type="submit" className="btn-primary sprint-add-btn" disabled={saving}>
              <Plus size={14} /> {t.addSprint}
            </button>
          </div>
        </form>
      </div>
    </div>

      {toDelete && (
        <ConfirmDialog
          danger
          title={t.deleteSprint}
          message={t.confirmDeleteSprint.replace('{name}', toDelete.name)}
          confirmLabel={t.deleteSprint}
          loading={deleting}
          onConfirm={() => void confirmDelete()}
          onClose={() => { if (!deleting) setToDelete(null); }}
        />
      )}
    </>
  );
};
