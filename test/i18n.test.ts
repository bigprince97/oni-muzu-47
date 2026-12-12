import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LANGS,
  LANG_KEY,
  cycleLang,
  dictionary,
  getLang,
  htmlLang,
  messageKeys,
  nextLang,
  readStoredLang,
  setLang,
  translate,
} from '../src/i18n.ts';

test('ja, zh, and en dictionaries have the same complete keys', () => {
  const keys = messageKeys();
  assert.ok(keys.includes('resume'));
  assert.ok(keys.includes('badge_ace'));
  assert.ok(keys.includes('food_ramen'));
  for (const lang of LANGS) {
    const bag = dictionary(lang);
    assert.equal(Object.keys(bag).length, keys.length);
    for (const key of keys) {
      assert.equal(typeof bag[key], 'string', `${lang}.${key}`);
      assert.ok(bag[key].trim().length > 0, `${lang}.${key} is empty`);
    }
  }
  assert.notEqual(translate('ja', 'play'), translate('zh', 'play'));
  assert.notEqual(translate('zh', 'play'), translate('en', 'play'));
  assert.equal(translate('ja', 'combo', { n: 4 }), 'コンボ ×4');
  assert.equal(translate('en', 'clearsOf', { clears: 2, attempts: 9 }), '2 clears / 9 tries');
});

test('language switch cycles JA → 中文 → EN and round-trips through storage', () => {
  const memory = new Map<string, string>();
  const storage = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value);
    },
  };
  assert.equal(readStoredLang(storage), 'ja');
  assert.equal(readStoredLang({ getItem: () => 'en' }), 'en');
  assert.equal(readStoredLang({ getItem: () => 'nope' }), 'ja');
  storage.setItem(LANG_KEY, 'zh');
  assert.equal(readStoredLang(storage), 'zh');
  assert.deepEqual([nextLang('ja'), nextLang('zh'), nextLang('en')], ['zh', 'en', 'ja']);
  assert.equal(htmlLang('zh'), 'zh-Hans');
  assert.equal(htmlLang('ja'), 'ja');

  setLang('ja');
  assert.equal(cycleLang(), 'zh');
  assert.equal(getLang(), 'zh');
  assert.equal(cycleLang(), 'en');
  assert.equal(cycleLang(), 'ja');
  assert.equal(getLang(), 'ja');
});
