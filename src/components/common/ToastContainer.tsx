import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useUI } from '../../context/UIContext';
import './ToastContainer.css';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useUI();

  if (toasts.length === 0) return null;

  return (
    <div className="toast-container" aria-live="polite" aria-atomic="true">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.type}`}>
          {toast.type === 'success' && <CheckCircle2 size={18} color="#10b981" />}
          {toast.type === 'error' && <AlertCircle size={18} color="#f87171" />}
          {toast.type === 'info' && <Info size={18} color="#ff8aa6" />}
          <span className="toast-message">{toast.message}</span>
          {toast.actionLabel && toast.actionPath && (
            <Link
              to={toast.actionPath}
              className="toast-action"
              onClick={() => dismissToast(toast.id)}
            >
              {toast.actionLabel}
            </Link>
          )}
          <button
            className="toast-close"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
};
