import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { apiFetch } from '../../src/api/client';
import { PageHeaderCard } from '../../src/components/PageHeaderCard';
import { PaginatedListSection } from '../../src/components/PaginatedListSection';
import { useTheme } from '../../src/context/ThemeContext';
import { useAutoRefresh } from '../../src/hooks/useAutoRefresh';
import { makeSharedStyles } from '../../src/theme';
import { MonthlyBroadcast } from '../../src/types';

export default function PolestarBroadcastsScreen() {
  const { colors } = useTheme();
  const sharedStyles = makeSharedStyles(colors);
  const [broadcasts, setBroadcasts] = useState<MonthlyBroadcast[]>([]);
  const [loading, setLoading] = useState(true);

  const loadBroadcasts = useCallback(async () => {
    try {
      const res = await apiFetch<MonthlyBroadcast[]>('/api/polestar/broadcasts');
      setBroadcasts(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBroadcasts();
  }, [loadBroadcasts]);

  useAutoRefresh(loadBroadcasts, 5000);

  return (
    <ScrollView style={sharedStyles.screen} contentContainerStyle={sharedStyles.container}>
      <PageHeaderCard
        title="Broadcasts"
        subtitle="Monthly progress reports published by the Coordinator"
        variant="mentor"
      />
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} />
      ) : (
        <PaginatedListSection
          items={broadcasts}
          pageSize={3}
          searchable
          searchPlaceholder="Search broadcasts by month or mentor..."
          getSearchText={(b) =>
            `${b.month} ${b.summary_payload.polestars.map((p) => p.polestar_name).join(' ')}`
          }
          emptyText="No monthly broadcasts published yet."
          renderItem={(b) => (
            <View key={b.id} style={sharedStyles.card}>
              <View style={styles.rowBetween}>
                <Text style={sharedStyles.subheading}>Month: {b.month}</Text>
                <Text style={sharedStyles.muted}>
                  Published {new Date(b.published_at).toLocaleDateString()}
                </Text>
              </View>
              <ScrollView style={{ maxHeight: 260 }} nestedScrollEnabled>
                {b.summary_payload.polestars.map((p) => (
                  <View key={p.polestar_id} style={[styles.statRow, { borderTopColor: colors.border }]}>
                    <Text style={{ fontWeight: '600', color: colors.text, flex: 1 }}>
                      {p.polestar_name}
                    </Text>
                    <Text style={sharedStyles.muted}>
                      {p.sessions_count} sessions • {p.avg_attendance_pct}% att • {p.tickets_completed}/
                      {p.tickets_total} tickets
                    </Text>
                  </View>
                ))}
              </ScrollView>
            </View>
          )}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
  },
});
