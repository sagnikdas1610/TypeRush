import { describe, expect, it } from 'vitest';
import { runProductionSmokeTests } from '../../scripts/smokeTestProduction';

interface MockRouteConfig {
  landingStatus?: number;
  landingHtml?: string;
  omitSecurityHeaders?: boolean;
  bgmStatus?: number;
  bgmBytes?: number;
  gameOverStatus?: number;
  gameOverBytes?: number;
  levelsStatus?: number;
  levelsCode?: string;
  receiptStatus?: number;
  receiptCode?: string;
  spaStatus?: number;
}

function createMockProductionFetch(config: MockRouteConfig = {}): typeof fetch {
  return (async (input: string | URL | Request): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(rawUrl);
    const pathname = url.pathname;

    if (pathname === '/') {
      const headers = new Headers({
        'content-type': 'text/html; charset=utf-8',
      });
      if (!config.omitSecurityHeaders) {
        headers.set('x-content-type-options', 'nosniff');
        headers.set('x-frame-options', 'DENY');
        headers.set('referrer-policy', 'strict-origin-when-cross-origin');
        headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
        headers.set('strict-transport-security', 'max-age=63072000; includeSubDomains; preload');
      }
      return new Response(
        config.landingHtml ?? '<!doctype html><html><head><title>TypeRush 2.0</title></head></html>',
        {
          status: config.landingStatus ?? 200,
          headers,
        },
      );
    }

    if (pathname === '/audio/background-music.mp3') {
      const bytes = new Uint8Array(config.bgmBytes ?? 150_000);
      return new Response(bytes, {
        status: config.bgmStatus ?? 200,
        headers: { 'content-type': 'audio/mpeg' },
      });
    }

    if (pathname === '/audio/game-over.mp3') {
      const bytes = new Uint8Array(config.gameOverBytes ?? 25_000);
      return new Response(bytes, {
        status: config.gameOverStatus ?? 200,
        headers: { 'content-type': 'audio/mpeg' },
      });
    }

    if (pathname === '/api/game/levels') {
      return new Response(
        JSON.stringify({
          error: { code: config.levelsCode ?? 'MISSING_AUTH_TOKEN' },
        }),
        {
          status: config.levelsStatus ?? 401,
          headers: { 'content-type': 'application/json' },
        },
      );
    }

    if (pathname === '/api/receipts/TR-2026-SMOKETEST00') {
      return new Response(
        JSON.stringify({
          error: { code: config.receiptCode ?? 'RECEIPT_NOT_FOUND' },
        }),
        {
          status: config.receiptStatus ?? 404,
          headers: { 'content-type': 'application/json' },
        },
      );
    }

    if (pathname === '/receipt/TR-2026-SMOKETEST00') {
      return new Response('<!doctype html><html><body>TypeRush Receipt</body></html>', {
        status: config.spaStatus ?? 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }

    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;
}

describe('Production Smoke Test Runner', () => {
  it('passes all 7 checks on a healthy production deployment', async () => {
    const report = await runProductionSmokeTests('https://typerush.vercel.app/', {
      fetchImpl: createMockProductionFetch(),
    });

    expect(report.baseUrl).toBe('https://typerush.vercel.app');
    expect(report.passed).toBe(true);
    expect(report.checks).toHaveLength(7);
    expect(report.checks.every((check) => check.passed)).toBe(true);
  });

  it('fails when security headers are missing by default, and warns when --local disables header enforcement', async () => {
    const strictReport = await runProductionSmokeTests('https://typerush.vercel.app', {
      fetchImpl: createMockProductionFetch({ omitSecurityHeaders: true }),
    });
    expect(strictReport.passed).toBe(false);
    const strictSecCheck = strictReport.checks.find((c) => c.id === 'security-headers');
    expect(strictSecCheck?.passed).toBe(false);
    expect(strictSecCheck?.required).toBe(true);

    const localReport = await runProductionSmokeTests('http://127.0.0.1:4173', {
      fetchImpl: createMockProductionFetch({ omitSecurityHeaders: true }),
      requireSecurityHeaders: false,
    });
    expect(localReport.passed).toBe(true);
    const localSecCheck = localReport.checks.find((c) => c.id === 'security-headers');
    expect(localSecCheck?.passed).toBe(false);
    expect(localSecCheck?.required).toBe(false);
  });

  it('fails loudly when an audio asset or protected API guard regresses', async () => {
    const report = await runProductionSmokeTests('https://typerush.vercel.app', {
      fetchImpl: createMockProductionFetch({
        bgmBytes: 512,
        levelsStatus: 200,
        levelsCode: 'NONE',
      }),
    });

    expect(report.passed).toBe(false);
    expect(report.checks.find((c) => c.id === 'audio-bgm')?.passed).toBe(false);
    expect(report.checks.find((c) => c.id === 'api-auth-guard')?.passed).toBe(false);
    expect(report.checks.find((c) => c.id === 'audio-game-over')?.passed).toBe(true);
  });

  it('rejects URLs without an http or https protocol', async () => {
    await expect(runProductionSmokeTests('typerush.vercel.app')).rejects.toThrow(
      /Expected http:\/\/ or https:\/\//i,
    );
  });
});
