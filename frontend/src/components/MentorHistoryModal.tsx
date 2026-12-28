import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiFetch } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { makeSharedStyles } from '../theme';
import { EmailLogItem, Mentee, QueryItem, SessionLog, User } from '../types';
import { PaginatedListSection } from './PaginatedListSection';

interface MentorHistoryResponse {
  polestar: User;
  mentees: Mentee[];
  sessions: SessionLog[];
  queries: QueryItem[];
  email_logs?: EmailLogItem[];
}

interface MentorHistoryModalProps {
  polestarId: number | null;
  onClose: () => void;
}

export function MentorHistoryModal({ polestarId, onClose }: MentorHistoryModalProps) {
  const { colors } = useTheme();
  const sharedStyles = makeSharedStyles(colors);
  const [data, setData] = useState<MentorHistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!polestarId) {
      setData(null);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    apiFetch<MentorHistoryResponse>(`/api/admin/polestars/${polestarId}/history`)
      .then(setData)
      .catch((err: any) => setError(err.message || 'Could not load mentor history'))
      .finally(() => setLoading(false));
  }, [polestarId]);

  return (
    <Modal
      visible={polestarId !== null}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.bg, borderColor: colors.border }]}>
          <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={sharedStyles.heading}>
                {data?.polestar?.name || 'Mentor Complete History'}
              </Text>
              {data?.polestar ? (
                <Text style={sharedStyles.muted}>
                  {data.polestar.email} • {data.mentees.length} active mentees
                </Text>
              ) : null}
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>Close</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={colors.adminAccent} />
            </View>
          ) : error ? (
            <View style={{ padding: 16 }}>
              <Text style={{ color: colors.danger, fontWeight: '600' }}>{error}</Text>
            </View>
          ) : data ? (
            <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
              {/* Mentees */}
              <View style={sharedStyles.card}>
                <Text style={sharedStyles.subheading}>Assigned Mentees ({data.mentees.length})</Text>
                <View style={styles.chipWrap}>
                  {data.mentees.length === 0 ? (
                    <Text style={sharedStyles.muted}>No active mentees.</Text>
                  ) : (
                    data.mentees.map((m) => (
                      <View
                        key={m.id}
                        style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.border }]}
                      >
                        <Text style={{ color: colors.text, fontSize: 12 }}>{m.name}</Text>
                      </View>
                    ))
                  )}
                </View>
              </View>

              {/* Sessions & Reviews */}
              <View style={sharedStyles.card}>
                <Text style={sharedStyles.subheading}>
                  Sessions &amp; Mentor Reviews ({data.sessions.length})
                </Text>
                <PaginatedListSection
                  items={data.sessions}
                  pageSize={5}
                  searchable
                  searchPlaceholder="Search by ticket, review notes, or mentee..."
                  getSearchText={(s) =>
                    `${s.ticket_title || ''} ${s.notes || ''} ${s.attendance.map((a) => a.mentee_name).join(' ')}`
                  }
                  accentColor={colors.adminAccent}
                  emptyText="No sessions logged by this mentor yet."
                  renderItem={(s) => {
                    const presentNames = s.attendance.filter((a) => a.present).map((a) => a.mentee_name);
                    const absentNames = s.attendance.filter((a) => !a.present).map((a) => a.mentee_name);
                    return (
                      <View key={s.id} style={[styles.itemBox, { backgroundColor: colors.surface }]}>
                        <View style={styles.rowBetween}>
                          <Text style={{ fontWeight: '700', color: colors.text, fontSize: 14 }}>
                            {s.ticket_title || 'Session'}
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
                        <Text style={sharedStyles.muted}>
                          Conducted: {new Date(s.session_datetime).toLocaleString()}
                        </Text>
                        <Text style={{ color: colors.text, fontSize: 13 }}>
                          <Text style={{ fontWeight: '700' }}>Mentor Review: </Text>
                          {s.notes ? s.notes : 'No review notes added.'}
                        </Text>
                        <Text style={{ color: colors.success, fontSize: 12 }}>
                          Present ({presentNames.length}/{s.attendance.length}):{' '}
                          {presentNames.join(', ') || 'None'}
                        </Text>
                        {absentNames.length > 0 ? (
                          <Text style={{ color: colors.danger, fontSize: 12 }}>
                            Absent: {absentNames.join(', ')}
                          </Text>
                        ) : null}
                      </View>
                    );
                  }}
                />
              </View>

              {/* Queries & Communication History */}
              <View style={sharedStyles.card}>
                <Text style={sharedStyles.subheading}>
                  Communication &amp; Queries ({data.queries.length})
                </Text>
                <PaginatedListSection
                  items={data.queries}
                  pageSize={5}
                  searchable
                  searchPlaceholder="Search queries or replies..."
                  getSearchText={(q) => `${q.subject} ${q.message} ${q.response || ''}`}
                  accentColor={colors.adminAccent}
                  emptyText="No queries raised to this mentor yet."
                  renderItem={(q) => (
                    <View key={q.id} style={[styles.itemBox, { backgroundColor: colors.surface }]}>
                      <View style={styles.rowBetween}>
                        <Text style={{ fontWeight: '700', color: colors.text, fontSize: 14 }}>
                          {q.subject}
                        </Text>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: q.status === 'resolved' ? colors.success : colors.danger,
                          }}
                        >
                          {q.status.toUpperCase()}
                        </Text>
                      </View>
                      <Text style={sharedStyles.muted}>
                        {q.polestar_name} • {new Date(q.created_at).toLocaleString()}
                      </Text>
                      <Text style={{ color: colors.text, fontSize: 13 }}>
                        <Text style={{ fontWeight: '700' }}>Coordinator: </Text>
                        {q.message}
                      </Text>
                      <Text style={{ color: q.response ? colors.success : colors.muted, fontSize: 13 }}>
                        <Text style={{ fontWeight: '700' }}>Mentor Reply: </Text>
                        {q.response ? q.response : 'Awaiting reply'}
                      </Text>
                    </View>
                  )}
                />
              </View>

              {/* Sent Email Updates */}
              <View style={sharedStyles.card}>
                <Text style={sharedStyles.subheading}>
                  Sent Email Updates ({data.email_logs?.length || 0})
                </Text>
                <PaginatedListSection
                  items={data.email_logs || []}
                  pageSize={5}
                  accentColor={colors.adminAccent}
                  emptyText="No automated emails sent to this mentor yet."
                  renderItem={(e) => (
                    <View key={e.id} style={[styles.itemBox, { backgroundColor: colors.surface }]}>
                      <View style={styles.rowBetween}>
                        <Text style={{ fontWeight: '700', color: colors.text, fontSize: 13, flex: 1 }}>
                          {e.subject}
                        </Text>
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            color: e.status === 'sent' ? colors.success : colors.danger,
                          }}
                        >
                          {e.status.toUpperCase()}
                        </Text>
                      </View>
                      <Text style={sharedStyles.muted}>
                        Template: {e.template_key} • {new Date(e.sent_at).toLocaleString()}
                      </Text>
                      {e.custom_note ? (
                        <Text style={{ color: colors.text, fontSize: 12 }}>
                          Note: {e.custom_note}
                        </Text>
                      ) : null}
                      {e.error_message ? (
                        <Text style={{ color: colors.danger, fontSize: 12 }}>
                          Error: {e.error_message}
                        </Text>
                      ) : null}
                    </View>
                  )}
                />
              </View>
            </ScrollView>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  sheet: {
    width: '100%',
    maxWidth: 760,
    maxHeight: '90%',
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  closeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  center: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
  },
  itemBox: {
    padding: 12,
    borderRadius: 8,
    gap: 4,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
});
