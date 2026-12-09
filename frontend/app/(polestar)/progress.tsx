import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiFetch } from '../../src/api/client';
import { PageHeaderCard } from '../../src/components/PageHeaderCard';
import { PaginatedListSection } from '../../src/components/PaginatedListSection';
import { useTheme } from '../../src/context/ThemeContext';
import { useAutoRefresh } from '../../src/hooks/useAutoRefresh';
import { makeSharedStyles } from '../../src/theme';
import { PolestarMonthlyStat, SessionLog, Ticket } from '../../src/types';

interface ProgressResponse {
  month: string;
  available_months: string[];
  stats: PolestarMonthlyStat;
  sessions: SessionLog[];
  tickets: Ticket[];
}

export default function PolestarProgressScreen() {
  const { colors } = useTheme();
  const sharedStyles = makeSharedStyles(colors);
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [data, setData] = useState<ProgressResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadMonth = useCallback(async (month: string, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiFetch<ProgressResponse>(`/api/polestar/progress?month=${month}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMonth(selectedMonth);
  }, [selectedMonth, loadMonth]);

  useAutoRefresh(
    useCallback(() => loadMonth(selectedMonth, true), [selectedMonth, loadMonth]),
    5000
  );

  const months = data?.available_months || [selectedMonth];
  const currentIndex = months.indexOf(selectedMonth);
  const canGoNewer = currentIndex > 0;
  const canGoOlder = currentIndex >= 0 && currentIndex < months.length - 1;

  return (
    <ScrollView style={sharedStyles.screen} contentContainerStyle={sharedStyles.container}>
      <PageHeaderCard
        title="Monthly Progress"
        subtitle="Your lifetime session & attendance history by month"
        variant="mentor"
      />
      {/* Month-wise Paginator */}
      <View style={[sharedStyles.card, styles.paginator]}>
        <TouchableOpacity
          disabled={!canGoOlder}
          onPress={() => canGoOlder && setSelectedMonth(months[currentIndex + 1])}
          style={[styles.pageBtn, { backgroundColor: colors.primaryLight }, !canGoOlder && { opacity: 0.4 }]}
        >
          <Text style={[styles.pageBtnText, { color: colors.primary }]}>← Older</Text>
        </TouchableOpacity>
        <Text style={sharedStyles.heading}>{selectedMonth}</Text>
        <TouchableOpacity
          disabled={!canGoNewer}
          onPress={() => canGoNewer && setSelectedMonth(months[currentIndex - 1])}
          style={[styles.pageBtn, { backgroundColor: colors.primaryLight }, !canGoNewer && { opacity: 0.4 }]}
        >
          <Text style={[styles.pageBtnText, { color: colors.primary }]}>Newer →</Text>
        </TouchableOpacity>
      </View>

      {loading || !data ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 32 }} />
      ) : (
        <>
          <View style={styles.statGrid}>
            <View style={[sharedStyles.card, styles.statCard]}>
              <Text style={[styles.statVal, { color: colors.primary }]}>{data.stats.sessions_count}</Text>
              <Text style={sharedStyles.muted}>Sessions</Text>
            </View>
            <View style={[sharedStyles.card, styles.statCard]}>
              <Text style={[styles.statVal, { color: colors.primary }]}>{data.stats.avg_attendance_pct}%</Text>
              <Text style={sharedStyles.muted}>Avg Attendance</Text>
            </View>
            <View style={[sharedStyles.card, styles.statCard]}>
              <Text style={[styles.statVal, { color: colors.primary }]}>
                {data.stats.tickets_completed}/{data.stats.tickets_total}
              </Text>
              <Text style={sharedStyles.muted}>Tickets Done</Text>
            </View>
          </View>

          <View style={sharedStyles.card}>
            <Text style={sharedStyles.heading}>
              Sessions in {data.month} ({data.sessions.length})
            </Text>
            <PaginatedListSection
              items={data.sessions}
              pageSize={5}
              searchable
              searchPlaceholder="Search sessions by ticket or mentee..."
              getSearchText={(s) =>
                `${s.ticket_title || ''} ${s.notes || ''} ${s.attendance.map((a) => a.mentee_name).join(' ')}`
              }
              emptyText="No sessions logged in this month."
              renderItem={(s) => {
                const presentCount = s.attendance.filter((a) => a.present).length;
                return (
                  <View key={s.id} style={[styles.sessionBox, { backgroundColor: colors.surface }]}>
                    <View style={styles.rowBetween}>
                      <Text style={sharedStyles.subheading}>
                        {new Date(s.session_datetime).toLocaleString()}
                      </Text>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: s.is_delayed ? colors.warning : colors.success,
                        }}
                      >
                        {s.is_delayed ? `Delayed (${s.approval_status})` : 'On Time'}
                      </Text>
                    </View>
                    {s.ticket_title ? (
                      <Text style={sharedStyles.muted}>Ticket: {s.ticket_title}</Text>
                    ) : null}
                    <Text style={{ fontSize: 13, color: colors.text }}>
                      Present ({presentCount}/{s.attendance.length}):{' '}
                      {s.attendance
                        .filter((a) => a.present)
                        .map((a) => a.mentee_name)
                        .join(', ') || 'None'}
                    </Text>
                    {s.notes ? <Text style={sharedStyles.muted}>Notes: {s.notes}</Text> : null}
                  </View>
                );
              }}
            />
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  paginator: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pageBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  pageBtnText: { fontWeight: '600', fontSize: 13 },
  statGrid: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1, alignItems: 'center', padding: 14 },
  statVal: { fontSize: 22, fontWeight: '800' },
  sessionBox: { padding: 12, borderRadius: 8, gap: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
