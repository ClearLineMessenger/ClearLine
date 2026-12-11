import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type UserCredential,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { recordAppIssue } from './autoDiagnostics';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const rawDatabaseId = firebaseConfig.firestoreDatabaseId?.trim();
const databaseId =
  rawDatabaseId && rawDatabaseId !== '(default)' ? rawDatabaseId : undefined;

let dbInstance: Firestore;
try {
  const persistentSettings = {
    experimentalAutoDetectLongPolling: true,
    ignoreUndefinedProperties: true,
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  };
  dbInstance = databaseId
    ? initializeFirestore(app, persistentSettings, databaseId)
    : initializeFirestore(app, persistentSettings);
} catch {
  try {
    const memorySettings = {
      experimentalAutoDetectLongPolling: true,
      ignoreUndefinedProperties: true,
      localCache: memoryLocalCache(),
    };
    dbInstance = databaseId
      ? initializeFirestore(app, memorySettings, databaseId)
      : initializeFirestore(app, memorySettings);
  } catch {
    dbInstance = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
  }
}

export const db = dbInstance;
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let activePopupSignInPromise: Promise<UserCredential | null> | null = null;
let activeSignOutPromise: Promise<void> | null = null;
let prewarmedAuthResolver = false;

export function prewarmGoogleAuthPopup(): void {
  if (prewarmedAuthResolver || typeof window === 'undefined') return;
  prewarmedAuthResolver = true;
  try {
    const internalAuth = auth as unknown as {
      _popupRedirectResolver?: {
        _initialize?: (authInstance: unknown) => Promise<unknown>;
      };
    };
    void internalAuth._popupRedirectResolver?._initialize?.(auth)?.catch(() => undefined);
  } catch {
    // Ignore proactive resolver warmup errors
  }
}

export function isFirebaseAuthPopupRaceError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  return (
    message.includes('Pending promise was never set') ||
    message.includes('INTERNAL ASSERTION FAILED') ||
    code === 'auth/cancelled-popup-request'
  );
}

export async function signInWithGooglePopup(): Promise<UserCredential | null> {
  if (activePopupSignInPromise) {
    return activePopupSignInPromise;
  }
  if (activeSignOutPromise) {
    await activeSignOutPromise.catch(() => undefined);
  }

  const runSignIn = async (): Promise<UserCredential | null> => {
    try {
      return await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
    } catch (error) {
      if (isFirebaseAuthPopupRaceError(error)) {
        // Give Firebase Auth a brief moment to settle in case signInWithIdp succeeded
        // just before PopupOperation cleaned up its pending promise.
        await new Promise((resolve) => setTimeout(resolve, 250));
        if (auth.currentUser) {
          return null;
        }
      }
      throw error;
    }
  };

  const promise = runSignIn().finally(() => {
    if (activePopupSignInPromise === promise) {
      activePopupSignInPromise = null;
    }
  });
  activePopupSignInPromise = promise;
  return promise;
}

export async function signOutAuth(): Promise<void> {
  if (activeSignOutPromise) {
    return activeSignOutPromise;
  }
  const promise = signOut(auth).finally(() => {
    if (activeSignOutPromise === promise) {
      activeSignOutPromise = null;
    }
  });
  activeSignOutPromise = promise;
  return promise;
}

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

export function isFirestoreUnavailableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  if (code === 'unavailable') return true;
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('code=unavailable')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const message = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: message,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  recordAppIssue({
    category: 'firebase',
    severity: message.toLowerCase().includes('permission') ? 'warning' : 'critical',
    title: `Cloud sync ${operationType} error${path ? ` (${path.split('/')[0]})` : ''}`,
    detail: message,
    suggestedFix: 'Verify your login session or click Re-check Sync.',
    fixActionId: 'retry_firestore',
    fixLabel: 'Re-check Sync',
  });
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      console.warn('Firestore connection check: backend temporarily unreachable, offline cache active.');
      recordAppIssue({
        category: 'network',
        severity: 'warning',
        title: 'Cloud database temporarily offline',
        detail: 'Local offline cache is active and will sync automatically when reachable.',
        suggestedFix: 'Check internet connectivity and tap Re-check Sync.',
        fixActionId: 'retry_firestore',
        fixLabel: 'Re-check Sync',
      });
      return false;
    }
    return true;
  }
}

void testConnection();
