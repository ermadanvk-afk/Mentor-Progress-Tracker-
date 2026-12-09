import { getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

const firebaseApiKey = process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '';
const firebaseAuthDomain = process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || '';

export const isFirebaseConfigured = Boolean(firebaseApiKey && firebaseAuthDomain);

export async function signInWithFirebaseGooglePopup(): Promise<string> {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase Web config is not set in frontend/.env.');
  }
  const app =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({
          apiKey: firebaseApiKey,
          authDomain: firebaseAuthDomain,
        });

  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.idToken) {
    throw new Error('Google ID token was not returned by Firebase.');
  }
  return credential.idToken;
}
