import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildShareText, buildTweetIntent, roastTitle } from '../src/game/share.ts';

test('share card builds a Twitter intent with a roast and the prefecture', () => {
  assert.equal(roastTitle({ won: false, remaining: 8, elapsedMs: 40_000, stage: 2 }), 'あと数枚で発狂');
  assert.equal(roastTitle({ won: false, remaining: 50, elapsedMs: 20_000, stage: 2 }), '第2ステージの養分');
  assert.equal(roastTitle({ won: true, remaining: 0, elapsedMs: 70_000, stage: 2 }), '伝説の都道府県代表');

  const share = buildShareText({
    prefectureName: '東京都',
    won: false,
    remaining: 42,
    elapsedMs: 55_000,
    stage: 2,
    clearRate: 0.032,
    dateLabel: '12月11日（金）',
  });
  assert.match(share.text, /東京都/);
  assert.match(share.text, /残り42枚/);
  assert.match(share.text, /3\.2%/);
  const intent = buildTweetIntent(share.text, 'https://example.com/game');
  assert.ok(intent.startsWith('https://twitter.com/intent/tweet?'));
  const parsed = new URL(intent);
  assert.match(parsed.searchParams.get('text') ?? '', /鬼ムズ！47都道府県 3マッチ/);
  assert.equal(parsed.searchParams.get('url'), 'https://example.com/game');
});
