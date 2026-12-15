"use client";

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

/**
 * App-wide toasts, used instead of the browser's alert(). Call `toast.error(...)`
 * (or success/info) from anywhere — components, handlers, plain modules — and the
 * <Toaster /> mounted once in the root layout shows it in the corner.
 */

type ToastKind = 'error' | 'success' | 'info';

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

const DURATION_MS = 4500;
const MAX_VISIBLE = 4;

let nextId = 1;
let items: ToastItem[] = [];
const listeners = new Set<(items: ToastItem[]) => void>();

const emit = () => listeners.forEach((l) => l(items));

const dismiss = (id: number) => {
  items = items.filter((t) => t.id !== id);
  emit();
};

const show = (kind: ToastKind, message: string) => {
  const text = message?.trim();
  if (!text) return;
  // The same message twice in a row (e.g. a double click) shows once.
  if (items.some((t) => t.kind === kind && t.message === text)) return;
  const id = nextId++;
  items = [...items, { id, kind, message: text }].slice(-MAX_VISIBLE);
  emit();
  setTimeout(() => dismiss(id), DURATION_MS);
};

/** The message of a thrown value, or `fallback` when it has none. */
export const errorMessage = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

export const toast = {
  error: (message: string) => show('error', message),
  success: (message: string) => show('success', message),
  info: (message: string) => show('info', message),
  dismiss,
};

const ICONS: Record<ToastKind, React.ReactNode> = {
  error: <AlertCircle size={18} />,
  success: <CheckCircle2 size={18} />,
  info: <Info size={18} />,
};

export const Toaster: React.FC = () => {
  const [list, setList] = useState<ToastItem[]>(items);

  useEffect(() => {
    listeners.add(setList);
    return () => { listeners.delete(setList); };
  }, []);

  if (list.length === 0) return null;

  return (
    <div className="app-toasts" role="region" aria-label="Notifications">
      {list.map((t) => (
        <div
          key={t.id}
          className={`app-toast app-toast-${t.kind}`}
          role={t.kind === 'error' ? 'alert' : 'status'}
        >
          <span className="app-toast-icon">{ICONS[t.kind]}</span>
          <span className="app-toast-message">{t.message}</span>
          <button type="button" className="app-toast-close" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};
