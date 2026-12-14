import type { ToastState } from '../state/AppStore';
import { Icon } from './icons';

export function Toast({ toast }: { toast: ToastState | null }) {
  if (!toast) return null;
  const icon =
    toast.kind === 'success'
      ? 'check'
      : toast.kind === 'error'
        ? 'alert'
        : 'info';
  return (
    <div
      className={`toast toast-${toast.kind}`}
      role="status"
      aria-live="polite"
    >
      <span className="toast-icon">
        <Icon name={icon} size={18} />
      </span>
      <span className="toast-message">{toast.message}</span>
      {toast.actionLabel && toast.onAction ? (
        <button type="button" className="toast-action" onClick={toast.onAction}>
          {toast.actionLabel}
        </button>
      ) : null}
    </div>
  );
}
