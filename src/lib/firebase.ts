import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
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

function loadFirebaseConfig(): FirebaseClientConfig | null {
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
    return candidate;
  }

  return null;
}

const resolvedConfig = loadFirebaseConfig();
const app = resolvedConfig ? initializeApp(resolvedConfig) : null;

export const isFirebaseConfigured = Boolean(app);
export const db: Firestore = app
  ? (resolvedConfig?.firestoreDatabaseId
      ? getFirestore(app, resolvedConfig.firestoreDatabaseId)
      : getFirestore(app))
  : (null as unknown as Firestore);
export const auth: Auth = app ? getAuth(app) : (null as unknown as Auth);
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
  console.error('Firestore operation failed:', { operationType, path: safePath, code: code || 'unknown' });

  if (code === 'permission-denied' || rawMessage.toLowerCase().includes('insufficient permissions')) {
    throw new Error('You do not have permission to perform this action.');
  }
  if (code === 'unauthenticated') {
    throw new Error('Please sign in and verify your email to continue.');
  }
  if (code === 'resource-exhausted') {
    throw new Error('Service is busy right now. Please try again shortly.');
  }
  if (code === 'unavailable') {
    throw new Error('Unable to reach cloud sync right now. Please check your connection.');
  }
  throw new Error('Unable to save your changes right now. Please try again.');
}

export async function testConnection(): Promise<void> {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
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

export async function signOutUser() {
  if (!auth) return;
  return signOut(auth);
}

if (db) {
  testConnection();
}
