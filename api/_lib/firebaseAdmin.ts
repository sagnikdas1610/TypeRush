import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getFirebaseAdminEnv } from './env.js';

function getOrInitializeAdminApp(): App {
  const existing = getApps()[0];
  if (existing) {
    return existing;
  }

  const env = getFirebaseAdminEnv();
  return initializeApp({
    credential: cert({
      projectId: env.projectId,
      clientEmail: env.clientEmail,
      privateKey: env.privateKey,
    }),
  });
}

export function getAdminAuth(): Auth {
  return getAuth(getOrInitializeAdminApp());
}

export function getAdminFirestore(): Firestore {
  return getFirestore(getOrInitializeAdminApp());
}
