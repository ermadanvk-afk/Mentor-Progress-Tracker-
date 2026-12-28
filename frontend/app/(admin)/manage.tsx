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
import { MentorHistoryModal } from '../../src/components/MentorHistoryModal';
import { PageHeaderCard } from '../../src/components/PageHeaderCard';
import { PaginatedListSection } from '../../src/components/PaginatedListSection';
import { SendEmailModal } from '../../src/components/SendEmailModal';
import { useTheme } from '../../src/context/ThemeContext';
import { useAutoRefresh } from '../../src/hooks/useAutoRefresh';
import { makeSharedStyles } from '../../src/theme';
import { Mentee, User } from '../../src/types';

interface PolestarWithMentees extends User {
  mentees: Mentee[];
}

export default function AdminManageScreen() {
  const { colors } = useTheme();
  const sharedStyles = makeSharedStyles(colors);
  const [polestars, setPolestars] = useState<PolestarWithMentees[]>([]);
  const [pendingUsers, setPendingUsers] = useState<User[]>([]);

  // Whitelist form
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [menteesCsv, setMenteesCsv] = useState('');
  const [newMenteeName, setNewMenteeName] = useState<Record<number, string>>({});
  const [menteeMsg, setMenteeMsg] = useState<Record<number, string | null>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [historyPolestarId, setHistoryPolestarId] = useState<number | null>(null);
  const [emailTarget, setEmailTarget] = useState<{ id: number; name: string; email: string } | null>(null);
  const menteeTimers = React.useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const loadData = useCallback(async () => {
    const usersRes = await apiFetch<PolestarWithMentees[]>('/api/admin/users');
    setPendingUsers(usersRes.filter((u) => u.status === 'pending'));
    setPolestars(usersRes.filter((u) => u.status !== 'pending'));
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useAutoRefresh(loadData, 4000);

  async function handleWhitelist() {
    if (!email.trim() || !name.trim()) return;
    const menteeNames = menteesCsv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await apiFetch('/api/admin/users/whitelist', {
      method: 'POST',
      body: JSON.stringify({
        email: email.trim(),
        name: name.trim(),
        mentee_names: menteeNames,
      }),
    });
    setEmail('');
    setName('');
    setMenteesCsv('');
    setFeedback('Polestar whitelisted successfully!');
    setTimeout(() => setFeedback(null), 3500);
    await loadData();
  }

  async function handleAccessDecision(userId: number, decision: 'approved' | 'rejected') {
    await apiFetch(`/api/admin/users/${userId}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
    await loadData();
  }

  async function handleAddMentee(polestarId: number) {
    const mName = (newMenteeName[polestarId] || '').trim();
    if (!mName) return;
    await apiFetch('/api/admin/mentees', {
      method: 'POST',
      body: JSON.stringify({ polestar_id: polestarId, name: mName }),
    });
    setNewMenteeName((prev) => ({ ...prev, [polestarId]: '' }));
    await loadData();
  }

  function showMenteeNotice(polestarId: number, text: string) {
    if (menteeTimers.current[polestarId]) {
      clearTimeout(menteeTimers.current[polestarId]);
    }
    setMenteeMsg((prev) => ({ ...prev, [polestarId]: text }));
    menteeTimers.current[polestarId] = setTimeout(() => {
      setMenteeMsg((prev) => ({ ...prev, [polestarId]: null }));
    }, 3000);
  }

  async function handleRemoveMentee(polestarId: number, menteeId: number) {
    await apiFetch(`/api/admin/mentees/${menteeId}`, {
      method: 'DELETE',
    });
    showMenteeNotice(polestarId, 'Mentee removed.');
    await loadData();
  }

  return (
    <ScrollView style={sharedStyles.screen} contentContainerStyle={sharedStyles.container}>
      <PageHeaderCard
        title="Polestars & Access"
        subtitle="Whitelist Gmail accounts, approve requests & manage mentees"
        variant="admin"
      />
      {feedback && (
        <View style={{ padding: 10, borderRadius: 8, backgroundColor: colors.successBg }}>
          <Text style={{ color: colors.success, fontWeight: '600' }}>{feedback}</Text>
        </View>
      )}

      {/* Pending Gmail Access Requests */}
      {pendingUsers.length > 0 && (
        <View style={sharedStyles.card}>
          <Text style={sharedStyles.heading}>Pending Access Requests ({pendingUsers.length})</Text>
          <PaginatedListSection
            items={pendingUsers}
            pageSize={5}
            accentColor={colors.adminAccent}
            emptyText="No pending access requests."
            renderItem={(u) => (
              <View key={u.id} style={[styles.rowBox, { backgroundColor: colors.surface }]}>
                <View style={{ flex: 1 }}>
                  <Text style={sharedStyles.subheading}>{u.name}</Text>
                  <Text style={sharedStyles.muted}>{u.email}</Text>
                  {u.request_note ? <Text style={sharedStyles.muted}>Note: {u.request_note}</Text> : null}
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: colors.success }]}
                    onPress={() => handleAccessDecision(u.id, 'approved')}
                  >
                    <Text style={styles.smallBtnText}>Approve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: colors.danger }]}
                    onPress={() => handleAccessDecision(u.id, 'rejected')}
                  >
                    <Text style={styles.smallBtnText}>Reject</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          />
        </View>
      )}

      {/* Pre-whitelist Gmail */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Pre-Register Polestar Gmail</Text>
        <TextInput
          style={sharedStyles.input}
          placeholder="Polestar Gmail (e.g. mentor1@gmail.com)"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={sharedStyles.input}
          placeholder="Polestar Full Name"
          placeholderTextColor={colors.muted}
          value={name}
          onChangeText={setName}
        />
        <TextInput
          style={sharedStyles.input}
          placeholder="5 Mentees (comma-separated, e.g. Aarav, Diya, Kabir, Meera, Rohan)"
          placeholderTextColor={colors.muted}
          value={menteesCsv}
          onChangeText={setMenteesCsv}
        />
        <TouchableOpacity
          style={[sharedStyles.button, { backgroundColor: colors.adminAccent }]}
          onPress={handleWhitelist}
        >
          <Text style={sharedStyles.buttonText}>Whitelist Gmail &amp; Add Mentees</Text>
        </TouchableOpacity>
      </View>

      {/* Existing Polestars & Their Mentees */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.heading}>Registered Polestars ({polestars.length})</Text>
        <PaginatedListSection
          items={polestars}
          pageSize={4}
          searchable
          searchPlaceholder="Search mentor by name, email, or mentee..."
          getSearchText={(p) =>
            `${p.name} ${p.email} ${p.mentees.map((m) => m.name).join(' ')}`
          }
          accentColor={colors.adminAccent}
          emptyText="No Polestars registered yet."
          renderItem={(p) => (
            <View key={p.id} style={[styles.polestarBox, { backgroundColor: colors.surface }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={[sharedStyles.subheading, { flex: 1 }]}>
                  {p.name} ({p.email}) — {p.status.toUpperCase()}
                </Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: colors.primary }]}
                    onPress={() => setEmailTarget({ id: p.id, name: p.name, email: p.email })}
                  >
                    <Text style={styles.smallBtnText}>Send Mail</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: colors.adminAccent }]}
                    onPress={() => setHistoryPolestarId(p.id)}
                  >
                    <Text style={styles.smallBtnText}>Full History</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <Text style={sharedStyles.muted}>Mentees ({p.mentees.length}):</Text>
              {p.mentees.length === 0 ? (
                <Text style={sharedStyles.muted}>No mentees assigned.</Text>
              ) : (
                <View style={styles.menteeWrap}>
                  {p.mentees.map((m) => (
                    <View
                      key={m.id}
                      style={[
                        styles.menteeChip,
                        { backgroundColor: colors.card, borderColor: colors.border },
                      ]}
                    >
                      <Text style={{ fontSize: 13, color: colors.text }}>{m.name}</Text>
                      <TouchableOpacity onPress={() => handleRemoveMentee(p.id, m.id)}>
                        <Text style={{ fontSize: 13, color: colors.danger, fontWeight: '700' }}>
                          ✕
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <TextInput
                  style={[sharedStyles.input, { flex: 1 }]}
                  placeholder="Add mentee name..."
                  placeholderTextColor={colors.muted}
                  value={newMenteeName[p.id] || ''}
                  onChangeText={(txt) => setNewMenteeName((prev) => ({ ...prev, [p.id]: txt }))}
                />
                <TouchableOpacity
                  style={[sharedStyles.button, { backgroundColor: colors.adminAccent }]}
                  onPress={() => handleAddMentee(p.id)}
                >
                  <Text style={sharedStyles.buttonText}>Add</Text>
                </TouchableOpacity>
              </View>
              {menteeMsg[p.id] ? (
                <Text style={{ color: colors.success, fontSize: 12, fontWeight: '600', marginTop: 2 }}>
                  {menteeMsg[p.id]}
                </Text>
              ) : null}
            </View>
          )}
        />
      </View>

      <MentorHistoryModal
        polestarId={historyPolestarId}
        onClose={() => setHistoryPolestarId(null)}
      />

      <SendEmailModal
        polestar={emailTarget}
        onClose={() => setEmailTarget(null)}
        onSent={(text) => {
          setFeedback(text);
          setTimeout(() => setFeedback(null), 3500);
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  rowBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    gap: 10,
  },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
  smallBtnText: { color: '#FFF', fontWeight: '600', fontSize: 12 },
  polestarBox: { padding: 12, borderRadius: 8, gap: 6 },
  menteeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  menteeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
  },
});
