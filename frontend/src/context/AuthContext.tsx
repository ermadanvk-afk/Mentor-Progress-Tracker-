import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, getStoredToken, setStoredToken } from '../api/client';
import { User } from '../types';

interface AuthResult {
  status: string;
  message?: string;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  loginWithGoogleToken: (idToken: string) => Promise<AuthResult>;
  loginDev: (email: string, name?: string) => Promise<AuthResult>;
  requestAccess: (email: string, name: string, note?: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    apiFetch<User>('/api/auth/me')
      .then((me) => setUser(me))
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleAuthPayload(payload: {
    id_token?: string;
    dev_email?: string;
    dev_name?: string;
  }): Promise<AuthResult> {
    const res = await apiFetch<{
      access_token?: string;
      status: string;
      user?: User;
      message?: string;
    }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (res.status === 'approved' && res.access_token && res.user) {
      setStoredToken(res.access_token);
      setUser(res.user);
    }
    return { status: res.status, message: res.message };
  }

  async function loginWithGoogleToken(idToken: string): Promise<AuthResult> {
    return handleAuthPayload({ id_token: idToken });
  }

  async function loginDev(email: string, name?: string): Promise<AuthResult> {
    return handleAuthPayload({ dev_email: email, dev_name: name });
  }

  async function requestAccess(email: string, name: string, note?: string): Promise<void> {
    await apiFetch('/api/auth/request-access', {
      method: 'POST',
      body: JSON.stringify({ email, name, note }),
    });
  }

  function logout() {
    setStoredToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, loginWithGoogleToken, loginDev, requestAccess, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
