import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  doc,
  enableNetwork,
  Firestore,
  getDocFromServer,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    'AIzaSyBt1q5u20YBS1IfcdYYsUp-JL9vdu9y5-4',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    'endoc-106db.firebaseapp.com',
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID ||
    'endoc-106db',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    'endoc-106db.firebasestorage.app',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    '1068814440897',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    '1:1068814440897:web:9bed98406624c56d08f740',
};

const databaseId = import.meta.env.VITE_FIREBASE_DATABASE_ID || 'default';

const app = initializeApp(firebaseConfig);

// 1) Multi-tab IndexedDB persistent cache:
//    - Deduplicates listeners across multiple open tabs (N tabs = 1 backend stream).
//    - Resumes watch streams after F5 refresh via resume tokens (0 server reads for unchanged docs).
//    - Serves immutable photos/messages/auditLogs from local IndexedDB with 0 server reads.
// 2) Forced HTTP long-polling with 20s timeout in browsers avoids 10s WebChannel stalls behind proxies.
function createFirestoreInstance(): Firestore {
  if (typeof window === 'undefined') {
    return initializeFirestore(app, {}, databaseId);
  }
  const transportSettings = {
    experimentalForceLongPolling: true,
    experimentalLongPollingOptions: { timeoutSeconds: 20 },
  };
  try {
    return initializeFirestore(
      app,
      {
        ...transportSettings,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      databaseId
    );
  } catch {
    return initializeFirestore(
      app,
      {
        ...transportSettings,
        localCache: memoryLocalCache(),
      },
      databaseId
    );
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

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
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const CONN_PROBE_STORAGE_KEY = 'endoc_fs_conn_ok_v1';
const CONN_PROBE_TTL_MS = 15 * 60 * 1000;
let connectionProbeInFlight = false;
let deferredProbeWaiting = false;
let onlineRetryTimer: number | null = null;

function isTabVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState === 'visible';
}

function hasRecentHealthyProbe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(CONN_PROBE_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < CONN_PROBE_TTL_MS;
  } catch {
    return false;
  }
}

function markHealthyProbe(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(CONN_PROBE_STORAGE_KEY, String(Date.now()));
  } catch {
    // sessionStorage unavailable
  }
}

function clearHealthyProbe(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(CONN_PROBE_STORAGE_KEY);
  } catch {
    // sessionStorage unavailable
  }
}

function scheduleProbeWhenVisible(): void {
  if (typeof document === 'undefined' || deferredProbeWaiting) return;
  deferredProbeWaiting = true;
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return;
    deferredProbeWaiting = false;
    document.removeEventListener('visibilitychange', onVisible);
    void testConnection();
  };
  document.addEventListener('visibilitychange', onVisible);
}

async function testConnection(isRetry = false, force = false): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  if (!isTabVisible()) {
    scheduleProbeWhenVisible();
    return;
  }
  if (!isRetry && !force && hasRecentHealthyProbe()) {
    return;
  }
  if (!isRetry && connectionProbeInFlight) {
    return;
  }
  connectionProbeInFlight = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    markHealthyProbe();
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      clearHealthyProbe();
      if (!isRetry) {
        await enableNetwork(db).catch(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, 2500));
        if (
          isTabVisible() &&
          (typeof navigator === 'undefined' || navigator.onLine !== false)
        ) {
          await testConnection(true, true);
        }
        return;
      }
      console.error('Please check your Firebase configuration.');
    } else {
      // Any server-side response (including permission-denied) proves backend connectivity is healthy.
      markHealthyProbe();
    }
  } finally {
    if (!isRetry) {
      connectionProbeInFlight = false;
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    if (onlineRetryTimer !== null) {
      window.clearTimeout(onlineRetryTimer);
    }
    // Wait briefly so Wi-Fi/DNS stabilizes after sleep or reconnection before opening Watch stream.
    onlineRetryTimer = window.setTimeout(() => {
      onlineRetryTimer = null;
      if (!isTabVisible()) {
        scheduleProbeWhenVisible();
        return;
      }
      void enableNetwork(db)
        .then(() => testConnection(false, true))
        .catch(() => undefined);
    }, 800);
  });
}

void testConnection();
