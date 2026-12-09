import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';

interface PageHeaderCardProps {
  title: string;
  subtitle?: string;
  variant?: 'mentor' | 'admin';
}

export function PageHeaderCard({
  title,
  subtitle,
  variant = 'mentor',
}: PageHeaderCardProps) {
  const { isDark } = useTheme();

  const gradientCss =
    variant === 'admin'
      ? isDark
        ? 'linear-gradient(135deg, #4C1D95 0%, #312E81 100%)'
        : 'linear-gradient(135deg, #6D28D9 0%, #4F46E5 100%)'
      : isDark
      ? 'linear-gradient(135deg, #1E3A8A 0%, #0369A1 100%)'
      : 'linear-gradient(135deg, #2563EB 0%, #0EA5E9 100%)';

  const fallbackBg =
    variant === 'admin'
      ? isDark
        ? '#4C1D95'
        : '#6D28D9'
      : isDark
      ? '#1E3A8A'
      : '#2563EB';

  const webStyle =
    Platform.OS === 'web'
      ? ({
          backgroundImage: gradientCss,
        } as any)
      : null;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: fallbackBg,
          borderColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.25)',
        },
        webStyle,
      ]}
    >
      <Text style={styles.kicker}>
        {variant === 'admin' ? 'COORDINATOR PORTAL' : 'MENTOR PORTAL'}
      </Text>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderWidth: 1,
    gap: 4,
  },
  kicker: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  subtitle: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 13,
  },
});
