import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ACHIEVEMENT_DEFINITIONS } from '../shared/constants/achievements';
import { LEVEL_DEFINITIONS } from '../shared/constants/levels';
import { getAdminFirestore } from '../api/_lib/firebaseAdmin';

export interface SeedDocHandle {
  set(data: Record<string, unknown>, options?: { merge?: boolean }): Promise<unknown>;
}

export interface SeedFirestoreLike {
  collection(name: string): {
    doc(id: string): SeedDocHandle;
  };
}

export interface SeedCatalogSummary {
  levelsSeeded: number;
  achievementsSeeded: number;
}

export async function seedFirestoreCatalog(
  db: SeedFirestoreLike,
  nowIso: string = new Date().toISOString(),
): Promise<SeedCatalogSummary> {
  for (const level of LEVEL_DEFINITIONS) {
    await db
      .collection('levelDefinitions')
      .doc(String(level.levelNumber))
      .set(
        {
          ...level,
          passageMode: level.preferredPassageMode,
          updatedAt: nowIso,
        },
        { merge: true },
      );
  }

  for (const achievement of ACHIEVEMENT_DEFINITIONS) {
    await db
      .collection('achievements')
      .doc(achievement.achievementId)
      .set(
        {
          ...achievement,
          updatedAt: nowIso,
        },
        { merge: true },
      );
  }

  return {
    levelsSeeded: LEVEL_DEFINITIONS.length,
    achievementsSeeded: ACHIEVEMENT_DEFINITIONS.length,
  };
}

function loadEnvLocalIfPresent(): void {
  const envPath = resolve(process.cwd(), '.env.local');
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

const isCliEntry =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes('seedFirestoreDbms');

if (isCliEntry) {
  loadEnvLocalIfPresent();
  const db = getAdminFirestore() as unknown as SeedFirestoreLike;
  void seedFirestoreCatalog(db)
    .then((summary) => {
      console.log(
        `[seedFirestoreDbms] Seeded ${summary.levelsSeeded} levelDefinitions and ${summary.achievementsSeeded} achievements.`,
      );
    })
    .catch((err) => {
      console.error('[seedFirestoreDbms] Failed to seed Cloud Firestore DBMS:', err);
      process.exitCode = 1;
    });
}
