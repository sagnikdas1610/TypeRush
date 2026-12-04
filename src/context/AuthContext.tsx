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

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  results: TypingResultRecord[];
  dailyActivities: DailyActivityRecord[];
  receipts: PerformanceReceiptRecord[];
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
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

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [results, setResults] = useState<TypingResultRecord[]>([]);
  const [dailyActivities, setDailyActivities] = useState<DailyActivityRecord[]>([]);
  const [receipts, setReceipts] = useState<PerformanceReceiptRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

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

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setResults([]);
        setDailyActivities([]);
        setReceipts([]);
        setLoading(false);
        return;
      }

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
        handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
      }
      setLoading(false);
    });

    return () => unsubscribeAuth();
  }, []);

  // Subscribe to user profile, typingResults, dailyActivity, and receipts when authenticated
  useEffect(() => {
    if (!user) return;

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

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const cleanName = sanitizeDisplayName(displayName, email);
      await firebaseUpdateProfile(cred.user, { displayName: cleanName });

      const userDocRef = doc(db, 'users', cred.user.uid);
      try {
        await setDoc(userDocRef, {
          uid: cred.user.uid,
          displayName: cleanName,
          email: (cred.user.email || email.trim()).slice(0, 254),
          photoURL: (cred.user.photoURL || '').slice(0, 500),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          leaderboardOptIn: true,
          settings: DEFAULT_USER_SETTINGS,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${cred.user.uid}`);
      }
    },
    []
  );

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
  }, []);

  const updateUserSettings = useCallback(
    async (partialSettings: Partial<UserSettings>) => {
      if (!user || !profile) return;
      const mergedSettings: UserSettings = {
        ...profile.settings,
        ...partialSettings,
      };
      const userDocRef = doc(db, 'users', user.uid);
      try {
        await updateDoc(userDocRef, {
          settings: mergedSettings,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user, profile]
  );

  const updateUserProfileInfo = useCallback(
    async (displayName: string, leaderboardOptIn: boolean) => {
      if (!user || !profile) return;
      const cleanName = sanitizeDisplayName(displayName, profile.email);
      const userDocRef = doc(db, 'users', user.uid);
      try {
        await updateDoc(userDocRef, {
          displayName: cleanName,
          leaderboardOptIn,
          updatedAt: serverTimestamp(),
        });
        await firebaseUpdateProfile(user, { displayName: cleanName });

        // Sync public leaderboard entry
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
    },
    [user, profile, results]
  );

  // Toggle public/private share status for a performance receipt
  const toggleReceiptPublicAccess = useCallback(
    async (receiptId: string, makePublic: boolean) => {
      if (!user) return;
      const targetReceipt = receipts.find((r) => r.receiptId === receiptId);
      if (!targetReceipt) return;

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
    },
    [user, receipts]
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

      // 2. Write immutable typingResult document
      const resultId = `${user.uid}_${Date.now()}`;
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

      // 3. Create official PerformanceReceipt document in /receipts/{receiptId}
      const receiptId: string = verified.receiptId;
      const achievementId: string = verified.achievementId || '';
      const cleanPlayerName = sanitizeDisplayName(profile.displayName, profile.email);
      const cleanAvatar = (profile.photoURL || '').slice(0, 500);
      const defaultPublic = Boolean(profile.leaderboardOptIn);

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
            issuedAtIso: verified.issuedAtIso || new Date().toISOString(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `receipts/${receiptId}`);
      }

      // 4. Update or create today's dailyActivity document
      const todayStr = getLocalDateString();
      const activityId = `${user.uid}_${todayStr}`;
      const activityRef = doc(db, 'dailyActivity', activityId);
      const wordsTypedNow = Math.max(1, Math.round(verified.correctCharacters / 5));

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

      // 5. Update public leaderboard entry if user opted in
      if (profile.leaderboardOptIn) {
        const lbRef = doc(db, 'leaderboard', user.uid);
        const totalTests = results.length + 1;
        const newBestWpm = Math.max(previousBestWpm, verified.wpm);
        const sumAcc = results.reduce((sum, r) => sum + r.accuracy, 0) + verified.accuracy;
        const newAvgAcc = Math.round((sumAcc / totalTests) * 10) / 10;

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
        createdAt: new Date(),
      };

      return {
        wpm: verified.wpm,
        rawWpm: verified.rawWpm,
        accuracy: verified.accuracy,
        isNewPersonalBest,
        previousBestWpm,
        receipt: generatedReceipt,
      };
    },
    [user, profile, results]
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
