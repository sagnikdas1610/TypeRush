import type {
  AchievementDefinition,
  UnlockedAchievementSummary,
} from '../../shared/types/achievements.js';

export interface AchievementDocRefLike {
  id: string;
}

export interface AchievementTxLike {
  get(ref: AchievementDocRefLike): Promise<{ exists: boolean }>;
  set(ref: AchievementDocRefLike, data: Record<string, unknown>, options?: { merge?: boolean }): unknown;
}

export interface AchievementDbLike {
  collection(name: string): {
    doc(id: string): AchievementDocRefLike;
  };
}

/**
 * Reads all candidate deterministic `userAchievements/{uid}_{achievementId}` docs
 * BEFORE any writes in the transaction to strictly honor Firestore read-before-write rules.
 */
export async function prepareAchievementUnlocks(
  tx: AchievementTxLike,
  db: AchievementDbLike,
  uid: string,
  candidates: readonly AchievementDefinition[],
): Promise<AchievementDefinition[]> {
  if (candidates.length === 0) return [];

  const refs = candidates.map((def) => ({
    def,
    ref: db.collection('userAchievements').doc(`${uid}_${def.achievementId}`),
  }));

  const snaps = await Promise.all(refs.map((item) => tx.get(item.ref)));
  return refs
    .filter((_, idx) => !snaps[idx]?.exists)
    .map((item) => item.def);
}

/**
 * Writes newly unlocked achievements deterministically and returns the bonus XP sum.
 */
export function commitAchievementUnlocks(
  tx: AchievementTxLike,
  db: AchievementDbLike,
  uid: string,
  sessionId: string | null,
  unlockedDefs: readonly AchievementDefinition[],
  nowIso: string,
): {
  newlyUnlocked: UnlockedAchievementSummary[];
  achievementBonusXp: number;
} {
  const newlyUnlocked: UnlockedAchievementSummary[] = [];
  let achievementBonusXp = 0;

  for (const def of unlockedDefs) {
    const docId = `${uid}_${def.achievementId}`;
    const ref = db.collection('userAchievements').doc(docId);

    tx.set(ref, {
      uid,
      achievementId: def.achievementId,
      title: def.title,
      category: def.category,
      sessionId,
      xpAwarded: def.xpReward,
      unlockedAt: nowIso,
    });

    achievementBonusXp += def.xpReward;
    newlyUnlocked.push({
      achievementId: def.achievementId,
      title: def.title,
      category: def.category,
      xpAwarded: def.xpReward,
      unlockedAt: nowIso,
    });
  }

  return { newlyUnlocked, achievementBonusXp };
}
