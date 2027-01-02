import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export interface AdminUserInfo {
  email: string;
  role: string;
  name: string;
}

interface AdminAuthContextValue {
  admin: AdminUserInfo | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
}

const ADMIN_TOKEN_KEY = 'stylehub_admin_token_v1';
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const apiUrl = (path: string) => `${API_BASE}${path}`;

const AdminAuthContext = createContext<AdminAuthContextValue | undefined>(undefined);

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(ADMIN_TOKEN_KEY);
    } catch {
      return null;
    }
  });
  const [admin, setAdmin] = useState<AdminUserInfo | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(token));

  useEffect(() => {
    let cancelled = false;
    async function verifyExistingToken() {
      if (!token) {
        setAdmin(null);
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      try {
        const res = await fetch(apiUrl('/api/admin/auth/me'), {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          throw new Error('Expired or invalid admin token');
        }
        const data = await res.json();
        if (!cancelled && data?.ok && data?.admin) {
          setAdmin(data.admin);
        } else if (!cancelled) {
          setAdmin(null);
          setToken(null);
          sessionStorage.removeItem(ADMIN_TOKEN_KEY);
        }
      } catch {
        if (!cancelled) {
          setAdmin(null);
          setToken(null);
          try {
            sessionStorage.removeItem(ADMIN_TOKEN_KEY);
          } catch {
            // ignore
          }
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    verifyExistingToken();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const res = await fetch(apiUrl('/api/admin/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.token) {
        return { ok: false, error: data?.error || 'Invalid admin credentials.' };
      }
      sessionStorage.setItem(ADMIN_TOKEN_KEY, data.token);
      setToken(data.token);
      setAdmin(data.admin);
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Unable to reach STYLEHUB backend server. Ensure npm run server is running.',
      };
    }
  }, []);

  const logout = useCallback(() => {
    try {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    } catch {
      // ignore
    }
    setToken(null);
    setAdmin(null);
  }, []);

  return (
    <AdminAuthContext.Provider
      value={{
        admin,
        token,
        isAuthenticated: Boolean(admin && token),
        isLoading,
        login,
        logout,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return ctx;
}
