import React, { createContext, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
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

function getCachedUser(): User | null {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem('polestar_user');
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  }
  return null;
}

function setCachedUser(u: User | null): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (u) {
      window.localStorage.setItem('polestar_user', JSON.stringify(u));
    } else {
      window.localStorage.removeItem('polestar_user');
    }
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const initialToken = getStoredToken();
  const initialUser = initialToken ? getCachedUser() : null;
  const [user, setUser] = useState<User | null>(initialUser);
  // Render immediately if we have a cached user; validate in background
  const [loading, setLoading] = useState<boolean>(Boolean(initialToken && !initialUser));

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCachedUser(null);
      setLoading(false);
      return;
    }
    apiFetch<User>('/api/auth/me')
      .then((me) => {
        setUser(me);
        setCachedUser(me);
      })
      .catch(() => {
        setStoredToken(null);
        setCachedUser(null);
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
      setCachedUser(res.user);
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
    setCachedUser(null);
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
