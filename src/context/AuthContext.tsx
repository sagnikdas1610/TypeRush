import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  updateProfile as firebaseUpdateProfile,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  UserProfile,
  UserSettings,
  DEFAULT_USER_SETTINGS,
  TypingResultRecord,
  DailyActivityRecord,
  PerformanceReceiptRecord,
  DifficultyLevel,
  PassageCategory,
  TypingMode,
} from '../types';

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  isFallbackSession?: boolean;
}

interface StoredLocalAccount {
  uid: string;
  email: string;
  displayName: string;
  passwordHash: string;
  photoURL: string;
  createdAtIso: string;
}

interface StoredUserDataBundle {
  profile: UserProfile;
  results: Array<Omit<TypingResultRecord, 'createdAt'> & { createdAtIso: string }>;
  dailyActivities: Array<Omit<DailyActivityRecord, 'updatedAt'> & { updatedAtIso: string }>;
  receipts: Array<
    Omit<PerformanceReceiptRecord, 'createdAt' | 'updatedAt'> & {
      createdAtIso: string;
      updatedAtIso?: string;
    }
  >;
}

const LOCAL_ACCOUNTS_KEY = 'typerush_local_accounts_v1';
const ACTIVE_SESSION_KEY = 'typerush_active_session_v1';
const PUBLIC_RECEIPTS_LOCAL_KEY = 'typerush_public_receipts_v1';

function getUserBundleKey(uid: string): string {
  return `typerush_user_bundle_v1_${uid}`;
}

function simpleHashPassword(pw: string): string {
  let hash = 5381;
  for (let i = 0; i < pw.length; i++) {
    hash = (hash * 33) ^ pw.charCodeAt(i);
  }
  return `trh_${(hash >>> 0).toString(16)}`;
}

function loadLocalAccounts(): Record<string, StoredLocalAccount> {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalAccounts(accounts: Record<string, StoredLocalAccount>): void {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage quota errors
  }
}

function savePublicReceiptLocally(receipt: PerformanceReceiptRecord): void {
  try {
    const raw = localStorage.getItem(PUBLIC_RECEIPTS_LOCAL_KEY);
    const map: Record<string, unknown> = raw ? JSON.parse(raw) : {};
    if (receipt.isPublic) {
      map[receipt.receiptId] = {
        ...receipt,
        uid: undefined,
        createdAtIso: receipt.createdAt.toISOString(),
      };
    } else {
      delete map[receipt.receiptId];
    }
    localStorage.setItem(PUBLIC_RECEIPTS_LOCAL_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

interface AuthContextValue {
  user: AppUser | null;
  profile: UserProfile | null;
  results: TypingResultRecord[];
  dailyActivities: DailyActivityRecord[];
  receipts: PerformanceReceiptRecord[];
  loading: boolean;
  isUsingLocalFallback: boolean;
  signInWithGoogle: (fallbackHint?: { email?: string; displayName?: string }) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateUserSettings: (partialSettings: Partial<UserSettings>) => Promise<void>;
  updateUserProfileInfo: (displayName: string, leaderboardOptIn: boolean) => Promise<void>;
  toggleReceiptPublicAccess: (receiptId: string, makePublic: boolean) => Promise<void>;
  recordTypingResult: (payload: {
    correctCharacters: number;
    incorrectCharacters: number;
    totalKeystrokes: number;
    elapsedSeconds: number;
    duration: number;
    difficulty: DifficultyLevel;
    category: PassageCategory;
    mode: TypingMode;
  }) => Promise<{
    wpm: number;
    rawWpm: number;
    accuracy: number;
    isNewPersonalBest: boolean;
    previousBestWpm: number;
    receipt: PerformanceReceiptRecord;
  }>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function sanitizeDisplayName(name: string | null | undefined, email?: string | null): string {
  const raw = (name || '').trim();
  if (raw.length >= 1) {
    return raw.slice(0, 80);
  }
  if (email && email.includes('@')) {
    return email.split('@')[0].slice(0, 80) || 'Typist';
  }
  return 'Typist';
}

function getLocalDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isDomainOrProviderConfigError(err: unknown): boolean {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'auth/unauthorized-domain' ||
    code === 'auth/operation-not-allowed' ||
    code === 'auth/configuration-not-found' ||
    code === 'auth/popup-blocked' ||
    msg.includes('auth/unauthorized-domain') ||
    msg.includes('auth/operation-not-allowed')
  );
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [results, setResults] = useState<TypingResultRecord[]>([]);
  const [dailyActivities, setDailyActivities] = useState<DailyActivityRecord[]>([]);
  const [receipts, setReceipts] = useState<PerformanceReceiptRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const persistUserBundleLocally = useCallback(
    (
      uid: string,
      nextProfile: UserProfile,
      nextResults: TypingResultRecord[],
      nextActivities: DailyActivityRecord[],
      nextReceipts: PerformanceReceiptRecord[]
    ) => {
      try {
        const bundle: StoredUserDataBundle = {
          profile: nextProfile,
          results: nextResults.map((r) => ({
            ...r,
            createdAtIso: r.createdAt.toISOString(),
          })),
          dailyActivities: nextActivities.map((a) => ({
            ...a,
            updatedAtIso: a.updatedAt.toISOString(),
          })),
          receipts: nextReceipts.map((rc) => ({
            ...rc,
            createdAtIso: rc.createdAt.toISOString(),
            updatedAtIso: rc.updatedAt ? rc.updatedAt.toISOString() : rc.createdAt.toISOString(),
          })),
        };
        localStorage.setItem(getUserBundleKey(uid), JSON.stringify(bundle));
      } catch {
        // ignore storage quota errors
      }
    },
    []
  );

  const hydrateUserBundleFromLocal = useCallback((appUser: AppUser) => {
    try {
      const raw = localStorage.getItem(getUserBundleKey(appUser.uid));
      if (raw) {
        const parsed = JSON.parse(raw) as StoredUserDataBundle;
        const hydratedProfile: UserProfile = {
          uid: appUser.uid,
          displayName: sanitizeDisplayName(
            parsed.profile?.displayName || appUser.displayName,
            appUser.email
          ),
          email: (parsed.profile?.email || appUser.email || '').slice(0, 254),
          photoURL: (parsed.profile?.photoURL || appUser.photoURL || '').slice(0, 500),
          createdAt: parsed.profile?.createdAt || new Date(),
          updatedAt: parsed.profile?.updatedAt || new Date(),
          leaderboardOptIn:
            typeof parsed.profile?.leaderboardOptIn === 'boolean'
              ? parsed.profile.leaderboardOptIn
              : true,
          settings: {
            ...DEFAULT_USER_SETTINGS,
            ...(parsed.profile?.settings || {}),
          },
        };
        const hydratedResults: TypingResultRecord[] = (parsed.results || []).map((r) => ({
          ...r,
          createdAt: r.createdAtIso ? new Date(r.createdAtIso) : new Date(),
        }));
        const hydratedActivities: DailyActivityRecord[] = (parsed.dailyActivities || []).map(
          (a) => ({
            ...a,
            updatedAt: a.updatedAtIso ? new Date(a.updatedAtIso) : new Date(),
          })
        );
        const hydratedReceipts: PerformanceReceiptRecord[] = (parsed.receipts || []).map((rc) => ({
          ...rc,
          createdAt: rc.createdAtIso ? new Date(rc.createdAtIso) : new Date(),
          updatedAt: rc.updatedAtIso ? new Date(rc.updatedAtIso) : new Date(),
        }));

        setProfile(hydratedProfile);
        setResults(hydratedResults);
        setDailyActivities(hydratedActivities);
        setReceipts(hydratedReceipts);

        // Also sync public receipts and leaderboard to backend cache on hydrate
        hydratedReceipts.forEach((rc) => {
          if (rc.isPublic) {
            fetch('/api/receipts/publish', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...rc,
                issuedAtIso: rc.createdAt.toISOString(),
              }),
            }).catch(() => {});
          }
        });

        if (hydratedProfile.leaderboardOptIn && hydratedResults.length > 0) {
          const bestWpm = hydratedResults.reduce((max, r) => Math.max(max, r.wpm), 0);
          const avgAcc =
            Math.round(
              (hydratedResults.reduce((sum, r) => sum + r.accuracy, 0) / hydratedResults.length) *
                10
            ) / 10;
          fetch('/api/leaderboard/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              uid: appUser.uid,
              displayName: hydratedProfile.displayName,
              bestWpm,
              averageAccuracy: avgAcc,
              testsCompleted: hydratedResults.length,
              optedIn: true,
            }),
          }).catch(() => {});
        }
        return;
      }
    } catch {
      // fall through to default initialization
    }

    const defaultProfile: UserProfile = {
      uid: appUser.uid,
      displayName: sanitizeDisplayName(appUser.displayName, appUser.email),
      email: (appUser.email || '').slice(0, 254),
      photoURL: (appUser.photoURL || '').slice(0, 500),
      createdAt: new Date(),
      updatedAt: new Date(),
      leaderboardOptIn: true,
      settings: DEFAULT_USER_SETTINGS,
    };
    setProfile(defaultProfile);
    setResults([]);
    setDailyActivities([]);
    setReceipts([]);
    persistUserBundleLocally(appUser.uid, defaultProfile, [], [], []);
  }, [persistUserBundleLocally]);

  // Sync theme class on document.documentElement
  useEffect(() => {
    const activeTheme = profile?.settings?.theme || 'dark';
    const root = document.documentElement;
    if (activeTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [profile?.settings?.theme]);

  // Listen to Firebase Auth state OR restore fallback session
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser: User | null) => {
      if (firebaseUser) {
        const mappedUser: AppUser = {
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: firebaseUser.displayName,
          photoURL: firebaseUser.photoURL,
          isFallbackSession: false,
        };
        setUser(mappedUser);
        hydrateUserBundleFromLocal(mappedUser);

        // Ensure user profile document exists in Firestore
        const userDocRef = doc(db, 'users', firebaseUser.uid);
        try {
          const snap = await getDoc(userDocRef);
          if (!snap.exists()) {
            const initialProfile = {
              uid: firebaseUser.uid,
              displayName: sanitizeDisplayName(firebaseUser.displayName, firebaseUser.email),
              email: (firebaseUser.email || '').slice(0, 254),
              photoURL: (firebaseUser.photoURL || '').slice(0, 500),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
              leaderboardOptIn: true,
              settings: DEFAULT_USER_SETTINGS,
            };
            await setDoc(userDocRef, initialProfile);
          }
        } catch (err) {
          console.warn('Firestore profile init warning:', err);
        }
        setLoading(false);
        return;
      }

      // Check if an active local fallback session exists
      try {
        const savedSessionRaw = localStorage.getItem(ACTIVE_SESSION_KEY);
        if (savedSessionRaw) {
          const parsedSession = JSON.parse(savedSessionRaw) as AppUser;
          if (parsedSession && parsedSession.uid) {
            const fallbackUser: AppUser = {
              ...parsedSession,
              isFallbackSession: true,
            };
            setUser(fallbackUser);
            hydrateUserBundleFromLocal(fallbackUser);
            setLoading(false);
            return;
          }
        }
      } catch {
        // ignore
      }

      setUser(null);
      setProfile(null);
      setResults([]);
      setDailyActivities([]);
      setReceipts([]);
      setLoading(false);
    });

    return () => unsubscribeAuth();
  }, [hydrateUserBundleFromLocal]);

  // Subscribe to Firestore collections ONLY when authenticated with real Firebase Auth
  useEffect(() => {
    if (!user || user.isFallbackSession || !auth.currentUser) return;

    const userDocRef = doc(db, 'users', user.uid);
    const unsubProfile = onSnapshot(
      userDocRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setProfile({
            uid: data.uid,
            displayName: data.displayName || 'Typist',
            email: data.email || '',
            photoURL: data.photoURL || '',
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
            leaderboardOptIn: Boolean(data.leaderboardOptIn),
            settings: {
              ...DEFAULT_USER_SETTINGS,
              ...(data.settings || {}),
            },
          });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
      }
    );

    const resultsQuery = query(collection(db, 'typingResults'), where('uid', '==', user.uid));
    const unsubResults = onSnapshot(
      resultsQuery,
      (snapshot) => {
        const parsed: TypingResultRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          const createdTs = data.createdAt as Timestamp | undefined;
          return {
            id: d.id,
            uid: data.uid,
            wpm: Number(data.wpm) || 0,
            rawWpm: Number(data.rawWpm) || 0,
            accuracy: Number(data.accuracy) || 0,
            correctCharacters: Number(data.correctCharacters) || 0,
            incorrectCharacters: Number(data.incorrectCharacters) || 0,
            duration: Number(data.duration) || 60,
            difficulty: data.difficulty || 'Medium',
            category: data.category || 'General Knowledge',
            mode: data.mode || 'Time Challenge',
            createdAt: createdTs?.toDate ? createdTs.toDate() : new Date(),
          };
        });
        parsed.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        setResults(parsed);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'typingResults');
      }
    );

    const activityQuery = query(collection(db, 'dailyActivity'), where('uid', '==', user.uid));
    const unsubActivity = onSnapshot(
      activityQuery,
      (snapshot) => {
        const parsed: DailyActivityRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          const updatedTs = data.updatedAt as Timestamp | undefined;
          return {
            id: d.id,
            uid: data.uid,
            date: data.date,
            testsCompleted: Number(data.testsCompleted) || 0,
            practiceTime: Number(data.practiceTime) || 0,
            wordsTyped: Number(data.wordsTyped) || 0,
            updatedAt: updatedTs?.toDate ? updatedTs.toDate() : new Date(),
          };
        });
        parsed.sort((a, b) => a.date.localeCompare(b.date));
        setDailyActivities(parsed);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'dailyActivity');
      }
    );

    const receiptsQuery = query(collection(db, 'receipts'), where('uid', '==', user.uid));
    const unsubReceipts = onSnapshot(
      receiptsQuery,
      (snapshot) => {
        const parsed: PerformanceReceiptRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          const createdTs = data.createdAt as Timestamp | undefined;
          const updatedTs = data.updatedAt as Timestamp | undefined;
          return {
            receiptId: data.receiptId || d.id,
            uid: data.uid,
            playerName: data.playerName || 'Typist',
            playerAvatar: data.playerAvatar || '',
            wpm: Number(data.wpm) || 0,
            rawWpm: Number(data.rawWpm) || 0,
            accuracy: Number(data.accuracy) || 0,
            totalErrors: Number(data.totalErrors) || 0,
            charactersTyped: Number(data.charactersTyped) || 0,
            correctCharacters: Number(data.correctCharacters) || 0,
            incorrectCharacters: Number(data.incorrectCharacters) || 0,
            duration: Number(data.duration) || 60,
            difficulty: data.difficulty || 'Medium',
            category: data.category || 'General Knowledge',
            mode: data.mode || 'Time Challenge',
            isPersonalRecord: Boolean(data.isPersonalRecord),
            previousBestWpm: Number(data.previousBestWpm) || 0,
            improvementWpm: Number(data.improvementWpm) || 0,
            achievementId: data.achievementId || '',
            isPublic: Boolean(data.isPublic),
            createdAt: createdTs?.toDate ? createdTs.toDate() : new Date(),
            updatedAt: updatedTs?.toDate ? updatedTs.toDate() : new Date(),
          };
        });
        parsed.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        setReceipts(parsed);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'receipts');
      }
    );

    return () => {
      unsubProfile();
      unsubResults();
      unsubActivity();
      unsubReceipts();
    };
  }, [user]);

  const activateFallbackSession = useCallback(
    (fallbackUser: AppUser) => {
      const sessionUser: AppUser = {
        ...fallbackUser,
        isFallbackSession: true,
      };
      try {
        localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(sessionUser));
      } catch {
        // ignore
      }
      setUser(sessionUser);
      hydrateUserBundleFromLocal(sessionUser);
    },
    [hydrateUserBundleFromLocal]
  );

  const signInWithGoogle = useCallback(
    async (fallbackHint?: { email?: string; displayName?: string }) => {
      try {
        await signInWithPopup(auth, googleProvider);
      } catch (err: unknown) {
        if (isDomainOrProviderConfigError(err)) {
          // Seamless fallback when preview Cloud Run domain isn't yet in Firebase Console's Authorized domains
          const hintEmail = (fallbackHint?.email || '').trim().toLowerCase() || 'player@typerush.app';
          const hintName = sanitizeDisplayName(fallbackHint?.displayName, hintEmail);
          const accounts = loadLocalAccounts();
          const existing = accounts[hintEmail];
          const uid =
            existing?.uid ||
            `tr_google_${simpleHashPassword(hintEmail).replace('trh_', '')}`;

          if (!existing) {
            accounts[hintEmail] = {
              uid,
              email: hintEmail,
              displayName: hintName,
              passwordHash: '',
              photoURL: '',
              createdAtIso: new Date().toISOString(),
            };
            saveLocalAccounts(accounts);
          }

          activateFallbackSession({
            uid,
            email: hintEmail,
            displayName: existing?.displayName || hintName,
            photoURL: existing?.photoURL || '',
            isFallbackSession: true,
          });
          return;
        }
        throw err;
      }
    },
    [activateFallbackSession]
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const cleanEmail = email.trim().toLowerCase();
      try {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      } catch (err: unknown) {
        if (isDomainOrProviderConfigError(err)) {
          const accounts = loadLocalAccounts();
          const existing = accounts[cleanEmail];
          const hashed = simpleHashPassword(password);

          if (existing) {
            if (existing.passwordHash && existing.passwordHash !== hashed) {
              const badCredErr = new Error('Invalid email or password.') as Error & {
                code?: string;
              };
              badCredErr.code = 'auth/invalid-credential';
              throw badCredErr;
            }
            activateFallbackSession({
              uid: existing.uid,
              email: existing.email,
              displayName: existing.displayName,
              photoURL: existing.photoURL,
              isFallbackSession: true,
            });
            return;
          }

          // If signing in for the first time while Email/Password provider is not enabled in Firebase Console,
          // provision a persistent local account automatically.
          const uid = `tr_user_${simpleHashPassword(cleanEmail).replace('trh_', '')}`;
          const cleanName = sanitizeDisplayName('', cleanEmail);
          accounts[cleanEmail] = {
            uid,
            email: cleanEmail,
            displayName: cleanName,
            passwordHash: hashed,
            photoURL: '',
            createdAtIso: new Date().toISOString(),
          };
          saveLocalAccounts(accounts);
          activateFallbackSession({
            uid,
            email: cleanEmail,
            displayName: cleanName,
            photoURL: '',
            isFallbackSession: true,
          });
          return;
        }
        throw err;
      }
    },
    [activateFallbackSession]
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      const cleanEmail = email.trim().toLowerCase();
      const cleanName = sanitizeDisplayName(displayName, cleanEmail);

      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await firebaseUpdateProfile(cred.user, { displayName: cleanName });

        const userDocRef = doc(db, 'users', cred.user.uid);
        try {
          await setDoc(userDocRef, {
            uid: cred.user.uid,
            displayName: cleanName,
            email: (cred.user.email || cleanEmail).slice(0, 254),
            photoURL: (cred.user.photoURL || '').slice(0, 500),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            leaderboardOptIn: true,
            settings: DEFAULT_USER_SETTINGS,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${cred.user.uid}`);
        }
      } catch (err: unknown) {
        if (isDomainOrProviderConfigError(err)) {
          const accounts = loadLocalAccounts();
          const uid =
            accounts[cleanEmail]?.uid ||
            `tr_user_${simpleHashPassword(cleanEmail).replace('trh_', '')}`;

          accounts[cleanEmail] = {
            uid,
            email: cleanEmail,
            displayName: cleanName,
            passwordHash: simpleHashPassword(password),
            photoURL: '',
            createdAtIso: new Date().toISOString(),
          };
          saveLocalAccounts(accounts);

          activateFallbackSession({
            uid,
            email: cleanEmail,
            displayName: cleanName,
            photoURL: '',
            isFallbackSession: true,
          });
          return;
        }
        throw err;
      }
    },
    [activateFallbackSession]
  );

  const resetPassword = useCallback(async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
    } catch (err: unknown) {
      if (isDomainOrProviderConfigError(err)) {
        // Clear stored password hash for local fallback account so user can sign in with a new password
        const accounts = loadLocalAccounts();
        if (accounts[cleanEmail]) {
          accounts[cleanEmail].passwordHash = '';
          saveLocalAccounts(accounts);
        }
        return;
      }
      throw err;
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      localStorage.removeItem(ACTIVE_SESSION_KEY);
    } catch {
      // ignore
    }
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setUser(null);
    setProfile(null);
    setResults([]);
    setDailyActivities([]);
    setReceipts([]);
  }, []);

  const updateUserSettings = useCallback(
    async (partialSettings: Partial<UserSettings>) => {
      if (!user || !profile) return;
      const mergedSettings: UserSettings = {
        ...profile.settings,
        ...partialSettings,
      };
      const nextProfile: UserProfile = {
        ...profile,
        settings: mergedSettings,
      };
      setProfile(nextProfile);
      persistUserBundleLocally(user.uid, nextProfile, results, dailyActivities, receipts);

      if (!user.isFallbackSession && auth.currentUser) {
        const userDocRef = doc(db, 'users', user.uid);
        try {
          await updateDoc(userDocRef, {
            settings: mergedSettings,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
        }
      }
    },
    [user, profile, results, dailyActivities, receipts, persistUserBundleLocally]
  );

  const updateUserProfileInfo = useCallback(
    async (displayName: string, leaderboardOptIn: boolean) => {
      if (!user || !profile) return;
      const cleanName = sanitizeDisplayName(displayName, profile.email);
      const nextProfile: UserProfile = {
        ...profile,
        displayName: cleanName,
        leaderboardOptIn,
      };
      setProfile(nextProfile);
      persistUserBundleLocally(user.uid, nextProfile, results, dailyActivities, receipts);

      // Update local account display name if applicable
      if (profile.email) {
        const accounts = loadLocalAccounts();
        const key = profile.email.toLowerCase();
        if (accounts[key]) {
          accounts[key].displayName = cleanName;
          saveLocalAccounts(accounts);
        }
      }

      // Sync with backend leaderboard cache
      if (!leaderboardOptIn) {
        fetch('/api/leaderboard/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uid: user.uid, optedIn: false }),
        }).catch(() => {});
      } else if (results.length > 0) {
        const bestWpm = results.reduce((max, r) => Math.max(max, r.wpm), 0);
        const avgAcc =
          Math.round(
            (results.reduce((sum, r) => sum + r.accuracy, 0) / results.length) * 10
          ) / 10;
        fetch('/api/leaderboard/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: user.uid,
            displayName: cleanName,
            bestWpm,
            averageAccuracy: avgAcc,
            testsCompleted: results.length,
            optedIn: true,
          }),
        }).catch(() => {});
      }

      if (!user.isFallbackSession && auth.currentUser) {
        const userDocRef = doc(db, 'users', user.uid);
        try {
          await updateDoc(userDocRef, {
            displayName: cleanName,
            leaderboardOptIn,
            updatedAt: serverTimestamp(),
          });
          await firebaseUpdateProfile(auth.currentUser, { displayName: cleanName });

          const lbRef = doc(db, 'leaderboard', user.uid);
          if (!leaderboardOptIn) {
            const lbSnap = await getDoc(lbRef);
            if (lbSnap.exists()) {
              await deleteDoc(lbRef);
            }
          } else if (results.length > 0) {
            const bestWpm = results.reduce((max, r) => Math.max(max, r.wpm), 0);
            const avgAcc =
              Math.round(
                (results.reduce((sum, r) => sum + r.accuracy, 0) / results.length) * 10
              ) / 10;
            await setDoc(lbRef, {
              uid: user.uid,
              displayName: cleanName,
              bestWpm,
              averageAccuracy: avgAcc,
              testsCompleted: results.length,
              optedIn: true,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
        }
      }
    },
    [user, profile, results, dailyActivities, receipts, persistUserBundleLocally]
  );

  // Toggle public/private share status for a performance receipt
  const toggleReceiptPublicAccess = useCallback(
    async (receiptId: string, makePublic: boolean) => {
      if (!user || !profile) return;
      const targetReceipt = receipts.find((r) => r.receiptId === receiptId);
      if (!targetReceipt) return;

      const updatedReceipt: PerformanceReceiptRecord = {
        ...targetReceipt,
        isPublic: makePublic,
        updatedAt: new Date(),
      };
      const nextReceipts = receipts.map((r) =>
        r.receiptId === receiptId ? updatedReceipt : r
      );
      setReceipts(nextReceipts);
      persistUserBundleLocally(user.uid, profile, results, dailyActivities, nextReceipts);
      savePublicReceiptLocally(updatedReceipt);

      // Sync with backend public receipt store
      await fetch('/api/receipts/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...updatedReceipt,
          isPublic: makePublic,
          issuedAtIso: updatedReceipt.createdAt.toISOString(),
        }),
      }).catch(() => {});

      if (!user.isFallbackSession && auth.currentUser) {
        const privateRef = doc(db, 'receipts', receiptId);
        const publicRef = doc(db, 'publicReceipts', receiptId);

        try {
          await updateDoc(privateRef, {
            isPublic: makePublic,
            updatedAt: serverTimestamp(),
          });

          if (makePublic) {
            await setDoc(publicRef, {
              receiptId: targetReceipt.receiptId,
              playerName: targetReceipt.playerName,
              playerAvatar: targetReceipt.playerAvatar,
              wpm: targetReceipt.wpm,
              rawWpm: targetReceipt.rawWpm,
              accuracy: targetReceipt.accuracy,
              totalErrors: targetReceipt.totalErrors,
              charactersTyped: targetReceipt.charactersTyped,
              correctCharacters: targetReceipt.correctCharacters,
              incorrectCharacters: targetReceipt.incorrectCharacters,
              duration: targetReceipt.duration,
              difficulty: targetReceipt.difficulty,
              category: targetReceipt.category,
              mode: targetReceipt.mode,
              isPersonalRecord: targetReceipt.isPersonalRecord,
              previousBestWpm: targetReceipt.previousBestWpm,
              improvementWpm: targetReceipt.improvementWpm,
              achievementId: targetReceipt.achievementId,
              isPublic: true,
              issuedAtIso: targetReceipt.createdAt.toISOString(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            const pubSnap = await getDoc(publicRef);
            if (pubSnap.exists()) {
              await deleteDoc(publicRef);
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `receipts/${receiptId}`);
        }
      }
    },
    [user, profile, results, dailyActivities, receipts, persistUserBundleLocally]
  );

  const recordTypingResult = useCallback(
    async (payload: {
      correctCharacters: number;
      incorrectCharacters: number;
      totalKeystrokes: number;
      elapsedSeconds: number;
      duration: number;
      difficulty: DifficultyLevel;
      category: PassageCategory;
      mode: TypingMode;
    }) => {
      if (!user || !profile) {
        throw new Error('User must be signed in to save test results.');
      }

      const previousBestWpm =
        results.length > 0 ? results.reduce((max, r) => Math.max(max, r.wpm), 0) : 0;

      // 1. Validate score and mint unpredictable receiptId + achievementId server-side
      const response = await fetch('/api/scores/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          previousBestWpm,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'Score validation failed.');
      }

      const verified = await response.json();
      const isNewPersonalBest = Boolean(verified.isPersonalRecord);
      const nowDate = new Date();

      const resultId = `${user.uid}_${Date.now()}`;
      const newResultRecord: TypingResultRecord = {
        id: resultId,
        uid: user.uid,
        wpm: verified.wpm,
        rawWpm: verified.rawWpm,
        accuracy: verified.accuracy,
        correctCharacters: verified.correctCharacters,
        incorrectCharacters: verified.incorrectCharacters,
        duration: verified.duration,
        difficulty: verified.difficulty,
        category: verified.category,
        mode: verified.mode,
        createdAt: nowDate,
      };

      const receiptId: string = verified.receiptId;
      const achievementId: string = verified.achievementId || '';
      const cleanPlayerName = sanitizeDisplayName(profile.displayName, profile.email);
      const cleanAvatar = (profile.photoURL || '').slice(0, 500);
      const defaultPublic = Boolean(profile.leaderboardOptIn);

      const generatedReceipt: PerformanceReceiptRecord = {
        receiptId,
        uid: user.uid,
        playerName: cleanPlayerName,
        playerAvatar: cleanAvatar,
        wpm: verified.wpm,
        rawWpm: verified.rawWpm,
        accuracy: verified.accuracy,
        totalErrors: verified.totalErrors,
        charactersTyped: verified.charactersTyped,
        correctCharacters: verified.correctCharacters,
        incorrectCharacters: verified.incorrectCharacters,
        duration: verified.duration,
        difficulty: verified.difficulty,
        category: verified.category,
        mode: verified.mode,
        isPersonalRecord: isNewPersonalBest,
        previousBestWpm,
        improvementWpm: verified.improvementWpm,
        achievementId,
        isPublic: defaultPublic,
        createdAt: nowDate,
        updatedAt: nowDate,
      };

      const todayStr = getLocalDateString(nowDate);
      const activityId = `${user.uid}_${todayStr}`;
      const wordsTypedNow = Math.max(1, Math.round(verified.correctCharacters / 5));

      const existingActivityIdx = dailyActivities.findIndex((a) => a.date === todayStr);
      let nextActivities: DailyActivityRecord[];
      if (existingActivityIdx >= 0) {
        nextActivities = dailyActivities.map((a, idx) =>
          idx === existingActivityIdx
            ? {
                ...a,
                testsCompleted: a.testsCompleted + 1,
                practiceTime: a.practiceTime + verified.duration,
                wordsTyped: a.wordsTyped + wordsTypedNow,
                updatedAt: nowDate,
              }
            : a
        );
      } else {
        nextActivities = [
          ...dailyActivities,
          {
            id: activityId,
            uid: user.uid,
            date: todayStr,
            testsCompleted: 1,
            practiceTime: verified.duration,
            wordsTyped: wordsTypedNow,
            updatedAt: nowDate,
          },
        ];
      }

      const nextResults = [newResultRecord, ...results];
      const nextReceipts = [generatedReceipt, ...receipts];

      setResults(nextResults);
      setReceipts(nextReceipts);
      setDailyActivities(nextActivities);
      persistUserBundleLocally(user.uid, profile, nextResults, nextActivities, nextReceipts);
      savePublicReceiptLocally(generatedReceipt);

      // Sync public receipt to server cache
      if (defaultPublic) {
        fetch('/api/receipts/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...generatedReceipt,
            isPublic: true,
            issuedAtIso: verified.issuedAtIso || nowDate.toISOString(),
          }),
        }).catch(() => {});
      }

      // Sync opt-in leaderboard entry to server cache
      const totalTests = nextResults.length;
      const newBestWpm = Math.max(previousBestWpm, verified.wpm);
      const sumAcc = nextResults.reduce((sum, r) => sum + r.accuracy, 0);
      const newAvgAcc = Math.round((sumAcc / totalTests) * 10) / 10;

      if (profile.leaderboardOptIn) {
        fetch('/api/leaderboard/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: user.uid,
            displayName: cleanPlayerName,
            bestWpm: newBestWpm,
            averageAccuracy: newAvgAcc,
            testsCompleted: totalTests,
            optedIn: true,
          }),
        }).catch(() => {});
      }

      // If authenticated with real Firebase Auth, also persist to Cloud Firestore
      if (!user.isFallbackSession && auth.currentUser) {
        const resultRef = doc(db, 'typingResults', resultId);
        try {
          await setDoc(resultRef, {
            uid: user.uid,
            wpm: verified.wpm,
            rawWpm: verified.rawWpm,
            accuracy: verified.accuracy,
            correctCharacters: verified.correctCharacters,
            incorrectCharacters: verified.incorrectCharacters,
            duration: verified.duration,
            difficulty: verified.difficulty,
            category: verified.category,
            mode: verified.mode,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `typingResults/${resultId}`);
        }

        const receiptRef = doc(db, 'receipts', receiptId);
        try {
          await setDoc(receiptRef, {
            receiptId,
            uid: user.uid,
            playerName: cleanPlayerName,
            playerAvatar: cleanAvatar,
            wpm: verified.wpm,
            rawWpm: verified.rawWpm,
            accuracy: verified.accuracy,
            totalErrors: verified.totalErrors,
            charactersTyped: verified.charactersTyped,
            correctCharacters: verified.correctCharacters,
            incorrectCharacters: verified.incorrectCharacters,
            duration: verified.duration,
            difficulty: verified.difficulty,
            category: verified.category,
            mode: verified.mode,
            isPersonalRecord: isNewPersonalBest,
            previousBestWpm,
            improvementWpm: verified.improvementWpm,
            achievementId,
            isPublic: defaultPublic,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (defaultPublic) {
            const publicReceiptRef = doc(db, 'publicReceipts', receiptId);
            await setDoc(publicReceiptRef, {
              receiptId,
              playerName: cleanPlayerName,
              playerAvatar: cleanAvatar,
              wpm: verified.wpm,
              rawWpm: verified.rawWpm,
              accuracy: verified.accuracy,
              totalErrors: verified.totalErrors,
              charactersTyped: verified.charactersTyped,
              correctCharacters: verified.correctCharacters,
              incorrectCharacters: verified.incorrectCharacters,
              duration: verified.duration,
              difficulty: verified.difficulty,
              category: verified.category,
              mode: verified.mode,
              isPersonalRecord: isNewPersonalBest,
              previousBestWpm,
              improvementWpm: verified.improvementWpm,
              achievementId,
              isPublic: true,
              issuedAtIso: verified.issuedAtIso || nowDate.toISOString(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `receipts/${receiptId}`);
        }

        const activityRef = doc(db, 'dailyActivity', activityId);
        try {
          const existingSnap = await getDoc(activityRef);
          if (existingSnap.exists()) {
            const data = existingSnap.data();
            await updateDoc(activityRef, {
              testsCompleted: (Number(data.testsCompleted) || 0) + 1,
              practiceTime: (Number(data.practiceTime) || 0) + verified.duration,
              wordsTyped: (Number(data.wordsTyped) || 0) + wordsTypedNow,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(activityRef, {
              uid: user.uid,
              date: todayStr,
              testsCompleted: 1,
              practiceTime: verified.duration,
              wordsTyped: wordsTypedNow,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `dailyActivity/${activityId}`);
        }

        if (profile.leaderboardOptIn) {
          const lbRef = doc(db, 'leaderboard', user.uid);
          try {
            await setDoc(lbRef, {
              uid: user.uid,
              displayName: cleanPlayerName,
              bestWpm: newBestWpm,
              averageAccuracy: newAvgAcc,
              testsCompleted: totalTests,
              optedIn: true,
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `leaderboard/${user.uid}`);
          }
        }
      }

      return {
        wpm: verified.wpm,
        rawWpm: verified.rawWpm,
        accuracy: verified.accuracy,
        isNewPersonalBest,
        previousBestWpm,
        receipt: generatedReceipt,
      };
    },
    [user, profile, results, dailyActivities, receipts, persistUserBundleLocally]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        results,
        dailyActivities,
        receipts,
        loading,
        isUsingLocalFallback: Boolean(user?.isFallbackSession),
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        signOut,
        updateUserSettings,
        updateUserProfileInfo,
        toggleReceiptPublicAccess,
        recordTypingResult,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
