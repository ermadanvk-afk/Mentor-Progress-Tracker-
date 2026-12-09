import { StyleSheet } from 'react-native';
import { lightColors, ThemeColors } from './context/ThemeContext';

// Default export kept for static references; prefer useTheme().colors for dynamic dark mode
export const colors = lightColors;

export function makeSharedStyles(c: ThemeColors) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: c.bg,
    },
    container: {
      padding: 16,
      maxWidth: 920,
      width: '100%',
      alignSelf: 'center',
      gap: 14,
    },
    card: {
      backgroundColor: c.card,
      borderRadius: 12,
      padding: 16,
      borderWidth: 1,
      borderColor: c.border,
      gap: 10,
    },
    heading: {
      fontSize: 20,
      fontWeight: '700',
      color: c.text,
    },
    subheading: {
      fontSize: 16,
      fontWeight: '600',
      color: c.text,
    },
    muted: {
      fontSize: 13,
      color: c.muted,
    },
    input: {
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      backgroundColor: c.surface,
      color: c.text,
    },
    button: {
      backgroundColor: c.primary,
      borderRadius: 8,
      paddingVertical: 12,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonText: {
      color: '#FFFFFF',
      fontWeight: '600',
      fontSize: 14,
    },
  });
}

export const sharedStyles = makeSharedStyles(lightColors);
