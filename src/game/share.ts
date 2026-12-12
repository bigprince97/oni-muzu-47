import { translate, type Lang, type MessageKey } from '../i18n.ts';

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function roastKey(input: { won: boolean; remaining: number; elapsedMs: number; stage: 1 | 2 }): MessageKey {
  if (!input.won && input.stage === 1) return 'roastTutorial';
  if (input.won) {
    if (input.elapsedMs < 90_000) return 'roastLegend';
    if (input.elapsedMs < 180_000) return 'roastHero';
    if (input.elapsedMs < 300_000) return 'roastSlayer';
    return 'roastClutch';
  }
  if (input.remaining <= 15) return 'roastClose';
  if (input.remaining <= 36) return 'roastSaw';
  if (input.remaining <= 72) return 'roastFodder';
  if (input.remaining <= 100) return 'roastTray';
  return 'roastBlank';
}

export function roastTitle(input: { won: boolean; remaining: number; elapsedMs: number; stage: 1 | 2 }, lang: Lang = 'ja'): string {
  return translate(lang, roastKey(input));
}

export function buildShareText(input: {
  prefectureName: string;
  won: boolean;
  remaining: number;
  elapsedMs: number;
  stage: 1 | 2;
  clearRate: number | null;
  dateLabel: string;
  lang?: Lang;
}): { title: string; text: string } {
  const lang = input.lang ?? 'ja';
  const title = roastTitle(input, lang);
  const rate = input.clearRate == null ? translate(lang, 'measuring') : `${(input.clearRate * 100).toFixed(1)}%`;
  const detail = input.won
    ? translate(lang, 'shareWin', {
        name: input.prefectureName,
        title,
        date: input.dateLabel,
        time: formatClock(input.elapsedMs),
      })
    : translate(lang, 'shareLose', {
        name: input.prefectureName,
        title,
        remaining: input.remaining,
      });
  const text = [
    translate(lang, 'shareHeader'),
    detail,
    translate(lang, 'todayRateLine', { rate }),
    translate(lang, 'eyebrow'),
    translate(lang, 'shareTags'),
  ].join('\n');
  return { title, text };
}

export function buildTweetIntent(text: string, pageUrl: string): string {
  const url = new URL('https://twitter.com/intent/tweet');
  url.searchParams.set('text', text);
  url.searchParams.set('url', pageUrl);
  return url.toString();
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', 'true');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
