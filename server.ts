import 'dotenv/config';
import crypto from 'crypto';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '32kb' }));

// Allowed options for strict server-side input validation
const ALLOWED_DIFFICULTIES = [
  'Beginner',
  'Easy',
  'Intermediate',
  'Medium',
  'Advanced',
  'Expert',
] as const;
const ALLOWED_CATEGORIES = [
  'General English',
  'General Knowledge',
  'Technology',
  'Artificial Intelligence',
  'Science',
  'History',
  'Business',
  'Education',
  'Programming',
  'Space',
  'Literature',
  'Daily Life',
  'Random',
] as const;
const ALLOWED_LENGTHS = ['Short', 'Medium', 'Long'] as const;
const ALLOWED_LANGUAGES = ['English', 'Spanish', 'French', 'German'] as const;

// In-memory rate limiting per client IP (max 25 requests per minute)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 25;

function checkRateLimit(req: Request, res: Response, next: NextFunction) {
  const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'local';
  const now = Date.now();
  const entry = rateLimitMap.get(clientIp);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(clientIp, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return next();
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    return res.status(429).json({
      error: 'Rate limit exceeded. Please wait a moment before generating another AI passage.',
    });
  }
  entry.count += 1;
  return next();
}

// Curated high-quality fallback bank used ONLY if Gemini is temporarily unreachable, while surfacing transparent status
const FALLBACK_PASSAGES: Record<string, string[]> = {
  Programming: [
    'const calculateMetrics = (chars: number, seconds: number): number => { if (seconds <= 0) return 0; return Math.round((chars / 5) / (seconds / 60)); };',
    'async function fetchTelemetryData(endpoint: string) { const response = await fetch(endpoint); if (!response.ok) throw new Error("Request failed"); return response.json(); }',
    'export interface TypingSession { id: string; wpm: number; accuracy: number; timestamp: number; completed: boolean; }',
  ],
  'Artificial Intelligence': [
    'Transformer architectures rely on self-attention mechanisms to weigh the relevance of each token within a sequence, enabling deep contextual understanding across long documents.',
    'Modern machine learning pipelines combine distributed training clusters with high-throughput inference engines to serve real-time predictions at millisecond latency.',
  ],
  Technology: [
    'Cloud-native distributed systems utilize container orchestration and automated health checks to maintain high availability even when individual hardware nodes fail unexpectedly.',
    'Low-latency mechanical keyboards use gold-plated crosspoint contacts and tuned actuation springs to register keystrokes with consistent tactile precision.',
  ],
  Science: [
    'Photosynthetic organisms convert solar radiation into chemical energy by exciting electrons within chlorophyll molecules across specialized thylakoid membranes.',
    'Observational astronomers analyze subtle shifts in stellar spectra to detect exoplanets orbiting distant stars across our galactic neighborhood.',
  ],
  Business: [
    'Operational resilience depends on transparent cross-functional communication, disciplined capital allocation, and continuous feedback from enterprise customers.',
    'High-performing product teams validate strategic hypotheses through rapid iterative releases and quantitative telemetry rather than subjective assumptions.',
  ],
  Default: [
    'Consistent deliberate practice builds muscle memory by strengthening neural pathways between visual pattern recognition and fine motor execution across every finger on the keyboard.',
    'Focusing on rhythm and accuracy before raw speed eliminates hesitation and reduces the time wasted correcting errors with the backspace key during competitive sprints.',
    'Ergonomic posture and relaxed wrists allow typists to sustain high velocities over extended sessions without fatigue or repetitive strain.',
  ],
};

function getSafeFallbackPassage(category: string, length: string): string {
  const pool = FALLBACK_PASSAGES[category] || FALLBACK_PASSAGES.Default;
  const base = pool[Math.floor(Math.random() * pool.length)];
  if (length === 'Short') return base;
  if (length === 'Medium') {
    const extra = FALLBACK_PASSAGES.Default[Math.floor(Math.random() * FALLBACK_PASSAGES.Default.length)];
    return `${base} ${extra}`;
  }
  return `${base} ${FALLBACK_PASSAGES.Default[0]} ${FALLBACK_PASSAGES.Default[1]}`;
}

// POST /api/gemini/generate-passage
app.post('/api/gemini/generate-passage', checkRateLimit, async (req: Request, res: Response) => {
  try {
    const {
      difficulty = 'Intermediate',
      category = 'Technology',
      length = 'Medium',
      language = 'English',
      mode = 'Time Challenge',
      previousSnippet = '',
    } = req.body || {};

    if (!ALLOWED_DIFFICULTIES.includes(difficulty)) {
      return res.status(400).json({ error: 'Invalid difficulty level selected.' });
    }
    if (!ALLOWED_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Invalid category selected.' });
    }
    if (!ALLOWED_LENGTHS.includes(length)) {
      return res.status(400).json({ error: 'Invalid passage length selected.' });
    }
    if (!ALLOWED_LANGUAGES.includes(language)) {
      return res.status(400).json({ error: 'Unsupported language selected.' });
    }

    const resolvedCategory =
      category === 'Random'
        ? (['General English', 'Technology', 'Programming', 'Science', 'Business', 'History', 'Space'][
            Math.floor(Math.random() * 7)
          ] as string)
        : category;

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return res.status(200).json({
        passage: getSafeFallbackPassage(resolvedCategory, length),
        source: 'fallback',
        warning: 'GEMINI_API_KEY is not configured in Settings > Secrets. Using verified fallback passage.',
      });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const wordCountTarget =
      length === 'Short' ? '28 to 40 words' : length === 'Medium' ? '55 to 75 words' : '95 to 130 words';

    let difficultyRules = '';
    switch (difficulty) {
      case 'Beginner':
        difficultyRules =
          'Use simple everyday vocabulary, short words, basic periods and commas only. Avoid numbers, quotes, semicolons, or complex symbols.';
        break;
      case 'Easy':
        difficultyRules =
          'Use clear, natural sentences with common vocabulary and standard punctuation (periods, commas). Avoid obscure jargon.';
        break;
      case 'Intermediate':
      case 'Medium':
        difficultyRules =
          'Use engaging professional prose with varied sentence structure, occasional numbers, commas, and hyphens.';
        break;
      case 'Advanced':
        difficultyRules =
          'Use rich domain-specific terminology, complex clauses, numbers, colons, semicolons, and parentheses where natural.';
        break;
      case 'Expert':
        difficultyRules =
          'Use dense technical or literary vocabulary, precise punctuation, mixed casing, numbers, and challenging lexical transitions.';
        break;
    }

    const isProgramming = mode === 'Programming Mode' || resolvedCategory === 'Programming';
    const modePrompt = isProgramming
      ? 'Generate clean, realistic, single-line or space-normalized TypeScript / JavaScript code idioms (functions, interfaces, array pipelines) suitable for typing practice without line breaks or indentation.'
      : `Generate an original, factual, and engaging typing practice passage about "${resolvedCategory}" in ${language}.`;

    const avoidDup =
      typeof previousSnippet === 'string' && previousSnippet.trim().length > 0
        ? `Do not repeat or closely paraphrase this previous passage opening: "${previousSnippet.slice(0, 80)}".`
        : '';

    const systemInstruction = [
      'You are the TypeRush passage engine for a competitive desktop typing platform.',
      'Return ONLY a JSON object with a single field "passage" containing plain ASCII-friendly typing text on a single paragraph (no line breaks, no tabs, no markdown formatting, no surrounding quotation marks, no commentary).',
      'Replace curly smart quotes or em-dashes with standard straight ASCII characters so every character can be typed directly on a standard desktop keyboard.',
      difficultyRules,
    ].join(' ');

    const prompt = `${modePrompt} Target length: ${wordCountTarget}. Difficulty: ${difficulty}. Random variation seed: ${Date.now()}-${Math.floor(Math.random() * 10000)}. ${avoidDup}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            passage: {
              type: Type.STRING,
              description: 'Clean single-paragraph typing passage without line breaks or markdown.',
            },
          },
          required: ['passage'],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    let passage = '';
    try {
      const parsed = JSON.parse(rawText);
      passage = typeof parsed.passage === 'string' ? parsed.passage : '';
    } catch {
      passage = rawText;
    }

    // Normalize whitespace and smart characters to standard keyboard characters
    passage = passage
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (!passage || passage.length < 25) {
      return res.status(200).json({
        passage: getSafeFallbackPassage(category, length),
        source: 'fallback',
        warning: 'AI response was unexpectedly short; loaded fallback passage.',
      });
    }

    return res.status(200).json({
      passage,
      source: 'gemini',
    });
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error('Gemini passage generation error:', errMsg);
    const { category = 'Technology', length = 'Medium' } = req.body || {};
    return res.status(200).json({
      passage: getSafeFallbackPassage(category, length),
      source: 'fallback',
      warning: `AI service temporarily unavailable (${errMsg.slice(0, 120)}). Loaded fallback passage.`,
    });
  }
});

// POST /api/scores/validate
// Server-side validation of typing telemetry before saving to Firestore, Leaderboard & Performance Receipts
app.post('/api/scores/validate', (req: Request, res: Response) => {
  try {
    const {
      correctCharacters,
      incorrectCharacters,
      totalKeystrokes,
      elapsedSeconds,
      duration,
      difficulty,
      category,
      mode,
      previousBestWpm = 0,
    } = req.body || {};

    if (
      typeof correctCharacters !== 'number' ||
      typeof incorrectCharacters !== 'number' ||
      typeof totalKeystrokes !== 'number' ||
      typeof elapsedSeconds !== 'number' ||
      typeof duration !== 'number'
    ) {
      return res.status(400).json({ error: 'Invalid numeric telemetry payload.' });
    }

    if (
      correctCharacters < 0 ||
      incorrectCharacters < 0 ||
      totalKeystrokes < 0 ||
      elapsedSeconds < 1 ||
      elapsedSeconds > 3600
    ) {
      return res.status(400).json({ error: 'Telemetry values out of allowed bounds.' });
    }

    const elapsedMinutes = elapsedSeconds / 60;
    const calculatedWpm = Math.round(correctCharacters / 5 / elapsedMinutes);
    const calculatedRawWpm = Math.round((correctCharacters + incorrectCharacters) / 5 / elapsedMinutes);
    const effectiveKeystrokes = Math.max(totalKeystrokes, correctCharacters + incorrectCharacters);
    const calculatedAccuracy =
      effectiveKeystrokes > 0
        ? Math.min(100, Math.max(0, Number(((correctCharacters / effectiveKeystrokes) * 100).toFixed(1))))
        : 0;

    // Anti-cheat sanity verification
    if (calculatedWpm > 320 || calculatedRawWpm > 380) {
      return res.status(422).json({
        error: 'Score rejected by anti-cheat verification: WPM exceeds human mechanical threshold.',
      });
    }

    const sanitizedPrevBest =
      typeof previousBestWpm === 'number' && previousBestWpm >= 0 && previousBestWpm <= 350
        ? Math.round(previousBestWpm)
        : 0;
    const isPersonalRecord = calculatedWpm > 0 && calculatedWpm > sanitizedPrevBest;
    const improvementWpm = isPersonalRecord ? calculatedWpm - sanitizedPrevBest : 0;

    // Generate cryptographically unpredictable Receipt ID & Achievement ID
    const year = new Date().getFullYear();
    const randomToken = crypto.randomBytes(5).toString('hex').toUpperCase();
    const receiptId = `TR-${year}-${randomToken}`;
    const achievementId = isPersonalRecord
      ? `PR-${year}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
      : '';

    return res.status(200).json({
      verified: true,
      receiptId,
      achievementId,
      isPersonalRecord,
      previousBestWpm: sanitizedPrevBest,
      improvementWpm,
      wpm: calculatedWpm,
      rawWpm: calculatedRawWpm,
      accuracy: calculatedAccuracy,
      totalErrors: Math.round(incorrectCharacters),
      charactersTyped: Math.round(correctCharacters + incorrectCharacters),
      correctCharacters: Math.round(correctCharacters),
      incorrectCharacters: Math.round(incorrectCharacters),
      duration: Math.round(elapsedSeconds),
      difficulty: ALLOWED_DIFFICULTIES.includes(difficulty) ? difficulty : 'Medium',
      category: ALLOWED_CATEGORIES.includes(category) ? category : 'General Knowledge',
      mode: typeof mode === 'string' ? mode.slice(0, 30) : 'Time Challenge',
      issuedAtIso: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Score validation error:', error);
    return res.status(500).json({ error: 'Failed to validate typing score.' });
  }
});

// In-memory zero-PII public receipt store & opt-in leaderboard store
interface ServerPublicReceipt {
  receiptId: string;
  playerName: string;
  playerAvatar: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  totalErrors: number;
  charactersTyped: number;
  correctCharacters: number;
  incorrectCharacters: number;
  duration: number;
  difficulty: string;
  category: string;
  mode: string;
  isPersonalRecord: boolean;
  previousBestWpm: number;
  improvementWpm: number;
  achievementId: string;
  isPublic: boolean;
  issuedAtIso: string;
}

interface ServerLeaderboardEntry {
  uid: string;
  displayName: string;
  bestWpm: number;
  averageAccuracy: number;
  testsCompleted: number;
  optedIn: boolean;
  updatedAtIso: string;
}

const publicReceiptsStore = new Map<string, ServerPublicReceipt>();
const leaderboardStore = new Map<string, ServerLeaderboardEntry>();

// GET /api/receipts/validate-id/:receiptId
// Backend format & integrity guard before fetching a public shareable receipt
app.get('/api/receipts/validate-id/:receiptId', (req: Request, res: Response) => {
  const rawId = String(req.params.receiptId || '').trim();
  const isValidFormat = /^TR-[0-9]{4}-[A-Z0-9]{8,20}$/.test(rawId);
  if (!isValidFormat) {
    return res.status(400).json({
      valid: false,
      error: 'Invalid or malformed TypeRush receipt identifier.',
    });
  }
  return res.status(200).json({
    valid: true,
    receiptId: rawId,
  });
});

// POST /api/receipts/publish
// Publish or unpublish a zero-PII performance receipt on the backend
app.post('/api/receipts/publish', (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const receiptId = String(body.receiptId || '').trim();
    if (!/^TR-[0-9]{4}-[A-Z0-9]{8,20}$/.test(receiptId)) {
      return res.status(400).json({ error: 'Invalid receipt identifier format.' });
    }

    if (body.isPublic === false) {
      publicReceiptsStore.delete(receiptId);
      return res.status(200).json({ receiptId, isPublic: false });
    }

    const sanitized: ServerPublicReceipt = {
      receiptId,
      playerName: String(body.playerName || 'Typist').trim().slice(0, 80) || 'Typist',
      playerAvatar: String(body.playerAvatar || '').trim().slice(0, 500),
      wpm: Math.max(0, Math.min(350, Number(body.wpm) || 0)),
      rawWpm: Math.max(0, Math.min(400, Number(body.rawWpm) || 0)),
      accuracy: Math.max(0, Math.min(100, Number(body.accuracy) || 0)),
      totalErrors: Math.max(0, Math.min(5000, Number(body.totalErrors) || 0)),
      charactersTyped: Math.max(0, Math.min(50000, Number(body.charactersTyped) || 0)),
      correctCharacters: Math.max(0, Math.min(50000, Number(body.correctCharacters) || 0)),
      incorrectCharacters: Math.max(0, Math.min(5000, Number(body.incorrectCharacters) || 0)),
      duration: Math.max(1, Math.min(3600, Number(body.duration) || 60)),
      difficulty: ALLOWED_DIFFICULTIES.includes(body.difficulty) ? body.difficulty : 'Medium',
      category: ALLOWED_CATEGORIES.includes(body.category) ? body.category : 'General Knowledge',
      mode: String(body.mode || 'Time Challenge').slice(0, 30),
      isPersonalRecord: Boolean(body.isPersonalRecord),
      previousBestWpm: Math.max(0, Math.min(350, Number(body.previousBestWpm) || 0)),
      improvementWpm: Math.max(0, Math.min(350, Number(body.improvementWpm) || 0)),
      achievementId: String(body.achievementId || '').slice(0, 40),
      isPublic: true,
      issuedAtIso: String(body.issuedAtIso || new Date().toISOString()).slice(0, 40),
    };

    publicReceiptsStore.set(receiptId, sanitized);
    return res.status(200).json({ receiptId, isPublic: true });
  } catch (error) {
    console.error('Receipt publish error:', error);
    return res.status(500).json({ error: 'Failed to update public receipt status.' });
  }
});

// GET /api/receipts/public/:receiptId
// Retrieve a zero-PII public receipt by receiptId
app.get('/api/receipts/public/:receiptId', (req: Request, res: Response) => {
  const rawId = String(req.params.receiptId || '').trim();
  if (!/^TR-[0-9]{4}-[A-Z0-9]{8,20}$/.test(rawId)) {
    return res.status(400).json({ error: 'Invalid TypeRush receipt identifier.' });
  }
  const found = publicReceiptsStore.get(rawId);
  if (!found || !found.isPublic) {
    return res.status(404).json({
      error: 'Receipt not found in server cache or marked private.',
    });
  }
  return res.status(200).json({ receipt: found });
});

// POST /api/leaderboard/sync
// Sync opt-in public leaderboard ranking (zero PII: no email exposed)
app.post('/api/leaderboard/sync', (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const uid = String(body.uid || '').trim().slice(0, 128);
    if (!uid) {
      return res.status(400).json({ error: 'Invalid user identifier.' });
    }
    if (body.optedIn === false) {
      leaderboardStore.delete(uid);
      return res.status(200).json({ synced: true, optedIn: false });
    }
    const entry: ServerLeaderboardEntry = {
      uid,
      displayName: String(body.displayName || 'Typist').trim().slice(0, 80) || 'Typist',
      bestWpm: Math.max(0, Math.min(350, Number(body.bestWpm) || 0)),
      averageAccuracy: Math.max(0, Math.min(100, Number(body.averageAccuracy) || 0)),
      testsCompleted: Math.max(1, Math.min(100000, Number(body.testsCompleted) || 1)),
      optedIn: true,
      updatedAtIso: new Date().toISOString(),
    };
    leaderboardStore.set(uid, entry);
    return res.status(200).json({ synced: true, entry });
  } catch (error) {
    console.error('Leaderboard sync error:', error);
    return res.status(500).json({ error: 'Failed to sync leaderboard entry.' });
  }
});

// GET /api/leaderboard
// Return top 100 opt-in public leaderboard entries
app.get('/api/leaderboard', (_req: Request, res: Response) => {
  const list = Array.from(leaderboardStore.values())
    .filter((e) => e.optedIn && e.bestWpm > 0)
    .sort((a, b) => {
      if (b.bestWpm !== a.bestWpm) return b.bestWpm - a.bestWpm;
      return b.averageAccuracy - a.averageAccuracy;
    })
    .slice(0, 100);
  return res.status(200).json({ entries: list });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TypeRush server running on http://localhost:${PORT}`);
  });
}

startServer();
