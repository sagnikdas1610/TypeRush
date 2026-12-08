import { normalizePassageForTyping } from '../engine/calculations.js';

export interface DailyFallbackTemplate {
  title: string;
  topic: string;
  difficulty: 'intermediate' | 'hard';
  passageText: string;
  minWpm: number;
  minAccuracy: number;
  timeLimitSec: number;
  xpReward: number;
}

const RAW_DAILY_PASSAGES: DailyFallbackTemplate[] = [
  {
    title: 'Orbital Telemetry Relay',
    topic: 'aerospace engineering',
    difficulty: 'intermediate',
    passageText:
      'High above the terminator line, telemetry arrays align with ground antennas across quiet oceans. Engineers verify packet integrity, checksums, and thermal margins before issuing orbital correction commands that guide the craft safely through solar wind.',
    minWpm: 45,
    minAccuracy: 94,
    timeLimitSec: 90,
    xpReward: 250,
  },
  {
    title: 'Distributed Consensus Pulse',
    topic: 'distributed systems',
    difficulty: 'hard',
    passageText:
      'When network partitions split distant data centers, consensus protocols weigh quorum votes against strict term numbers. Deterministic state machines replay committed log entries once links recover, ensuring every surviving replica converges on identical truth.',
    minWpm: 50,
    minAccuracy: 95,
    timeLimitSec: 90,
    xpReward: 250,
  },
  {
    title: 'Precision Watchmaker Bench',
    topic: 'mechanical horology',
    difficulty: 'intermediate',
    passageText:
      'Under warm bench lamps, tiny brass gears and tempered balance springs interlock with hair-thin tolerance. One calibrated sweep regulates tens of thousands of daily oscillations, turning steady tension into reliable timekeeping without a single battery.',
    minWpm: 45,
    minAccuracy: 94,
    timeLimitSec: 90,
    xpReward: 250,
  },
  {
    title: 'Deep Trench Hydrophone',
    topic: 'oceanography',
    difficulty: 'hard',
    passageText:
      'Submerged three kilometers beneath churning surface swells, titanium hydrophones record low-frequency acoustic waves traveling across entire basins. Analysts isolate distant seismic murmurs from whale songs to map shifting tectonic ridges in real time.',
    minWpm: 48,
    minAccuracy: 95,
    timeLimitSec: 90,
    xpReward: 250,
  },
  {
    title: 'Compiler Pass Pipeline',
    topic: 'compiler design',
    difficulty: 'hard',
    passageText:
      'Lexers tokenize raw source buffers into clean streams while recursive parsers construct typed syntax trees. Optimization passes fold constant expressions, eliminate dead branches, and schedule tight register allocations before emitting compact machine code.',
    minWpm: 52,
    minAccuracy: 95,
    timeLimitSec: 90,
    xpReward: 250,
  },
  {
    title: 'Alpine Weather Station',
    topic: 'meteorology',
    difficulty: 'intermediate',
    passageText:
      'Anchored into granite ridges above timberline, heated anemometers measure razor-sharp gusts while barometers track steep pressure drops. Automated solar beacons transmit hourly snowpack profiles to valley forecasters before winter storms crest the pass.',
    minWpm: 44,
    minAccuracy: 94,
    timeLimitSec: 90,
    xpReward: 250,
  },
  {
    title: 'Zero-Latency Audio Bus',
    topic: 'digital signal processing',
    difficulty: 'intermediate',
    passageText:
      'Inside real-time mixing consoles, ring buffers shuttle quantized samples between converters and equalizer filters within strict millisecond budgets. Clean clock synchronization prevents audible jitter and keeps studio monitors crisp across complex multitrack sessions.',
    minWpm: 46,
    minAccuracy: 94,
    timeLimitSec: 90,
    xpReward: 250,
  },
];

export const DAILY_FALLBACK_PASSAGES: DailyFallbackTemplate[] = RAW_DAILY_PASSAGES.map(
  (entry) => ({
    ...entry,
    passageText: normalizePassageForTyping(entry.passageText),
  }),
);

function hashDateKey(dateKey: string): number {
  let hash = 0;
  for (let index = 0; index < dateKey.length; index += 1) {
    hash = (hash * 31 + dateKey.charCodeAt(index)) >>> 0;
  }
  return hash;
}

export function getDeterministicDailyFallback(dateKey: string): DailyFallbackTemplate {
  const index = hashDateKey(dateKey) % DAILY_FALLBACK_PASSAGES.length;
  return DAILY_FALLBACK_PASSAGES[index] ?? DAILY_FALLBACK_PASSAGES[0]!;
}
