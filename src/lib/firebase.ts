import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  doc,
  enableNetwork,
  getDocFromServer,
  initializeFirestore,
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

// Force HTTP long-polling in browsers so corporate proxies, antivirus HTTPS inspection,
// and iframe networks that buffer WebChannel streams never stall for 10s into offline mode.
export const db = initializeFirestore(
  app,
  typeof window !== 'undefined'
    ? {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 20 },
      }
    : {},
  databaseId
);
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

let connectionProbeInFlight = false;

async function testConnection(isRetry = false): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  if (!isRetry && connectionProbeInFlight) {
    return;
  }
  connectionProbeInFlight = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      if (!isRetry) {
        await enableNetwork(db).catch(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, 2500));
        if (typeof navigator === 'undefined' || navigator.onLine !== false) {
          await testConnection(true);
        }
        return;
      }
      console.error('Please check your Firebase configuration.');
    }
  } finally {
    if (!isRetry) {
      connectionProbeInFlight = false;
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void enableNetwork(db)
      .then(() => testConnection())
      .catch(() => undefined);
  });
}

void testConnection();
