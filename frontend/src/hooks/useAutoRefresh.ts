import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Platform } from 'react-native';

/**
 * Automatically refreshes a screen when it gains focus, when the browser tab
 * becomes visible/focused, and on a background polling interval while active.
 */
export function useAutoRefresh(refreshFn: (silent?: boolean) => void | Promise<void>, intervalMs = 30000) {
  const fnRef = useRef(refreshFn);
  fnRef.current = refreshFn;

  useFocusEffect(
    useCallback(() => {
      // Refresh immediately when tab/screen becomes active
      fnRef.current(true);

      const timer = setInterval(() => {
        if (Platform.OS === 'web' && typeof document !== 'undefined' && document.hidden) {
          return;
        }
        fnRef.current(true);
      }, intervalMs);

      const handleFocusOrVisible = () => {
        if (typeof document === 'undefined' || !document.hidden) {
          fnRef.current(true);
        }
      };

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.addEventListener('focus', handleFocusOrVisible);
        document.addEventListener('visibilitychange', handleFocusOrVisible);
      }

      return () => {
        clearInterval(timer);
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.removeEventListener('focus', handleFocusOrVisible);
          document.removeEventListener('visibilitychange', handleFocusOrVisible);
        }
      };
    }, [intervalMs])
  );
}
