"use client";
import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '@/contexts/I18nContext';
import { createSpace, updateSpace } from '@task/core/features/spaces/api';
import { Space } from '@task/core/features/spaces/types';
import { SPACE_ICONS, SPACE_COLORS } from '@/features/spaces/icons';

interface CreateSpaceModalProps {
  onClose: () => void;
  onSuccess: (space: Space) => void;
  /** When provided, the modal edits this space instead of creating a new one. */
  space?: Space;
}

// Name and description only. The icon and colour aren't chosen here: a new
// space gets the defaults, and editing keeps whatever the space already has.
export const CreateSpaceModal: React.FC<CreateSpaceModalProps> = ({ onClose, onSuccess, space }) => {
  const { t } = useI18n();
  const isEdit = !!space;
  const [name, setName] = useState(space?.name ?? '');
  const [description, setDescription] = useState(space?.description ?? '');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsLoading(true);
    setError(null);

    try {
      const payload = {
        name,
        description,
        color: space?.color ?? SPACE_COLORS[0],
        icon: space?.icon ?? SPACE_ICONS[0],
      };
      const savedSpace = isEdit
        ? await updateSpace(space.id, payload)
        : await createSpace(payload);
      onSuccess(savedSpace);
    } catch (err) {
      setError((err instanceof Error && err.message) || (isEdit ? 'Failed to update space' : 'Failed to create space'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{isEdit ? t.editSpace : t.createSpace}</h2>
          <button className="close-btn" onClick={onClose}><X size={20} /></button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          {error && <div className="error-message">{error}</div>}

          <div className="form-group">
            <label htmlFor="name">{t.spaceName}</label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.spaceNamePlaceholder}
              autoFocus
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="description">{t.descriptionOptional}</label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.spaceAbout}
              rows={2}
            />
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              {t.cancel}
            </button>
            <button type="submit" className="btn-primary" disabled={isLoading || !name.trim()}>
              {isLoading ? `${t.saving}...` : isEdit ? t.save : t.createSpace}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
