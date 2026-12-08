import { expect, test } from '@playwright/test';

test.describe('Owner Audio Assets Delivery', () => {
  test('serves owner background-music.mp3 and game-over.mp3 with audio/mpeg MIME type', async ({
    request,
  }) => {
    const bgmRes = await request.get('http://127.0.0.1:4179/audio/background-music.mp3');
    expect(bgmRes.status()).toBe(200);
    expect(bgmRes.headers()['content-type']).toContain('audio/mpeg');
    const bgmBody = await bgmRes.body();
    expect(bgmBody.byteLength).toBeGreaterThan(100_000);

    const gameOverRes = await request.get('http://127.0.0.1:4179/audio/game-over.mp3');
    expect(gameOverRes.status()).toBe(200);
    expect(gameOverRes.headers()['content-type']).toContain('audio/mpeg');
    const gameOverBody = await gameOverRes.body();
    expect(gameOverBody.byteLength).toBeGreaterThan(10_000);
  });
});
