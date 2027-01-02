import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getDatabase, connectDatabaseEmulator } from 'firebase/database';

const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const useEmulators = import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';
const emulatorHost = import.meta.env.VITE_FIREBASE_EMULATOR_HOST || '127.0.0.1';
const authPort = Number(import.meta.env.VITE_FIREBASE_AUTH_PORT || 9099);
const firestorePort = Number(import.meta.env.VITE_FIREBASE_FIRESTORE_PORT || 8080);
const databasePort = Number(import.meta.env.VITE_FIREBASE_DATABASE_PORT || 9000);

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId,
  databaseURL:
    import.meta.env.VITE_FIREBASE_DATABASE_URL ||
    (projectId ? `https://${projectId}-default-rtdb.firebaseio.com` : undefined),
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.databaseURL
);
export const isUsingEmulators = isFirebaseConfigured && useEmulators;

let app = null;
let auth = null;
let db = null;
let rtdb = null;

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  rtdb = getDatabase(app);

  // Guard against Vite HMR re-connecting emulators on module reload
  if (useEmulators && !globalThis.__PULSECHAT_EMULATORS_CONNECTED__) {
    connectAuthEmulator(auth, `http://${emulatorHost}:${authPort}`, {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, emulatorHost, firestorePort);
    connectDatabaseEmulator(rtdb, emulatorHost, databasePort);
    globalThis.__PULSECHAT_EMULATORS_CONNECTED__ = true;
  }
}

export { app, auth, db, rtdb };
