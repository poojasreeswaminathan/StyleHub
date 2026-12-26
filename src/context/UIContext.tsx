import React, { createContext, useCallback, useContext, useState } from 'react';
import { ToastMessage } from '../types';

interface UIContextValue {
  toasts: ToastMessage[];
  showToast: (
    message: string,
    type?: ToastMessage['type'],
    action?: { label: string; path: string }
  ) => void;
  dismissToast: (id: string) => void;
  isMobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
}

const UIContext = createContext<UIContextValue | undefined>(undefined);

export const UIProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isMobileMenuOpen, setMobileMenuOpen] = useState(false);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (
      message: string,
      type: ToastMessage['type'] = 'success',
      action?: { label: string; path: string }
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const toast: ToastMessage = {
        id,
        type,
        message,
        actionLabel: action?.label,
        actionPath: action?.path,
      };
      setToasts((prev) => [...prev.slice(-3), toast]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 3600);
    },
    [dismissToast]
  );

  return (
    <UIContext.Provider
      value={{ toasts, showToast, dismissToast, isMobileMenuOpen, setMobileMenuOpen }}
    >
      {children}
    </UIContext.Provider>
  );
};

export const useUI = (): UIContextValue => {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error('useUI must be used within UIProvider');
  return ctx;
};
