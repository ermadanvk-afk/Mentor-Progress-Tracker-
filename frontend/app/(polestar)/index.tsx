import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiFetch } from '../../src/api/client';
import { DateTimePickerField } from '../../src/components/DateTimePickerField';
import { PageHeaderCard } from '../../src/components/PageHeaderCard';
import { PaginatedListSection } from '../../src/components/PaginatedListSection';
import { RichTextView } from '../../src/components/RichTextView';
import { useTheme } from '../../src/context/ThemeContext';
import { useAutoRefresh } from '../../src/hooks/useAutoRefresh';
import { makeSharedStyles } from '../../src/theme';
import { Mentee, QueryItem, Ticket } from '../../src/types';

interface DashboardData {
  mentees: Mentee[];
  current_week_tickets: Ticket[];
  current_month_tickets: Ticket[];
  queries: QueryItem[];
}

export default function PolestarHomeScreen() {
  const { colors } = useTheme();
  const sharedStyles = makeSharedStyles(colors);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Session form state
  const [sessionDate, setSessionDate] = useState<Date>(() => new Date());
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [checkedMentees, setCheckedMentees] = useState<Record<number, boolean>>({});
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Query reply state
  const [replyText, setReplyText] = useState<Record<number, string>>({});

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch<DashboardData>('/api/polestar/dashboard');
      setData(res);
      const openTickets = res.current_month_tickets.filter((t) => !t.completed);
      setSelectedTicketId((prev) =>
        prev && openTickets.some((t) => t.id === prev) ? prev : openTickets[0]?.id ?? null
      );
      setCheckedMentees((prev) => {
        const next: Record<number, boolean> = {};
        res.mentees.forEach((m) => {
          next[m.id] = prev[m.id] ?? true;
        });
        return next;
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 3500);
    return () => clearTimeout(t);
  }, [feedback]);

  useAutoRefresh(loadDashboard, 4000);

  function toggleMentee(id: number) {
    setCheckedMentees((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleSubmitSession() {
    if (!data || !selectedTicketId) {
      setFeedback({ type: 'err', text: 'Please select an open or overdue ticket first.' });
      return;
    }
    const now = new Date();
    const activeTicket = data.current_month_tickets.find((t) => t.id === selectedTicketId);
    if (activeTicket) {
      const postedDayStart = new Date(activeTicket.created_at);
      postedDayStart.setHours(0, 0, 0, 0);
      if (sessionDate.getTime() < postedDayStart.getTime()) {
        setFeedback({ type: 'err', text: 'Session date cannot be before the day the ticket was posted.' });
        return;
      }
    }
    if (sessionDate.getTime() > now.getTime() + 60_000) {
      setFeedback({ type: 'err', text: 'Session date and time cannot be in the future beyond now.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const isoDt = sessionDate.toISOString();
      const presentIds = data.mentees.filter((m) => checkedMentees[m.id]).map((m) => m.id);
      const created = await apiFetch<{ is_delayed: boolean }>('/api/polestar/sessions', {
        method: 'POST',
        body: JSON.stringify({
          session_datetime: isoDt,
          ticket_id: selectedTicketId,
          present_mentee_ids: presentIds,
          notes: notes.trim() || null,
        }),
      });
      setNotes('');
      setFeedback({
        type: 'ok',
        text: created.is_delayed
          ? 'Session logged (marked delayed — sent for Coordinator approval).'
          : 'Session attendance submitted successfully!',
      });
      await loadDashboard();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Could not submit session' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReplyQuery(queryId: number) {
    const text = (replyText[queryId] || '').trim();
    if (!text) return;
    try {
      await apiFetch(`/api/polestar/queries/${queryId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ response: text }),
      });
      setReplyText((prev) => ({ ...prev, [queryId]: '' }));
      await loadDashboard();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  }

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={sharedStyles.screen}
      contentContainerStyle={sharedStyles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadDashboard(); }} />}
    >
      <PageHeaderCard
        title="Log & Targets"
        subtitle="Address open weekly tickets and submit mentee attendance"
        variant="mentor"
      />
      {feedback && (
        <View
          style={[
            styles.banner,
            { backgroundColor: feedback.type === 'ok' ? colors.successBg : colors.dangerBg },
          ]}
        >
          <Text style={{ color: feedback.type === 'ok' ? colors.success : colors.danger, fontWeight: '600' }}>
            {feedback.text}
          </Text>
        </View>
      )}

      {/* Quick Session Logger */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Complete Weekly Ticket Session</Text>
        {(() => {
          const actionableTickets =
            data?.current_month_tickets.filter((t) => !t.completed) || [];
          if (actionableTickets.length === 0) {
            return (
              <Text style={sharedStyles.muted}>
                All tickets are completed and closed! You can log a new session once the Coordinator raises a new weekly ticket.
              </Text>
            );
          }
          return (
            <>
              <Text style={sharedStyles.muted}>
                Select an open or overdue ticket, pick session date &amp; time, tick mentees who joined, and submit.
              </Text>

              <Text style={[styles.label, { color: colors.text }]}>Select Ticket to Address</Text>
              <View style={styles.chipRow}>
                {actionableTickets.map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    style={[
                      styles.chip,
                      { borderColor: colors.border, backgroundColor: colors.surface },
                      t.status === 'overdue' && { borderColor: colors.danger },
                      selectedTicketId === t.id && {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                      },
                    ]}
                    onPress={() => setSelectedTicketId(t.id)}
                  >
                    <Text
                      style={
                        selectedTicketId === t.id
                          ? styles.chipTextActive
                          : [styles.chipText, { color: colors.text }]
                      }
                    >
                      {t.title} {t.status === 'overdue' ? '(Overdue)' : ''}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {(() => {
                const activeTicket = actionableTickets.find((t) => t.id === selectedTicketId);
                if (!activeTicket) return null;
                return (
                  <View
                    style={[
                      styles.itemBox,
                      {
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                      COORDINATOR INSTRUCTIONS • DUE {new Date(activeTicket.due_date).toLocaleDateString()}
                    </Text>
                    {activeTicket.description ? (
                      <RichTextView text={activeTicket.description} />
                    ) : (
                      <Text style={sharedStyles.muted}>No additional instructions provided.</Text>
                    )}
                  </View>
                );
              })()}

              <Text style={[styles.label, { color: colors.text }]}>Session Date &amp; Time</Text>
              {(() => {
                const activeTicket = actionableTickets.find((t) => t.id === selectedTicketId);
                const minSessionDate = activeTicket
                  ? (() => {
                      const d = new Date(activeTicket.created_at);
                      d.setHours(0, 0, 0, 0);
                      return d;
                    })()
                  : undefined;
                return (
                  <DateTimePickerField
                    value={sessionDate}
                    onChange={setSessionDate}
                    minDate={minSessionDate}
                    maxDate={new Date()}
                  />
                );
              })()}

              <Text style={[styles.label, { color: colors.text }]}>Mentees Who Joined</Text>
              {data?.mentees.length === 0 ? (
                <Text style={sharedStyles.muted}>
                  No mentees assigned yet. Ask Coordinator to add your mentees.
                </Text>
              ) : (
                <View style={{ gap: 8 }}>
                  {data?.mentees.map((m) => {
                    const checked = !!checkedMentees[m.id];
                    return (
                      <TouchableOpacity
                        key={m.id}
                        style={[
                          styles.checkRow,
                          { borderColor: colors.border, backgroundColor: colors.surface },
                          checked && { borderColor: colors.primary, backgroundColor: colors.primaryLight },
                        ]}
                        onPress={() => toggleMentee(m.id)}
                      >
                        <View
                          style={[
                            styles.checkbox,
                            { borderColor: colors.muted },
                            checked && { backgroundColor: colors.primary, borderColor: colors.primary },
                          ]}
                        >
                          {checked && (
                            <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>✓</Text>
                          )}
                        </View>
                        <Text style={{ color: colors.text, fontWeight: '500', fontSize: 15 }}>
                          {m.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              <TextInput
                style={sharedStyles.input}
                placeholder="Optional session notes"
                placeholderTextColor={colors.muted}
                value={notes}
                onChangeText={setNotes}
              />

              <TouchableOpacity
                style={sharedStyles.button}
                onPress={handleSubmitSession}
                disabled={submitting || !selectedTicketId}
              >
                <Text style={sharedStyles.buttonText}>
                  {submitting ? 'Submitting...' : 'Submit & Close Ticket'}
                </Text>
              </TouchableOpacity>
            </>
          );
        })()}
      </View>

      {/* Current Week & Month Targets */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>
          Weekly &amp; Monthly Tickets ({data?.current_month_tickets.length || 0})
        </Text>
        <PaginatedListSection
          items={data?.current_month_tickets || []}
          pageSize={5}
          searchable
          searchPlaceholder="Search tickets..."
          getSearchText={(t) => `${t.title} ${t.description || ''} ${t.status}`}
          emptyText="No tickets assigned yet."
          renderItem={(t) => {
            const badgeBg =
              t.status === 'done'
                ? colors.successBg
                : t.status === 'overdue'
                ? colors.dangerBg
                : colors.primaryLight;
            const badgeColor =
              t.status === 'done'
                ? colors.success
                : t.status === 'overdue'
                ? colors.danger
                : colors.primary;
            const badgeLabel =
              t.status === 'done' ? 'DONE / CLOSED' : t.status === 'overdue' ? 'OVERDUE' : 'OPEN';
            return (
              <View key={t.id} style={[styles.itemBox, { backgroundColor: colors.surface }]}>
                <View style={styles.rowBetween}>
                  <Text style={sharedStyles.subheading}>{t.title}</Text>
                  <View style={[styles.badge, { backgroundColor: badgeBg }]}>
                    <Text style={{ color: badgeColor, fontSize: 12, fontWeight: '700' }}>
                      {badgeLabel}
                    </Text>
                  </View>
                </View>
                {t.description ? <RichTextView text={t.description} /> : null}
                <Text style={sharedStyles.muted}>
                  Deadline: {new Date(t.due_date).toLocaleDateString()}
                </Text>
              </View>
            );
          }}
        />
      </View>

      {/* Coordinator Queries */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>
          Coordinator Queries ({data?.queries.length || 0})
        </Text>
        <PaginatedListSection
          items={data?.queries || []}
          pageSize={5}
          searchable
          searchPlaceholder="Search queries..."
          getSearchText={(q) => `${q.subject} ${q.message} ${q.status}`}
          emptyText="No queries from the Coordinator."
          renderItem={(q) => (
            <View key={q.id} style={[styles.itemBox, { backgroundColor: colors.surface }]}>
              <View style={styles.rowBetween}>
                <Text style={sharedStyles.subheading}>{q.subject}</Text>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: q.status === 'resolved' ? colors.successBg : colors.dangerBg },
                  ]}
                >
                  <Text
                    style={{
                      color: q.status === 'resolved' ? colors.success : colors.danger,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    {q.status.toUpperCase()}
                  </Text>
                </View>
              </View>
              <RichTextView text={q.message} />
              {q.response ? (
                <Text style={{ color: colors.success, fontSize: 13 }}>Your reply: {q.response}</Text>
              ) : (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <TextInput
                    style={[sharedStyles.input, { flex: 1 }]}
                    placeholder="Write your reply..."
                    placeholderTextColor={colors.muted}
                    value={replyText[q.id] || ''}
                    onChangeText={(txt) => setReplyText((prev) => ({ ...prev, [q.id]: txt }))}
                  />
                  <TouchableOpacity style={sharedStyles.button} onPress={() => handleReplyQuery(q.id)}>
                    <Text style={sharedStyles.buttonText}>Send</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  banner: { padding: 12, borderRadius: 8 },
  label: { fontSize: 13, fontWeight: '600', marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: { fontSize: 13 },
  chipTextActive: { fontSize: 13, color: '#FFF', fontWeight: '600' },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBox: {
    padding: 12,
    borderRadius: 8,
    gap: 4,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
});
