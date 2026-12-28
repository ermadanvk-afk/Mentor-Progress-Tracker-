import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiFetch } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { makeSharedStyles } from '../theme';

type TemplateKey = 'progress_update' | 'session_reminder' | 'lagging_warning';

interface TemplateOption {
  key: TemplateKey;
  label: string;
  start: string;
  end: string;
  subtitle: string;
}

const TEMPLATES: TemplateOption[] = [
  {
    key: 'progress_update',
    label: 'Progress Summary',
    start: '#6D28D9',
    end: '#4F46E5',
    subtitle: 'Full stats & ticket progress',
  },
  {
    key: 'session_reminder',
    label: 'Session Reminder',
    start: '#2563EB',
    end: '#0EA5E9',
    subtitle: 'Nudge for upcoming session',
  },
  {
    key: 'lagging_warning',
    label: 'Lagging Warning',
    start: '#DC2626',
    end: '#EA580C',
    subtitle: 'Alert on overdue/missed tickets',
  },
];

interface PreviewPayload {
  subject: string;
  html_body: string;
  text_body: string;
  recipient_email: string;
  stats: {
    total_sessions: number;
    avg_attendance_pct: number;
    tickets_completed: number;
    tickets_total: number;
    overdue_tickets: { id: number; title: string; due_date: string }[];
    open_tickets: { id: number; title: string; due_date: string }[];
  };
}

interface SendEmailModalProps {
  polestar: { id: number; name: string; email: string } | null;
  initialTemplate?: TemplateKey;
  onClose: () => void;
  onSent?: (message: string) => void;
}

export function SendEmailModal({
  polestar,
  initialTemplate = 'progress_update',
  onClose,
  onSent,
}: SendEmailModalProps) {
  const { colors } = useTheme();
  const sharedStyles = makeSharedStyles(colors);

  const [templateKey, setTemplateKey] = useState<TemplateKey>(initialTemplate);
  const [customNote, setCustomNote] = useState('');
  const [preview, setPreview] = useState<PreviewPayload | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (polestar) {
      setTemplateKey(initialTemplate);
      setCustomNote('');
      setError(null);
    }
  }, [polestar, initialTemplate]);

  useEffect(() => {
    if (!polestar) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoadingPreview(true);
      setError(null);
      apiFetch<PreviewPayload>('/api/admin/emails/preview', {
        method: 'POST',
        body: JSON.stringify({
          polestar_id: polestar.id,
          template_key: templateKey,
          custom_note: customNote.trim() || null,
        }),
      })
        .then((res) => {
          if (!cancelled) setPreview(res);
        })
        .catch((err: any) => {
          if (!cancelled) setError(err.message || 'Could not load email preview');
        })
        .finally(() => {
          if (!cancelled) setLoadingPreview(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [polestar, templateKey, customNote]);

  async function handleSend() {
    if (!polestar) return;
    setSending(true);
    setError(null);
    try {
      await apiFetch('/api/admin/emails/send', {
        method: 'POST',
        body: JSON.stringify({
          polestar_id: polestar.id,
          template_key: templateKey,
          custom_note: customNote.trim() || null,
        }),
      });
      onSent?.(`Email sent to ${polestar.name} (${polestar.email})!`);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to send email');
    } finally {
      setSending(false);
    }
  }

  const activeTpl = TEMPLATES.find((t) => t.key === templateKey) || TEMPLATES[0];

  return (
    <Modal visible={polestar !== null} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.bg, borderColor: colors.border }]}>
          <View
            style={[
              styles.header,
              {
                backgroundColor: activeTpl.start,
                ...(Platform.OS === 'web'
                  ? ({
                      backgroundImage: `linear-gradient(135deg, ${activeTpl.start} 0%, ${activeTpl.end} 100%)`,
                    } as any)
                  : {}),
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>SEND AUTOMATED EMAIL</Text>
              <Text style={styles.headerTitle}>{polestar?.name}</Text>
              <Text style={styles.headerSub}>{polestar?.email}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>Close</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
            {error && (
              <View style={[styles.errBanner, { backgroundColor: colors.dangerBg }]}>
                <Text style={{ color: colors.danger, fontSize: 13, fontWeight: '600' }}>{error}</Text>
              </View>
            )}

            {/* Template Selector */}
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>
                Choose Email Template
              </Text>
              <View style={styles.tplRow}>
                {TEMPLATES.map((t) => {
                  const selected = t.key === templateKey;
                  const webGrad =
                    selected && Platform.OS === 'web'
                      ? ({
                          backgroundImage: `linear-gradient(135deg, ${t.start} 0%, ${t.end} 100%)`,
                        } as any)
                      : null;
                  return (
                    <TouchableOpacity
                      key={t.key}
                      onPress={() => setTemplateKey(t.key)}
                      style={[
                        styles.tplCard,
                        {
                          borderColor: selected ? t.start : colors.border,
                          backgroundColor: selected ? t.start : colors.card,
                        },
                        webGrad,
                      ]}
                    >
                      <Text
                        style={{
                          color: selected ? '#FFFFFF' : colors.text,
                          fontWeight: '700',
                          fontSize: 13,
                        }}
                      >
                        {t.label}
                      </Text>
                      <Text
                        style={{
                          color: selected ? 'rgba(255,255,255,0.88)' : colors.muted,
                          fontSize: 11,
                        }}
                      >
                        {t.subtitle}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Optional Coordinator Note */}
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>
                Optional Personal Note
              </Text>
              <TextInput
                style={[sharedStyles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                multiline
                placeholder="Add a custom message (included inside the email)..."
                placeholderTextColor={colors.muted}
                value={customNote}
                onChangeText={setCustomNote}
              />
            </View>

            {/* Live Preview */}
            <View style={[sharedStyles.card, { padding: 12 }]}>
              <View style={styles.rowBetween}>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>
                  Live Email Preview
                </Text>
                {loadingPreview ? <ActivityIndicator size="small" color={activeTpl.start} /> : null}
              </View>

              {preview ? (
                <>
                  <Text style={sharedStyles.muted}>
                    <Text style={{ fontWeight: '700', color: colors.text }}>Subject: </Text>
                    {preview.subject}
                  </Text>
                  {Platform.OS === 'web' ? (
                    React.createElement('iframe', {
                      title: 'Email Preview',
                      srcDoc: preview.html_body,
                      sandbox: '',
                      style: {
                        width: '100%',
                        height: 430,
                        border: `1px solid ${colors.border}`,
                        borderRadius: 10,
                        backgroundColor: '#F1F5F9',
                      },
                    })
                  ) : (
                    <View
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                      }}
                    >
                      <Text style={{ color: colors.text, fontSize: 13, lineHeight: 20 }}>
                        {preview.text_body}
                      </Text>
                    </View>
                  )}
                </>
              ) : null}
            </View>

            {/* Action Buttons */}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={[
                  sharedStyles.button,
                  {
                    flex: 1,
                    backgroundColor: activeTpl.start,
                    opacity: sending || loadingPreview ? 0.65 : 1,
                  },
                ]}
                disabled={sending || loadingPreview}
                onPress={handleSend}
              >
                {sending ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={sharedStyles.buttonText}>Send Update Email</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  sharedStyles.button,
                  { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
                ]}
                onPress={onClose}
                disabled={sending}
              >
                <Text style={{ color: colors.text, fontWeight: '600', fontSize: 14 }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  sheet: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '92%',
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    gap: 12,
  },
  kicker: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
  },
  headerSub: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
  },
  closeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  errBanner: {
    padding: 10,
    borderRadius: 8,
  },
  tplRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tplCard: {
    flex: 1,
    minWidth: 150,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 2,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
