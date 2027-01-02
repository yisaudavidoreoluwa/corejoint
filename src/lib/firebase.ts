import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from 'firebase/analytics';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';

interface FirebaseClientConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  measurementId?: string;
}

const DEFAULT_FIREBASE_CONFIG: FirebaseClientConfig = {
  apiKey: 'AIzaSyCtpmt9QmS_B6VlDjAQPevr2A1R1_t1TRs',
  authDomain: 'corejoint.firebaseapp.com',
  projectId: 'corejoint',
  storageBucket: 'corejoint.firebasestorage.app',
  messagingSenderId: '819870088484',
  appId: '1:819870088484:web:72720b455be443e3b9c7b1',
  measurementId: 'G-LCTPV29SYQ',
};

function loadFirebaseConfig(): FirebaseClientConfig {
  const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const envAppId = import.meta.env.VITE_FIREBASE_APP_ID;
  const envAuthDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;

  if (envApiKey && envProjectId && envAppId && envAuthDomain) {
    return {
      apiKey: envApiKey,
      projectId: envProjectId,
      appId: envAppId,
      authDomain: envAuthDomain,
      firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID || undefined,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || undefined,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined,
      measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || undefined,
    };
  }

  // Optional local config provided by AI Studio (gitignored so it is not pushed to GitHub)
  const localModules = import.meta.glob<{ default?: FirebaseClientConfig } & FirebaseClientConfig>(
    '../../firebase-applet-config.json',
    { eager: true },
  );
  const loaded = Object.values(localModules)[0];
  const candidate = loaded?.default ?? loaded;
  if (candidate?.apiKey && candidate?.projectId && candidate?.appId && candidate?.authDomain) {
    return envAuthDomain ? { ...candidate, authDomain: envAuthDomain } : candidate;
  }

  return envAuthDomain
    ? { ...DEFAULT_FIREBASE_CONFIG, authDomain: envAuthDomain }
    : DEFAULT_FIREBASE_CONFIG;
}

const resolvedConfig = loadFirebaseConfig();
const app = initializeApp(resolvedConfig);

export const firebaseProjectId = resolvedConfig.projectId;
export const isFirebaseConfigured = Boolean(app);
export const db: Firestore = resolvedConfig.firestoreDatabaseId
  ? initializeFirestore(app, { experimentalAutoDetectLongPolling: true }, resolvedConfig.firestoreDatabaseId)
  : initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
export const auth: Auth = getAuth(app);
export let analytics: Analytics | null = null;

if (typeof window !== 'undefined' && resolvedConfig.measurementId) {
  isAnalyticsSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      // Gracefully skip analytics in unsupported/ad-blocked environments
    });
}

const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string })?.code || '';
  const safePath = path ? path.split('/').slice(0, 2).join('/') : 'database';
  if (code === 'unavailable') {
    console.warn('Firestore unavailable:', { operationType, path: safePath });
    throw new Error('Unable to reach cloud sync right now. Please enable Firestore or check your connection.');
  }
  console.error('Firestore operation failed:', { operationType, path: safePath, code: code || 'unknown' });

  if (code === 'permission-denied' || rawMessage.toLowerCase().includes('insufficient permissions')) {
    if (auth?.currentUser && !auth.currentUser.emailVerified) {
      throw new Error('Please verify your email address before posting or saving changes.');
    }
    throw new Error('You do not have permission to perform this action.');
  }
  if (code === 'unauthenticated') {
    throw new Error('Please sign in and verify your email to continue.');
  }
  if (code === 'resource-exhausted') {
    throw new Error('Service is busy right now. Please try again shortly.');
  }
  throw new Error('Unable to save your changes right now. Please try again.');
}

export async function testConnection(): Promise<boolean> {
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch {
    return false;
  }
}

export async function signInWithGoogle() {
  if (!auth) {
    throw new Error('Firebase is not configured. Add VITE_FIREBASE_* variables or firebase-applet-config.json.');
  }
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithEmail(email: string, password: string) {
  if (!auth) {
    throw new Error('Firebase is not configured. Add VITE_FIREBASE_* variables or firebase-applet-config.json.');
  }
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpWithEmail(email: string, password: string, displayName: string) {
  if (!auth) {
    throw new Error('Firebase is not configured. Add VITE_FIREBASE_* variables or firebase-applet-config.json.');
  }
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = displayName.trim();
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName });
  }
  return cred;
}

export async function resetUserPassword(email: string) {
  if (!auth) {
    throw new Error('Firebase is not configured. Add VITE_FIREBASE_* variables or firebase-applet-config.json.');
  }
  return sendPasswordResetEmail(auth, email.trim());
}

export async function sendVerificationEmail(user?: User | null) {
  const target = user ?? auth?.currentUser;
  if (!target) {
    throw new Error('Please sign in first to send a verification email.');
  }
  return sendEmailVerification(target);
}

export async function signOutUser() {
  if (!auth) return;
  return signOut(auth);
}
