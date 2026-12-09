import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';

interface DateTimePickerFieldProps {
  value: Date;
  onChange: (next: Date) => void;
  minDate?: Date;
  maxDate?: Date;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function toLocalDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function toLocalTimeStr(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function clampDate(candidate: Date, minDate?: Date, maxDate?: Date): Date {
  let result = new Date(candidate);
  if (minDate && result.getTime() < minDate.getTime()) {
    result = new Date(minDate);
  }
  if (maxDate && result.getTime() > maxDate.getTime()) {
    result = new Date(maxDate);
  }
  return result;
}

export function DateTimePickerField({
  value,
  onChange,
  minDate,
  maxDate,
}: DateTimePickerFieldProps) {
  const { colors, isDark } = useTheme();
  const dateStr = toLocalDateStr(value);
  const timeStr = toLocalTimeStr(value);
  const minDateStr = minDate ? toLocalDateStr(minDate) : undefined;
  const maxDateStr = maxDate ? toLocalDateStr(maxDate) : undefined;
  const maxTimeStr =
    maxDate && dateStr === toLocalDateStr(maxDate) ? toLocalTimeStr(maxDate) : undefined;

  if (Platform.OS === 'web') {
    const inputStyle: React.CSSProperties = {
      flex: 1,
      border: `1px solid ${colors.border}`,
      borderRadius: 8,
      padding: '10px 12px',
      fontSize: 14,
      backgroundColor: colors.surface,
      color: colors.text,
      colorScheme: isDark ? 'dark' : 'light',
      fontFamily: 'inherit',
      minWidth: 130,
    };

    return (
      <View style={styles.webRow}>
        <View style={styles.fieldCol}>
          <Text style={[styles.subLabel, { color: colors.muted }]}>Date</Text>
          {React.createElement('input', {
            type: 'date',
            value: dateStr,
            min: minDateStr,
            max: maxDateStr,
            style: inputStyle,
            onChange: (e: any) => {
              const val = e.target.value;
              if (!val) return;
              const [y, m, d] = val.split('-').map(Number);
              const next = new Date(value);
              next.setFullYear(y, m - 1, d);
              onChange(clampDate(next, minDate, maxDate));
            },
          })}
        </View>
        <View style={styles.fieldCol}>
          <Text style={[styles.subLabel, { color: colors.muted }]}>Time</Text>
          {React.createElement('input', {
            type: 'time',
            value: timeStr,
            max: maxTimeStr,
            style: inputStyle,
            onChange: (e: any) => {
              const val = e.target.value;
              if (!val) return;
              const [hh, mm] = val.split(':').map(Number);
              const next = new Date(value);
              next.setHours(hh, mm, 0, 0);
              onChange(clampDate(next, minDate, maxDate));
            },
          })}
        </View>
      </View>
    );
  }

  // Native (iOS / Android) tap-only selector with min/max clamping
  function shiftDays(delta: number) {
    const next = new Date(value);
    next.setDate(next.getDate() + delta);
    onChange(clampDate(next, minDate, maxDate));
  }

  function shiftMinutes(delta: number) {
    const next = new Date(value);
    next.setMinutes(next.getMinutes() + delta);
    onChange(clampDate(next, minDate, maxDate));
  }

  const canGoPrevDay = !minDateStr || dateStr > minDateStr;
  const canGoNextDay = !maxDateStr || dateStr < maxDateStr;

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.nativeRow}>
        <Text style={[styles.subLabel, { color: colors.muted }]}>Date: {value.toDateString()}</Text>
        <View style={styles.btnGroup}>
          <TouchableOpacity
            style={[styles.stepBtn, { backgroundColor: colors.primaryLight }, !canGoPrevDay && { opacity: 0.4 }]}
            disabled={!canGoPrevDay}
            onPress={() => shiftDays(-1)}
          >
            <Text style={[styles.stepText, { color: colors.primary }]}>-1 Day</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.stepBtn, { backgroundColor: colors.primaryLight }]}
            onPress={() => onChange(clampDate(new Date(), minDate, maxDate))}
          >
            <Text style={[styles.stepText, { color: colors.primary }]}>Today</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.stepBtn, { backgroundColor: colors.primaryLight }, !canGoNextDay && { opacity: 0.4 }]}
            disabled={!canGoNextDay}
            onPress={() => shiftDays(1)}
          >
            <Text style={[styles.stepText, { color: colors.primary }]}>+1 Day</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.nativeRow}>
        <Text style={[styles.subLabel, { color: colors.muted }]}>
          Time: {value.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </Text>
        <View style={styles.btnGroup}>
          <TouchableOpacity
            style={[styles.stepBtn, { backgroundColor: colors.primaryLight }]}
            onPress={() => shiftMinutes(-30)}
          >
            <Text style={[styles.stepText, { color: colors.primary }]}>-30m</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.stepBtn, { backgroundColor: colors.primaryLight }]}
            onPress={() => shiftMinutes(30)}
          >
            <Text style={[styles.stepText, { color: colors.primary }]}>+30m</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  webRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  fieldCol: {
    flex: 1,
    minWidth: 140,
    gap: 4,
  },
  subLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  nativeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  btnGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  stepBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  stepText: {
    fontWeight: '600',
    fontSize: 12,
  },
});
