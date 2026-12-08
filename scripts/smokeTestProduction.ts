export interface SmokeCheckResult {
  id: string;
  name: string;
  passed: boolean;
  required: boolean;
  status?: number;
  detail: string;
}

export interface SmokeTestOptions {
  fetchImpl?: typeof fetch;
  requireSecurityHeaders?: boolean;
}

export interface SmokeTestReport {
  baseUrl: string;
  checkedAt: string;
  passed: boolean;
  checks: SmokeCheckResult[];
}

function normalizeBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error(`Invalid target URL "${rawUrl}". Expected http:// or https:// URL.`);
  }
  return trimmed;
}

async function readJsonSafe(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await response.json();
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function extractErrorCode(payload: Record<string, unknown> | null): string | undefined {
  if (!payload) return undefined;
  const err = payload.error;
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  if (typeof payload.code === 'string') {
    return payload.code;
  }
  return undefined;
}

function validateSecurityHeaders(headers: Headers): { passed: boolean; detail: string } {
  const missingOrInvalid: string[] = [];

  const xContentType = headers.get('x-content-type-options')?.trim().toLowerCase();
  if (xContentType !== 'nosniff') {
    missingOrInvalid.push(`x-content-type-options="${xContentType ?? 'missing'}"`);
  }

  const xFrame = headers.get('x-frame-options')?.trim().toLowerCase();
  if (xFrame !== 'deny') {
    missingOrInvalid.push(`x-frame-options="${xFrame ?? 'missing'}"`);
  }

  const referrerPolicy = headers.get('referrer-policy')?.trim().toLowerCase();
  if (referrerPolicy !== 'strict-origin-when-cross-origin') {
    missingOrInvalid.push(`referrer-policy="${referrerPolicy ?? 'missing'}"`);
  }

  const permissionsPolicy = headers.get('permissions-policy')?.toLowerCase() ?? '';
  if (!permissionsPolicy.includes('camera=()')) {
    missingOrInvalid.push(`permissions-policy="${headers.get('permissions-policy') ?? 'missing'}"`);
  }

  const hsts = headers.get('strict-transport-security')?.toLowerCase() ?? '';
  if (!hsts.includes('max-age=')) {
    missingOrInvalid.push(`strict-transport-security="${headers.get('strict-transport-security') ?? 'missing'}"`);
  }

  if (missingOrInvalid.length > 0) {
    return {
      passed: false,
      detail: `Missing or invalid security headers: ${missingOrInvalid.join(', ')}`,
    };
  }

  return {
    passed: true,
    detail: 'All 5 Vercel security headers verified.',
  };
}

/**
 * Runs live production readiness checks against a deployed TypeRush 2.0 base URL.
 */
export async function runProductionSmokeTests(
  baseUrl: string,
  options?: SmokeTestOptions,
): Promise<SmokeTestReport> {
  const normalizedBaseUrl = normalizeBaseUrl(baseUrl);
  const fetchImpl = options?.fetchImpl ?? fetch;
  const requireSecurityHeaders = options?.requireSecurityHeaders ?? true;
  const checks: SmokeCheckResult[] = [];

  // 1 & 2. Landing page HTML + Security Headers
  try {
    const landingResponse = await fetchImpl(`${normalizedBaseUrl}/`, { method: 'GET' });
    const contentType = landingResponse.headers.get('content-type')?.toLowerCase() ?? '';
    const html = await landingResponse.text();
    const htmlOk =
      landingResponse.status === 200 &&
      contentType.includes('text/html') &&
      html.includes('TypeRush');

    checks.push({
      id: 'landing-html',
      name: 'Landing Page HTML',
      passed: htmlOk,
      required: true,
      status: landingResponse.status,
      detail: htmlOk
        ? 'HTTP 200 text/html containing TypeRush title/brand.'
        : `Unexpected response: status=${landingResponse.status}, content-type="${contentType}"`,
    });

    const headerCheck = validateSecurityHeaders(landingResponse.headers);
    checks.push({
      id: 'security-headers',
      name: 'Security Headers',
      passed: headerCheck.passed,
      required: requireSecurityHeaders,
      status: landingResponse.status,
      detail: headerCheck.detail,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    checks.push({
      id: 'landing-html',
      name: 'Landing Page HTML',
      passed: false,
      required: true,
      detail: `Request failed: ${message}`,
    });
    checks.push({
      id: 'security-headers',
      name: 'Security Headers',
      passed: false,
      required: requireSecurityHeaders,
      detail: `Skipped due to landing page error: ${message}`,
    });
  }

  // 3. Background Music Asset
  try {
    const bgmRes = await fetchImpl(`${normalizedBaseUrl}/audio/background-music.mp3`, {
      method: 'GET',
    });
    const contentType = bgmRes.headers.get('content-type')?.toLowerCase() ?? '';
    const buf = await bgmRes.arrayBuffer();
    const ok = bgmRes.status === 200 && contentType.includes('audio/') && buf.byteLength >= 100_000;

    checks.push({
      id: 'audio-bgm',
      name: 'Background Music Asset',
      passed: ok,
      required: true,
      status: bgmRes.status,
      detail: ok
        ? `HTTP 200 ${contentType} (${buf.byteLength} bytes).`
        : `Expected HTTP 200 audio/* >= 100000 bytes; got status=${bgmRes.status}, content-type="${contentType}", bytes=${buf.byteLength}`,
    });
  } catch (error) {
    checks.push({
      id: 'audio-bgm',
      name: 'Background Music Asset',
      passed: false,
      required: true,
      detail: `Request failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }

  // 4. Game Over Audio Asset
  try {
    const goRes = await fetchImpl(`${normalizedBaseUrl}/audio/game-over.mp3`, {
      method: 'GET',
    });
    const contentType = goRes.headers.get('content-type')?.toLowerCase() ?? '';
    const buf = await goRes.arrayBuffer();
    const ok = goRes.status === 200 && contentType.includes('audio/') && buf.byteLength >= 10_000;

    checks.push({
      id: 'audio-game-over',
      name: 'Game Over Audio Asset',
      passed: ok,
      required: true,
      status: goRes.status,
      detail: ok
        ? `HTTP 200 ${contentType} (${buf.byteLength} bytes).`
        : `Expected HTTP 200 audio/* >= 10000 bytes; got status=${goRes.status}, content-type="${contentType}", bytes=${buf.byteLength}`,
    });
  } catch (error) {
    checks.push({
      id: 'audio-game-over',
      name: 'Game Over Audio Asset',
      passed: false,
      required: true,
      detail: `Request failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }

  // 5. Protected API Auth Guard
  try {
    const levelsRes = await fetchImpl(`${normalizedBaseUrl}/api/game/levels`, {
      method: 'GET',
    });
    const payload = await readJsonSafe(levelsRes);
    const code = extractErrorCode(payload);
    const ok =
      levelsRes.status === 401 &&
      (code === 'MISSING_AUTH_TOKEN' || code === 'UNAUTHORIZED');

    checks.push({
      id: 'api-auth-guard',
      name: 'Protected API Auth Guard',
      passed: ok,
      required: true,
      status: levelsRes.status,
      detail: ok
        ? `HTTP 401 (${code}) when unauthenticated.`
        : `Expected HTTP 401 MISSING_AUTH_TOKEN/UNAUTHORIZED; got status=${levelsRes.status}, code="${code ?? 'none'}"`,
    });
  } catch (error) {
    checks.push({
      id: 'api-auth-guard',
      name: 'Protected API Auth Guard',
      passed: false,
      required: true,
      detail: `Request failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }

  // 6. Public Receipt Anti-Leakage Guard
  try {
    const receiptRes = await fetchImpl(`${normalizedBaseUrl}/api/receipts/TR-2026-SMOKETEST00`, {
      method: 'GET',
    });
    const payload = await readJsonSafe(receiptRes);
    const code = extractErrorCode(payload);
    const ok = receiptRes.status === 404 && code === 'RECEIPT_NOT_FOUND';

    checks.push({
      id: 'receipt-anti-leakage',
      name: 'Public Receipt Anti-Leakage Guard',
      passed: ok,
      required: true,
      status: receiptRes.status,
      detail: ok
        ? 'HTTP 404 (RECEIPT_NOT_FOUND) for unknown/non-public receipt.'
        : `Expected HTTP 404 RECEIPT_NOT_FOUND; got status=${receiptRes.status}, code="${code ?? 'none'}"`,
    });
  } catch (error) {
    checks.push({
      id: 'receipt-anti-leakage',
      name: 'Public Receipt Anti-Leakage Guard',
      passed: false,
      required: true,
      detail: `Request failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }

  // 7. SPA Rewrite Fallback
  try {
    const spaRes = await fetchImpl(`${normalizedBaseUrl}/receipt/TR-2026-SMOKETEST00`, {
      method: 'GET',
    });
    const contentType = spaRes.headers.get('content-type')?.toLowerCase() ?? '';
    const ok = spaRes.status === 200 && contentType.includes('text/html');

    checks.push({
      id: 'spa-rewrite',
      name: 'SPA Rewrite Fallback',
      passed: ok,
      required: true,
      status: spaRes.status,
      detail: ok
        ? 'HTTP 200 text/html returned for deep SPA route.'
        : `Expected HTTP 200 text/html; got status=${spaRes.status}, content-type="${contentType}"`,
    });
  } catch (error) {
    checks.push({
      id: 'spa-rewrite',
      name: 'SPA Rewrite Fallback',
      passed: false,
      required: true,
      detail: `Request failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }

  return {
    baseUrl: normalizedBaseUrl,
    checkedAt: new Date().toISOString(),
    passed: checks.every((c) => !c.required || c.passed),
    checks,
  };
}

const isCliEntry =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes('smokeTestProduction');

if (isCliEntry) {
  const args = process.argv.slice(2);
  const isLocal = args.includes('--local');
  const urlArg = args.find((arg) => !arg.startsWith('--')) ?? process.env.SMOKE_TEST_URL;

  if (!urlArg) {
    console.error(
      'Usage: npx tsx scripts/smokeTestProduction.ts <https://your-app.vercel.app> [--local]',
    );
    process.exitCode = 1;
  } else {
    void runProductionSmokeTests(urlArg, {
      requireSecurityHeaders: !isLocal,
    })
      .then((report) => {
        console.log(`TypeRush 2.0 Production Smoke Test -> ${report.baseUrl}`);
        for (const check of report.checks) {
          const tag = check.passed ? '[PASS]' : check.required ? '[FAIL]' : '[WARN]';
          console.log(`${tag} ${check.name}: ${check.detail}`);
        }
        if (!report.passed) {
          process.exitCode = 1;
        }
      })
      .catch((error) => {
        console.error('[FAIL] Smoke test aborted:', error instanceof Error ? error.message : error);
        process.exitCode = 1;
      });
  }
}
