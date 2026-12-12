import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LegalFooter, LegalPage } from '../src/components/LegalPages.tsx';
import { liveRewardedAdsEnabled, requestRewardedAd } from '../src/game/ads.ts';
import { legalRouteFromPath } from '../src/game/legal.ts';

test('rewarded ads fall back when no AdSense publisher id is configured', async () => {
  assert.equal(liveRewardedAdsEnabled(), false);
  assert.equal(await requestRewardedAd(), true);
});

test('legal routes resolve and the pages render the required notices', () => {
  assert.equal(legalRouteFromPath('/privacy'), 'privacy');
  assert.equal(legalRouteFromPath('/terms/'), 'terms');
  assert.equal(legalRouteFromPath('/contact'), 'contact');
  assert.equal(legalRouteFromPath('/api/leaderboard'), null);

  const footer = renderToStaticMarkup(createElement(LegalFooter, { onNavigate: () => undefined }));
  assert.match(footer, /href="\/privacy"/);
  assert.match(footer, /href="\/terms"/);
  assert.match(footer, /href="\/contact"/);
  assert.match(footer, /プライバシーポリシー/);

  const privacy = renderToStaticMarkup(createElement(LegalPage, { route: 'privacy', onHome: () => undefined }));
  assert.match(privacy, /プライバシーポリシー/);
  assert.match(privacy, /https:\/\/adssettings\.google\.com\//);
  assert.match(privacy, /https:\/\/policies\.google\.com\/technologies\/ads/);
  assert.match(privacy, /localStorage/);
  assert.match(privacy, /個人を特定できる情報は収集しません/);

  const terms = renderToStaticMarkup(createElement(LegalPage, { route: 'terms', onHome: () => undefined }));
  assert.match(terms, /利用規約/);
  assert.match(terms, /収益化は OK/);
  assert.match(terms, /ランキングへの不正/);

  const contact = renderToStaticMarkup(createElement(LegalPage, { route: 'contact', onHome: () => undefined }));
  assert.match(contact, /鬼ムズ！47都道府県 3マッチ 運営チーム/);
  assert.match(contact, /VITE_CONTACT_EMAIL/);
});
