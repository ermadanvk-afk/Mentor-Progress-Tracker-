import React, { useCallback, useEffect, useState } from 'react';
import {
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
import { useTheme } from '../../src/context/ThemeContext';
import { useAutoRefresh } from '../../src/hooks/useAutoRefresh';
import { makeSharedStyles } from '../../src/theme';
import { QueryItem, Ticket, User } from '../../src/types';

export default function AdminTicketsQueriesScreen() {
  const { colors } = useTheme();
  const sharedStyles = makeSharedStyles(colors);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [queries, setQueries] = useState<QueryItem[]>([]);
  const [polestars, setPolestars] = useState<User[]>([]);

  // New Ticket form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState<Date>(() => {
    const d = new Date();
    const daysUntilSunday = (7 - d.getDay()) % 7;
    d.setDate(d.getDate() + daysUntilSunday);
    d.setHours(23, 59, 0, 0);
    return d;
  });

  // New Query form
  const [targetPolestarId, setTargetPolestarId] = useState<number | null>(null);
  const [mentorSearch, setMentorSearch] = useState('');
  const [qSubject, setQSubject] = useState('');
  const [qMessage, setQMessage] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [tRes, qRes, uRes] = await Promise.all([
      apiFetch<Ticket[]>('/api/admin/tickets'),
      apiFetch<QueryItem[]>('/api/admin/queries'),
      apiFetch<User[]>('/api/admin/users'),
    ]);
    setTickets(tRes);
    setQueries(qRes);
    setPolestars(uRes.filter((u) => u.status === 'approved'));
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 3500);
    return () => clearTimeout(t);
  }, [feedback]);

  useAutoRefresh(loadAll, 4000);

  async function handleCreateTicket() {
    if (!title.trim()) return;
    const ref = new Date(dueDate);
    const day = ref.getDay();
    const diffToMon = ref.getDate() - day + (day === 0 ? -6 : 1);
    const mondayDate = new Date(ref);
    mondayDate.setDate(diffToMon);
    const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    const monday = `${mondayDate.getFullYear()}-${pad2(mondayDate.getMonth() + 1)}-${pad2(mondayDate.getDate())}`;
    const month = `${dueDate.getFullYear()}-${pad2(dueDate.getMonth() + 1)}`;

    await apiFetch('/api/admin/tickets', {
      method: 'POST',
      body: JSON.stringify({
        title: title.trim(),
        description: description.trim() || null,
        target_week_start: monday,
        target_month: month,
        due_date: dueDate.toISOString(),
      }),
    });
    setTitle('');
    setDescription('');
    setFeedback('Weekly ticket broadcasted to all Polestars!');
    await loadAll();
  }

  async function handleCreateQuery() {
    if (!qSubject.trim() || !qMessage.trim()) return;
    await apiFetch('/api/admin/queries', {
      method: 'POST',
      body: JSON.stringify({
        polestar_id: targetPolestarId,
        subject: qSubject.trim(),
        message: qMessage.trim(),
      }),
    });
    setQSubject('');
    setQMessage('');
    setFeedback('Query sent!');
    await loadAll();
  }

  return (
    <ScrollView style={sharedStyles.screen} contentContainerStyle={sharedStyles.container}>
      <PageHeaderCard
        title="Tickets & Queries"
        subtitle="Broadcast weekly targets and follow up with mentors"
        variant="admin"
      />
      {feedback && (
        <View style={{ padding: 10, borderRadius: 8, backgroundColor: colors.successBg }}>
          <Text style={{ color: colors.success, fontWeight: '600' }}>{feedback}</Text>
        </View>
      )}

      {/* Broadcast Weekly Ticket */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Broadcast Weekly Ticket</Text>
        <TextInput
          style={sharedStyles.input}
          placeholder="Ticket title (e.g. Week 2: Data Structures)"
          placeholderTextColor={colors.muted}
          value={title}
          onChangeText={setTitle}
        />
        <TextInput
          style={sharedStyles.input}
          placeholder="Description / syllabus instructions"
          placeholderTextColor={colors.muted}
          value={description}
          onChangeText={setDescription}
        />
        <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>
          Ticket Deadline (Date &amp; Time)
        </Text>
        <DateTimePickerField value={dueDate} onChange={setDueDate} />
        <TouchableOpacity
          style={[sharedStyles.button, { backgroundColor: colors.adminAccent }]}
          onPress={handleCreateTicket}
        >
          <Text style={sharedStyles.buttonText}>Create &amp; Broadcast Ticket</Text>
        </TouchableOpacity>
      </View>

      {/* Raise Query */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Raise Query to Polestar</Text>
        {polestars.length > 5 && (
          <TextInput
            style={sharedStyles.input}
            placeholder="Filter mentors by name..."
            placeholderTextColor={colors.muted}
            value={mentorSearch}
            onChangeText={setMentorSearch}
          />
        )}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator
          contentContainerStyle={styles.chipRow}
        >
          <TouchableOpacity
            style={[
              styles.chip,
              { borderColor: colors.border },
              targetPolestarId === null && {
                backgroundColor: colors.adminAccent,
                borderColor: colors.adminAccent,
              },
            ]}
            onPress={() => setTargetPolestarId(null)}
          >
            <Text
              style={
                targetPolestarId === null
                  ? styles.chipTextActive
                  : [styles.chipText, { color: colors.text }]
              }
            >
              All Polestars
            </Text>
          </TouchableOpacity>
          {polestars
            .filter((p) =>
              !mentorSearch.trim()
                ? true
                : p.name.toLowerCase().includes(mentorSearch.trim().toLowerCase())
            )
            .map((p) => (
              <TouchableOpacity
                key={p.id}
                style={[
                  styles.chip,
                  { borderColor: colors.border },
                  targetPolestarId === p.id && {
                    backgroundColor: colors.adminAccent,
                    borderColor: colors.adminAccent,
                  },
                ]}
                onPress={() => setTargetPolestarId(p.id)}
              >
                <Text
                  style={
                    targetPolestarId === p.id
                      ? styles.chipTextActive
                      : [styles.chipText, { color: colors.text }]
                  }
                >
                  {p.name}
                </Text>
              </TouchableOpacity>
            ))}
        </ScrollView>
        <TextInput
          style={sharedStyles.input}
          placeholder="Query subject"
          placeholderTextColor={colors.muted}
          value={qSubject}
          onChangeText={setQSubject}
        />
        <TextInput
          style={sharedStyles.input}
          placeholder="Message"
          placeholderTextColor={colors.muted}
          value={qMessage}
          onChangeText={setQMessage}
        />
        <TouchableOpacity
          style={[sharedStyles.button, { backgroundColor: colors.adminAccent }]}
          onPress={handleCreateQuery}
        >
          <Text style={sharedStyles.buttonText}>Send Query</Text>
        </TouchableOpacity>
      </View>

      {/* Active Tickets List */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Weekly Tickets ({tickets.length})</Text>
        <PaginatedListSection
          items={tickets}
          pageSize={5}
          searchable
          searchPlaceholder="Search tickets by title or month..."
          getSearchText={(t) => `${t.title} ${t.target_month}`}
          accentColor={colors.adminAccent}
          emptyText="No tickets created yet."
          renderItem={(t) => {
            const badgeColor =
              t.status === 'done'
                ? colors.success
                : t.status === 'overdue'
                ? colors.danger
                : colors.primary;
            const badgeLabel =
              t.status === 'done'
                ? 'DONE / CLOSED'
                : t.status === 'overdue'
                ? 'OVERDUE'
                : 'OPEN';
            return (
              <View key={t.id} style={[styles.listItem, { backgroundColor: colors.surface }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={sharedStyles.subheading}>{t.title}</Text>
                  <Text style={{ color: badgeColor, fontSize: 12, fontWeight: '700' }}>
                    {badgeLabel}
                  </Text>
                </View>
                <Text style={sharedStyles.muted}>
                  Month: {t.target_month} • Deadline: {new Date(t.due_date).toLocaleDateString()} • Completed: {t.completed_count ?? 0}/{t.total_polestars ?? 0} Polestars
                </Text>
              </View>
            );
          }}
        />
      </View>

      {/* Queries List */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Queries Log ({queries.length})</Text>
        <PaginatedListSection
          items={queries}
          pageSize={5}
          searchable
          searchPlaceholder="Search queries by subject or mentor..."
          getSearchText={(q) => `${q.subject} ${q.polestar_name || ''} ${q.message}`}
          accentColor={colors.adminAccent}
          emptyText="No queries raised yet."
          renderItem={(q) => (
            <View key={q.id} style={[styles.listItem, { backgroundColor: colors.surface }]}>
              <Text style={sharedStyles.subheading}>
                {q.subject} ({q.polestar_name}) — {q.status.toUpperCase()}
              </Text>
              <Text style={{ color: colors.text, fontSize: 13 }}>{q.message}</Text>
              {q.response ? (
                <Text style={{ color: colors.success, fontSize: 13 }}>Reply: {q.response}</Text>
              ) : null}
            </View>
          )}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  chipText: { fontSize: 12 },
  chipTextActive: { fontSize: 12, color: '#FFF', fontWeight: '600' },
  listItem: { padding: 10, borderRadius: 8, gap: 4 },
});
