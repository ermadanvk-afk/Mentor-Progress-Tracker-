import React, { createContext, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';

export interface ThemeColors {
  bg: string;
  card: string;
  surface: string;
  primary: string;
  primaryLight: string;
  adminAccent: string;
  adminAccentBg: string;
  text: string;
  muted: string;
  border: string;
  success: string;
  successBg: string;
  warning: string;
  warningBg: string;
  danger: string;
  dangerBg: string;
}

export const lightColors: ThemeColors = {
  bg: '#F4F6FA',
  card: '#FFFFFF',
  surface: '#F8FAFC',
  primary: '#2563EB',
  primaryLight: '#EFF6FF',
  adminAccent: '#7C3AED',
  adminAccentBg: '#F3E8FF',
  text: '#0F172A',
  muted: '#64748B',
  border: '#E2E8F0',
  success: '#16A34A',
  successBg: '#DCFCE7',
  warning: '#D97706',
  warningBg: '#FEF3C7',
  danger: '#DC2626',
  dangerBg: '#FEE2E2',
};

export const darkColors: ThemeColors = {
  bg: '#0B1120',
  card: '#111827',
  surface: '#1E293B',
  primary: '#3B82F6',
  primaryLight: '#1E3A8A',
  adminAccent: '#A78BFA',
  adminAccentBg: '#2E1065',
  text: '#F8FAFC',
  muted: '#94A3B8',
  border: '#334155',
  success: '#4ADE80',
  successBg: '#064E3B',
  warning: '#FBBF24',
  warningBg: '#451A03',
  danger: '#F87171',
  dangerBg: '#450A0A',
};

interface ThemeContextValue {
  isDark: boolean;
  colors: ThemeColors;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('polestar_dark_mode');
      if (saved === 'true') setIsDark(true);
    }
  }, []);

  function toggleTheme() {
    setIsDark((prev) => {
      const next = !prev;
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.localStorage.setItem('polestar_dark_mode', String(next));
      }
      return next;
    });
  }

  return (
    <ThemeContext.Provider
      value={{
        isDark,
        colors: isDark ? darkColors : lightColors,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
