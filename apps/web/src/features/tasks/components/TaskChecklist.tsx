"use client";

import React, { useState } from 'react';
import { Check, GripVertical, Plus, Trash2 } from 'lucide-react';
import { ChecklistItem, userDisplayName } from '@task/core/features/tasks/types';
import { ChecklistProgress, useChecklist } from '@task/core/features/tasks/hooks/useChecklist';
import { useI18n } from '@/contexts/I18nContext';
import { toast } from '@/components/ui/Toast';

interface TaskChecklistProps {
  taskId: number;
  // After each saved change: refresh the history and the task's "2/5" badge.
  onSaved?: (progress: ChecklistProgress) => void;
}

// The checklist section of the task detail sidebar: tick, add, rename (click the
// text), delete (hover) and drag to reorder. Give it key={taskId}.
export const TaskChecklist: React.FC<TaskChecklistProps> = ({ taskId, onSaved }) => {
  const { t } = useI18n();
  const { items, isLoading, error, progress, add, toggle, rename, remove, move } = useChecklist(taskId, {
    onSaved,
    onError: (message) => toast.error(message),
  });

  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [hideDone, setHideDone] = useState(false);
  const [dragId, setDragId] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  const visible = hideDone ? items.filter((i) => !i.isDone) : items;
  const percent = progress.total === 0 ? 0 : Math.round((progress.done / progress.total) * 100);

  const submitDraft = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    await add(text); // the input stays open for the next item
  };

  const startEdit = (item: ChecklistItem) => {
    setEditingId(item.id);
    setEditDraft(item.text);
  };

  const commitEdit = (item: ChecklistItem) => {
    setEditingId(null);
    void rename(item, editDraft);
  };

  const handleDrop = (overItem: ChecklistItem) => {
    if (dragId !== null && dragId !== overItem.id) {
      // Positions are in the full list, even when completed items are hidden.
      void move(dragId, items.findIndex((i) => i.id === overItem.id));
    }
    setDragId(null);
    setDropIndex(null);
  };

  if (isLoading && items.length === 0) return null;

  return (
    <div className="tds-checklist-section">
      <div className="tds-checklist-header">
        <h3>
          {t.checklist}
          {progress.total > 0 && <span className="tds-checklist-count">{progress.done}/{progress.total}</span>}
        </h3>
        {progress.done > 0 && (
          <button type="button" className="tds-checklist-link" onClick={() => setHideDone((v) => !v)}>
            {hideDone ? t.showCompletedItems.replace('{count}', String(progress.done)) : t.hideCompletedItems}
          </button>
        )}
      </div>

      {error && <div className="error-message">{error}</div>}

      {progress.total > 0 && (
        <div
          className="tds-checklist-bar"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={t.checklistProgress.replace('{done}', String(progress.done)).replace('{total}', String(progress.total))}
        >
          <div className={`tds-checklist-bar-fill ${percent === 100 ? 'complete' : ''}`} style={{ width: `${percent}%` }} />
        </div>
      )}

      <ul className="tds-checklist-list">
        {visible.map((item, index) => (
          <li
            key={item.id}
            className={`tds-checklist-item ${item.isDone ? 'done' : ''} ${dragId === item.id ? 'dragging' : ''} ${dropIndex === index && dragId !== item.id ? 'drop-target' : ''}`}
            draggable={editingId !== item.id}
            onDragStart={(e) => {
              setDragId(item.id);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/checklist-item', String(item.id));
            }}
            onDragOver={(e) => {
              if (dragId === null) return;
              e.preventDefault();
              setDropIndex(index);
            }}
            onDragLeave={() => setDropIndex((d) => (d === index ? null : d))}
            onDrop={(e) => {
              e.preventDefault();
              handleDrop(item);
            }}
            onDragEnd={() => {
              setDragId(null);
              setDropIndex(null);
            }}
          >
            <span className="tds-checklist-grip" aria-hidden><GripVertical size={14} /></span>

            <button
              type="button"
              role="checkbox"
              aria-checked={item.isDone}
              className={`tds-checklist-box ${item.isDone ? 'checked' : ''}`}
              title={item.isDone && item.completedBy ? t.checkedBy.replace('{name}', userDisplayName(item.completedBy)) : undefined}
              onClick={() => void toggle(item)}
            >
              {item.isDone && <Check size={12} strokeWidth={3} />}
            </button>

            {editingId === item.id ? (
              <input
                className="tds-checklist-input"
                value={editDraft}
                autoFocus
                maxLength={500}
                onChange={(e) => setEditDraft(e.target.value)}
                onBlur={() => commitEdit(item)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitEdit(item);
                  if (e.key === 'Escape') setEditingId(null);
                }}
              />
            ) : (
              <span className="tds-checklist-text" onClick={() => startEdit(item)}>{item.text}</span>
            )}

            <button
              type="button"
              className="tds-checklist-delete"
              title={t.deleteChecklistItem}
              aria-label={t.deleteChecklistItem}
              onClick={() => void remove(item)}
            >
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>

      {adding ? (
        <div className="tds-checklist-add-row">
          <input
            className="tds-checklist-input"
            value={draft}
            autoFocus
            maxLength={500}
            placeholder={t.addChecklistItem}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submitDraft();
              if (e.key === 'Escape') {
                setDraft('');
                setAdding(false);
              }
            }}
            onBlur={() => {
              if (!draft.trim()) setAdding(false);
            }}
          />
          <span className="users-hint">{t.addChecklistItemHint}</span>
        </div>
      ) : (
        <button type="button" className="tds-checklist-add" onClick={() => setAdding(true)}>
          <Plus size={14} /> {t.addChecklistItem}
        </button>
      )}
    </div>
  );
};
