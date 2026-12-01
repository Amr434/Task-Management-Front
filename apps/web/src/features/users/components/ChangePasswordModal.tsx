"use client";

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAuthStore } from '@task/core/features/auth/store/useAuthStore';
import {
  changePassword,
  changePasswordWithCode,
  sendPasswordChangeCode,
} from '@task/core/features/auth/api';
import { PasswordChangeCodeSent } from '@task/core/features/auth/types';
import { useI18n } from '@/contexts/I18nContext';

type Method = 'current' | 'code';

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

// Lets the signed-in user change their password, either with their current
// password or, if they don't remember it, with a 6-digit code emailed to them.
export const ChangePasswordModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);

  const [method, setMethod] = useState<Method>('current');
  const [currentPassword, setCurrentPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const [sent, setSent] = useState<PasswordChangeCodeSent | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // Counts down until another code may be requested.
  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  const switchTo = (next: Method) => {
    setMethod(next);
    setError(null);
  };

  const sendCode = async () => {
    setSending(true);
    setError(null);
    try {
      const result = await sendPasswordChangeCode();
      setSent(result);
      setResendIn(result.resendAfterSeconds);
      setCode('');
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSending(false);
    }
  };

  const codeDigits = code.replace(/\D/g, '');
  const passwordsOk = newPassword.length >= 8 && newPassword === confirm;
  const canSubmit =
    !saving &&
    passwordsOk &&
    (method === 'current' ? currentPassword.length > 0 : sent !== null && codeDigits.length === 6);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setError(t.passwordMin8);
      return;
    }
    if (newPassword !== confirm) {
      setError(t.passwordsDontMatch);
      return;
    }
    if (!canSubmit) return;
    setSaving(true);
    setError(null);
    try {
      if (method === 'current') {
        await changePassword({ currentPassword, newPassword });
      } else {
        await changePasswordWithCode({ code: codeDigits, newPassword });
      }
      setDone(true);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSaving(false);
    }
  };

  const email = user?.email ?? '';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{t.changePasswordTitle}</h2>
          <button className="close-btn" onClick={onClose}><X size={20} /></button>
        </div>

        {done ? (
          <div className="modal-form">
            <div className="login-success">{t.passwordChangedDone}</div>
            <div className="modal-actions">
              <button type="button" className="btn-primary" onClick={onClose}>{t.done}</button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="modal-form">
            <div className="password-method-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={method === 'current'}
                className={method === 'current' ? 'active' : ''} onClick={() => switchTo('current')}>
                {t.useCurrentPassword}
              </button>
              <button type="button" role="tab" aria-selected={method === 'code'}
                className={method === 'code' ? 'active' : ''} onClick={() => switchTo('code')}>
                {t.useEmailCode}
              </button>
            </div>

            {error && <div className="error-message">{error}</div>}

            {method === 'current' ? (
              <div className="form-group">
                <label htmlFor="cp-current">{t.currentPassword}</label>
                <input id="cp-current" type="password" autoComplete="current-password" autoFocus
                  value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
                <button type="button" className="link-button users-hint" onClick={() => switchTo('code')}>
                  {t.forgotCurrentPassword}
                </button>
              </div>
            ) : (
              <div className="form-group">
                {sent ? (
                  <>
                    <div className="login-success">
                      {t.codeSentTo.replace('{email}', sent.email).replace('{minutes}', String(sent.expiresInMinutes))}
                    </div>
                    <label htmlFor="cp-code">{t.verificationCode}</label>
                    <input id="cp-code" className="otp-input" inputMode="numeric" autoComplete="one-time-code"
                      maxLength={6} placeholder="000000" autoFocus
                      value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                    <button type="button" className="link-button users-hint" disabled={resendIn > 0 || sending} onClick={sendCode}>
                      {resendIn > 0 ? t.resendCodeIn.replace('{seconds}', String(resendIn)) : t.resendCode}
                    </button>
                  </>
                ) : (
                  <>
                    <p className="users-hint" style={{ marginTop: 0 }}>{t.emailCodeIntro.replace('{email}', email)}</p>
                    <button type="button" className="btn-secondary" disabled={sending} onClick={sendCode}>
                      {sending ? t.sendingCode : t.sendCode}
                    </button>
                  </>
                )}
              </div>
            )}

            {(method === 'current' || sent) && (
              <>
                <div className="form-group">
                  <label htmlFor="cp-new">{t.newPassword}</label>
                  <input id="cp-new" type="password" autoComplete="new-password" placeholder={t.atLeast8}
                    value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                </div>
                <div className="form-group">
                  <label htmlFor="cp-confirm">{t.confirmNewPassword}</label>
                  <input id="cp-confirm" type="password" autoComplete="new-password" placeholder={t.repeatNewPassword}
                    value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                </div>
              </>
            )}

            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>{t.cancel}</button>
              <button type="submit" className="btn-primary" disabled={!canSubmit}>
                {saving ? t.saving : t.changePasswordTitle}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
