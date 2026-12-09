import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { apiFetch } from '../../src/api/client';
import { PageHeaderCard } from '../../src/components/PageHeaderCard';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/context/ThemeContext';
import { useAutoRefresh } from '../../src/hooks/useAutoRefresh';
import { makeSharedStyles } from '../../src/theme';
import { Mentee } from '../../src/types';

export default function PolestarProfileScreen() {
  const { user, logout } = useAuth();
  const { colors, isDark, toggleTheme } = useTheme();
  const sharedStyles = makeSharedStyles(colors);
  const [mentees, setMentees] = useState<Mentee[]>([]);

  const loadProfileData = useCallback(async () => {
    try {
      const res = await apiFetch<{ mentees: Mentee[] }>('/api/polestar/dashboard');
      setMentees(res.mentees);
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    loadProfileData();
  }, [loadProfileData]);

  useAutoRefresh(loadProfileData, 5000);

  return (
    <ScrollView style={sharedStyles.screen} contentContainerStyle={sharedStyles.container}>
      <PageHeaderCard
        title="My Profile"
        subtitle="Your mentor account details, assigned mentees & theme"
        variant="mentor"
      />
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Mentor Basic Details</Text>
        <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
          <Text style={sharedStyles.muted}>Name</Text>
          <Text style={{ color: colors.text, fontWeight: '600' }}>{user?.name}</Text>
        </View>
        <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
          <Text style={sharedStyles.muted}>Registered Gmail</Text>
          <Text style={{ color: colors.text, fontWeight: '600' }}>{user?.email}</Text>
        </View>
        <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
          <Text style={sharedStyles.muted}>Role</Text>
          <Text style={{ color: colors.primary, fontWeight: '700' }}>Polestar Mentor</Text>
        </View>
        <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
          <Text style={sharedStyles.muted}>Account Status</Text>
          <Text style={{ color: colors.success, fontWeight: '700' }}>
            {user?.status?.toUpperCase()}
          </Text>
        </View>
        <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
          <Text style={sharedStyles.muted}>Joined</Text>
          <Text style={{ color: colors.text }}>
            {user?.created_at ? new Date(user.created_at).toLocaleDateString() : '-'}
          </Text>
        </View>
      </View>

      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Assigned Mentees ({mentees.length})</Text>
        {mentees.length === 0 ? (
          <Text style={sharedStyles.muted}>No mentees assigned yet.</Text>
        ) : (
          <View style={styles.chipWrap}>
            {mentees.map((m) => (
              <View
                key={m.id}
                style={[
                  styles.chip,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '500' }}>{m.name}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Preferences</Text>
        <View style={styles.prefRow}>
          <View>
            <Text style={sharedStyles.subheading}>Dark Mode</Text>
            <Text style={sharedStyles.muted}>Switch between light and dark theme</Text>
          </View>
          <Switch
            value={isDark}
            onValueChange={toggleTheme}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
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
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  prefRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
