"use client";

import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { usersApi } from '@task/core/features/users/api';
import { ManagedUser, UserDeletionPreview } from '@task/core/features/users/types';
import { deletionPreviewLines, userFullName } from '@task/core/features/users/management';
import { useI18n } from '@/contexts/I18nContext';

interface DeleteUserDialogProps {
  user: ManagedUser;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

// Confirmation before permanently deleting a user. It first asks the API what
// the delete would do and, if tasks in their Personal List (subtasks included)
// would be lost, shows that as a warning above the usual explanation.
export const DeleteUserDialog: React.FC<DeleteUserDialogProps> = ({ user, busy, onConfirm, onClose }) => {
  const { t } = useI18n();
  const name = userFullName(user);
  const [preview, setPreview] = useState<UserDeletionPreview | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    usersApi
      .getDeletionPreview(user.id)
      .then((p) => { if (!cancelled) setPreview(p); })
      .catch(() => { if (!cancelled) setPreviewFailed(true); });
    return () => { cancelled = true; };
  }, [user.id]);

  const checking = !preview && !previewFailed;
  const lines = preview ? deletionPreviewLines(preview, t) : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-content confirm-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <AlertTriangle size={18} className="confirm-danger-icon" />
            {t.deleteUserTitle.replace('{name}', name)}
          </h2>
          <button className="close-btn" onClick={onClose}><X size={20} /></button>
        </div>

        {checking && <p className="users-hint delete-user-checking">{t.deleteUserChecking.replace('{name}', name)}</p>}
        {previewFailed && <p className="users-hint delete-user-checking">{t.deleteUserPreviewFailed}</p>}

        {lines?.danger && (
          <div className="delete-user-warning" role="alert">
            <AlertTriangle size={16} />
            <span>{lines.danger}</span>
          </div>
        )}
        {lines && lines.info.length > 0 && (
          <ul className="delete-user-info">
            {lines.info.map((line) => <li key={line}>{line}</li>)}
          </ul>
        )}

        <p className="confirm-message">{t.deleteUserConfirm.replaceAll('{name}', name)}</p>

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            {t.cancel}
          </button>
          {/* Waits for the check, so nobody confirms before seeing the warning. */}
          <button type="button" className="btn-danger" onClick={onConfirm} disabled={busy || checking}>
            {busy ? `${t.deleteUserButton}...` : t.deleteUserButton}
          </button>
        </div>
      </div>
    </div>
  );
};
