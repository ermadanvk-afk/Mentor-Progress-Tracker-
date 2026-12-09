import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { apiFetch } from '../../src/api/client';
import { PageHeaderCard } from '../../src/components/PageHeaderCard';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/context/ThemeContext';
import { useAutoRefresh } from '../../src/hooks/useAutoRefresh';
import { makeSharedStyles } from '../../src/theme';
import { Mentee, User } from '../../src/types';

interface PolestarWithMentees extends User {
  mentees: Mentee[];
}

export default function AdminSettingsScreen() {
  const { user, logout } = useAuth();
  const { colors, isDark, toggleTheme } = useTheme();
  const sharedStyles = makeSharedStyles(colors);
  const [counts, setCounts] = useState({ polestars: 0, mentees: 0 });

  const loadCounts = useCallback(async () => {
    try {
      const users = await apiFetch<PolestarWithMentees[]>('/api/admin/users');
      const approved = users.filter((u) => u.status === 'approved');
      const totalMentees = approved.reduce((acc, u) => acc + u.mentees.length, 0);
      setCounts({ polestars: approved.length, mentees: totalMentees });
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  useAutoRefresh(loadCounts, 5000);

  return (
    <ScrollView style={sharedStyles.screen} contentContainerStyle={sharedStyles.container}>
      <PageHeaderCard
        title="Admin Settings"
        subtitle="Coordinator profile, program overview & appearance"
        variant="admin"
      />
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Admin Basic Details</Text>
        <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
          <Text style={sharedStyles.muted}>Coordinator Name</Text>
          <Text style={{ color: colors.text, fontWeight: '600' }}>{user?.name}</Text>
        </View>
        <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
          <Text style={sharedStyles.muted}>Admin Gmail</Text>
          <Text style={{ color: colors.text, fontWeight: '600' }}>{user?.email}</Text>
        </View>
        <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
          <Text style={sharedStyles.muted}>Role</Text>
          <Text style={{ color: colors.adminAccent, fontWeight: '700' }}>Program Coordinator</Text>
        </View>
        <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
          <Text style={sharedStyles.muted}>Active Polestars</Text>
          <Text style={{ color: colors.text, fontWeight: '700' }}>{counts.polestars}</Text>
        </View>
        <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
          <Text style={sharedStyles.muted}>Total Active Mentees</Text>
          <Text style={{ color: colors.text, fontWeight: '700' }}>{counts.mentees}</Text>
        </View>
      </View>

      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Appearance</Text>
        <View style={styles.prefRow}>
          <View>
            <Text style={sharedStyles.subheading}>Dark Mode</Text>
            <Text style={sharedStyles.muted}>Switch between light and dark theme</Text>
          </View>
          <Switch
            value={isDark}
            onValueChange={toggleTheme}
            trackColor={{ false: colors.border, true: colors.adminAccent }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Program Rules</Text>
        <Text style={sharedStyles.muted}>
          • Weekly target: at least 1 session per Polestar (Mon–Sun).
        </Text>
        <Text style={sharedStyles.muted}>
          • Mentors can only log sessions against an Open or Overdue ticket.
        </Text>
        <Text style={sharedStyles.muted}>
          • Late submissions are automatically flagged for Admin approval.
        </Text>
      </View>

      <TouchableOpacity
        style={[sharedStyles.button, { backgroundColor: colors.danger }]}
        onPress={logout}
      >
        <Text style={sharedStyles.buttonText}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  prefRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
