import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiFetch } from '../../src/api/client';
import { MentorHistoryModal } from '../../src/components/MentorHistoryModal';
import { PageHeaderCard } from '../../src/components/PageHeaderCard';
import { PaginatedListSection } from '../../src/components/PaginatedListSection';
import { SendEmailModal } from '../../src/components/SendEmailModal';
import { useTheme } from '../../src/context/ThemeContext';
import { useAutoRefresh } from '../../src/hooks/useAutoRefresh';
import { makeSharedStyles } from '../../src/theme';
import { AlertItem, PolestarMonthlyStat, SessionLog } from '../../src/types';

interface OverviewResponse {
  month: string;
  alerts: AlertItem[];
  polestar_stats: PolestarMonthlyStat[];
  pending_sessions: SessionLog[];
}

export default function AdminOverviewScreen() {
  const { colors } = useTheme();
  const sharedStyles = makeSharedStyles(colors);
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [historyPolestarId, setHistoryPolestarId] = useState<number | null>(null);
  const [emailTarget, setEmailTarget] = useState<{
    polestar: { id: number; name: string; email: string };
    template: 'progress_update' | 'session_reminder' | 'lagging_warning';
  } | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiFetch<OverviewResponse>('/api/admin/overview');
      setData(res);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(t);
  }, [msg]);

  useAutoRefresh(loadOverview, 4000);

  async function handleBroadcastMonth() {
    if (!data) return;
    setMsg(null);
    await apiFetch('/api/admin/broadcast-month', {
      method: 'POST',
      body: JSON.stringify({ month: data.month }),
    });
    setMsg(`Monthly progress for ${data.month} broadcasted to all Polestars!`);
    await loadOverview();
  }

  async function handleSessionDecision(sessionId: number, decision: 'approved' | 'rejected') {
    await apiFetch(`/api/admin/sessions/${sessionId}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
    await loadOverview();
  }

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.adminAccent} />
      </View>
    );
  }

  return (
    <ScrollView
      style={sharedStyles.screen}
      contentContainerStyle={sharedStyles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadOverview(); }} />}
    >
      <PageHeaderCard
        title="Alerts & Progress"
        subtitle="Track weekly criteria alerts, delayed approvals & monthly broadcasts"
        variant="admin"
      />
      {msg && (
        <View style={[styles.banner, { backgroundColor: colors.successBg }]}>
          <Text style={{ color: colors.success, fontWeight: '600' }}>{msg}</Text>
        </View>
      )}

      {/* Alerts Section */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Criteria Alerts ({data?.alerts.length || 0})</Text>
        <PaginatedListSection
          items={data?.alerts || []}
          pageSize={5}
          searchable
          searchPlaceholder="Search alerts by mentor name or email..."
          getSearchText={(a) => `${a.polestar_name} ${a.polestar_email} ${a.message}`}
          accentColor={colors.adminAccent}
          emptyText="All Polestars are on track this week!"
          renderItem={(a, idx) => (
            <View
              key={`${a.polestar_id}-${a.alert_type}-${idx}`}
              style={[
                styles.alertBox,
                {
                  backgroundColor:
                    a.alert_type === 'missing_session' ? colors.dangerBg : colors.warningBg,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                },
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontWeight: '700', color: colors.text }}>
                  {a.polestar_name} ({a.polestar_email})
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    color: a.alert_type === 'missing_session' ? colors.danger : colors.warning,
                  }}
                >
                  {a.message}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.smallBtn, { backgroundColor: colors.danger }]}
                onPress={() =>
                  setEmailTarget({
                    polestar: {
                      id: a.polestar_id,
                      name: a.polestar_name,
                      email: a.polestar_email,
                    },
                    template: 'lagging_warning',
                  })
                }
              >
                <Text style={styles.smallBtnText}>Send Alert</Text>
              </TouchableOpacity>
            </View>
          )}
        />
      </View>

      {/* Pending Delayed Session Approvals */}
      {data && data.pending_sessions.length > 0 && (
        <View style={sharedStyles.card}>
          <Text style={sharedStyles.heading}>
            Delayed Sessions Awaiting Approval ({data.pending_sessions.length})
          </Text>
          <PaginatedListSection
            items={data.pending_sessions}
            pageSize={5}
            accentColor={colors.adminAccent}
            emptyText="No delayed sessions awaiting approval."
            renderItem={(s) => (
              <View key={s.id} style={[styles.rowBox, { backgroundColor: colors.surface }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={sharedStyles.subheading}>{s.polestar_name}</Text>
                  <Text style={sharedStyles.muted}>
                    {new Date(s.session_datetime).toLocaleString()} • {s.ticket_title || 'General'}
                  </Text>
                  {s.notes ? (
                    <Text style={{ color: colors.text, fontSize: 12 }}>Review: {s.notes}</Text>
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: colors.success }]}
                    onPress={() => handleSessionDecision(s.id, 'approved')}
                  >
                    <Text style={styles.smallBtnText}>Approve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: colors.danger }]}
                    onPress={() => handleSessionDecision(s.id, 'rejected')}
                  >
                    <Text style={styles.smallBtnText}>Reject</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          />
        </View>
      )}

      {/* Monthly Progress & Broadcast */}
      <View style={sharedStyles.card}>
        <View style={styles.rowBetween}>
          <Text style={sharedStyles.heading}>Monthly Progress ({data?.month})</Text>
          <TouchableOpacity
            style={[sharedStyles.button, { backgroundColor: colors.adminAccent }]}
            onPress={handleBroadcastMonth}
          >
            <Text style={sharedStyles.buttonText}>Broadcast to All</Text>
          </TouchableOpacity>
        </View>

        <PaginatedListSection
          items={data?.polestar_stats || []}
          pageSize={5}
          searchable
          searchPlaceholder="Search Polestar by name or email..."
          getSearchText={(p) => `${p.polestar_name} ${p.polestar_email}`}
          accentColor={colors.adminAccent}
          emptyText="No approved Polestars yet."
          renderItem={(p) => (
            <View
              key={p.polestar_id}
              style={[styles.statRow, { borderTopColor: colors.border }]}
            >
              <TouchableOpacity
                style={{ flex: 1 }}
                onPress={() => setHistoryPolestarId(p.polestar_id)}
              >
                <Text style={{ fontWeight: '600', color: colors.text }}>{p.polestar_name}</Text>
                <Text style={sharedStyles.muted}>{p.polestar_email}</Text>
                <Text style={{ color: colors.adminAccent, fontSize: 12, fontWeight: '600', marginTop: 2 }}>
                  View Full History &amp; Reviews →
                </Text>
              </TouchableOpacity>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <Text style={{ fontWeight: '700', color: colors.adminAccent }}>
                  {p.sessions_count} sessions ({p.avg_attendance_pct}% att)
                </Text>
                <Text style={sharedStyles.muted}>
                  Tickets: {p.tickets_completed}/{p.tickets_total} • Delayed: {p.delayed_count}
                </Text>
                <TouchableOpacity
                  style={[styles.smallBtn, { backgroundColor: colors.primary }]}
                  onPress={() =>
                    setEmailTarget({
                      polestar: {
                        id: p.polestar_id,
                        name: p.polestar_name,
                        email: p.polestar_email,
                      },
                      template: 'progress_update',
                    })
                  }
                >
                  <Text style={styles.smallBtnText}>Send Mail</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      </View>

      <MentorHistoryModal
        polestarId={historyPolestarId}
        onClose={() => setHistoryPolestarId(null)}
      />

      <SendEmailModal
        polestar={emailTarget?.polestar || null}
        initialTemplate={emailTarget?.template}
        onClose={() => setEmailTarget(null)}
        onSent={(text) => setMsg(text)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  banner: { padding: 12, borderRadius: 8 },
  alertBox: { padding: 12, borderRadius: 8, gap: 4 },
  rowBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
  smallBtnText: { color: '#FFF', fontWeight: '600', fontSize: 12 },
});
