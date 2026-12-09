import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/context/ThemeContext';
import { isFirebaseConfigured, signInWithFirebaseGooglePopup } from '../../src/firebase';
import { makeSharedStyles } from '../../src/theme';

WebBrowser.maybeCompleteAuthSession();

const DEV_AUTH_ENABLED = process.env.EXPO_PUBLIC_DEV_AUTH === 'true';

export default function LoginScreen() {
  const { loginWithGoogleToken, loginDev, requestAccess } = useAuth();
  const { colors, isDark, toggleTheme } = useTheme();
  const sharedStyles = makeSharedStyles(colors);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!statusMsg && !errorMsg) return;
    const t = setTimeout(() => {
      setStatusMsg(null);
      setErrorMsg(null);
    }, 5000);
    return () => clearTimeout(t);
  }, [statusMsg, errorMsg]);

  // Access request state when Gmail is not pre-approved
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqEmail, setReqEmail] = useState('');
  const [reqName, setReqName] = useState('');
  const [reqNote, setReqNote] = useState('');

  // Dev login fields
  const [devEmail, setDevEmail] = useState('coordinator@gmail.com');

  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || 'placeholder',
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || undefined,
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || undefined,
    redirectUri:
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? window.location.origin
        : undefined,
    selectAccount: true,
    extraParams: { prompt: 'select_account' },
  });

  useEffect(() => {
    if (response?.type === 'success') {
      const idToken = response.params?.id_token;
      if (idToken) {
        setBusy(true);
        setErrorMsg(null);
        loginWithGoogleToken(idToken)
          .then((res) => {
            if (res.status !== 'approved') {
              setStatusMsg(res.message || `Account status: ${res.status}`);
              if (res.status === 'pending_approval') {
                setShowRequestForm(true);
              }
            }
          })
          .catch((err) => setErrorMsg(err.message))
          .finally(() => setBusy(false));
      }
    }
  }, [response, loginWithGoogleToken]);

  async function handleGooglePress() {
    if (Platform.OS === 'web' && isFirebaseConfigured) {
      setBusy(true);
      setErrorMsg(null);
      setStatusMsg(null);
      try {
        const idToken = await signInWithFirebaseGooglePopup();
        const res = await loginWithGoogleToken(idToken);
        if (res.status !== 'approved') {
          setStatusMsg(res.message || `Account status: ${res.status}`);
          if (res.status === 'pending_approval') {
            setShowRequestForm(true);
          }
        }
      } catch (err: any) {
        setErrorMsg(err.message || 'Google sign-in failed');
      } finally {
        setBusy(false);
      }
      return;
    }
    await promptAsync();
  }

  async function handleDevSignIn(emailToUse: string) {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await loginDev(emailToUse.trim());
      if (res.status !== 'approved') {
        setStatusMsg(res.message || `Status: ${res.status}`);
        if (res.status === 'pending_approval') {
          setReqEmail(emailToUse.trim());
          setShowRequestForm(true);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Sign in failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestSubmit() {
    if (!reqEmail.trim() || !reqName.trim()) {
      setErrorMsg('Please enter both your Gmail and full name.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await requestAccess(reqEmail.trim(), reqName.trim(), reqNote.trim() || undefined);
      setStatusMsg('Approval request sent to the Coordinator! You can sign in once approved.');
      setShowRequestForm(false);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit request');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={sharedStyles.screen} contentContainerStyle={styles.center}>
      <View style={[sharedStyles.card, styles.box]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[styles.title, { color: colors.text, flex: 1 }]}>Polestar Progress Tracker</Text>
          <TouchableOpacity
            onPress={toggleTheme}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 8,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text }}>
              {isDark ? '☀️ Light' : '🌙 Dark'}
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={sharedStyles.muted}>
          Sign in with your pre-registered Gmail account to access your dashboard.
        </Text>

        {errorMsg && (
          <View style={[styles.banner, { backgroundColor: colors.dangerBg }]}>
            <Text style={{ color: colors.danger, fontSize: 13 }}>{errorMsg}</Text>
          </View>
        )}

        {statusMsg && (
          <View style={[styles.banner, { backgroundColor: colors.warningBg }]}>
            <Text style={{ color: colors.warning, fontSize: 13 }}>{statusMsg}</Text>
          </View>
        )}

        <TouchableOpacity
          style={[
            sharedStyles.button,
            {
              opacity:
                (!(Platform.OS === 'web' && isFirebaseConfigured) && !request) || busy
                  ? 0.65
                  : 1,
            },
          ]}
          disabled={(!(Platform.OS === 'web' && isFirebaseConfigured) && !request) || busy}
          onPress={handleGooglePress}
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={sharedStyles.buttonText}>Sign in with Google</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setShowRequestForm((v) => !v)}>
          <Text style={[styles.link, { color: colors.primary }]}>
            {showRequestForm ? 'Hide approval request form' : 'Not registered yet? Request Admin Approval'}
          </Text>
        </TouchableOpacity>

        {showRequestForm && (
          <View style={[styles.subCard, { borderTopColor: colors.border }]}>
            <Text style={sharedStyles.subheading}>Request Access</Text>
            <TextInput
              style={sharedStyles.input}
              placeholder="Your Gmail (e.g. mentor@gmail.com)"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              keyboardType="email-address"
              value={reqEmail}
              onChangeText={setReqEmail}
            />
            <TextInput
              style={sharedStyles.input}
              placeholder="Full Name"
              placeholderTextColor={colors.muted}
              value={reqName}
              onChangeText={setReqName}
            />
            <TextInput
              style={sharedStyles.input}
              placeholder="Optional note (e.g. Batch / Group)"
              placeholderTextColor={colors.muted}
              value={reqNote}
              onChangeText={setReqNote}
            />
            <TouchableOpacity style={sharedStyles.button} onPress={handleRequestSubmit} disabled={busy}>
              <Text style={sharedStyles.buttonText}>Submit Approval Request</Text>
            </TouchableOpacity>
          </View>
        )}

        {DEV_AUTH_ENABLED && (
          <View style={[styles.subCard, { borderTopColor: colors.border }]}>
            <Text style={sharedStyles.subheading}>Local Dev Quick Sign-In</Text>
            <TextInput
              style={sharedStyles.input}
              placeholder="Enter email"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              value={devEmail}
              onChangeText={setDevEmail}
            />
            <TouchableOpacity
              style={[sharedStyles.button, { backgroundColor: colors.primary }]}
              onPress={() => handleDevSignIn(devEmail)}
              disabled={busy}
            >
              <Text style={sharedStyles.buttonText}>Dev Sign In</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  box: {
    width: '100%',
    maxWidth: 440,
    gap: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  banner: {
    padding: 10,
    borderRadius: 8,
  },
  link: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 4,
  },
  subCard: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 10,
  },
});
