export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function roastTitle(input: { won: boolean; remaining: number; elapsedMs: number; stage: 1 | 2 }): string {
  if (!input.won && input.stage === 1) return 'チュートリアルで詰んだ伝説';
  if (input.won) {
    if (input.elapsedMs < 90_000) return '伝説の都道府県代表';
    if (input.elapsedMs < 180_000) return '県民の英雄';
    if (input.elapsedMs < 300_000) return '鬼を倒した猛者';
    return '粘り勝ちの県民';
  }
  if (input.remaining <= 15) return 'あと数枚で発狂';
  if (input.remaining <= 36) return '勝利が見えてた犠牲者';
  if (input.remaining <= 72) return '第2ステージの養分';
  if (input.remaining <= 100) return 'トレイが先に負けた';
  return '開幕で茫然自失';
}

export function buildShareText(input: {
  prefectureName: string;
  won: boolean;
  remaining: number;
  elapsedMs: number;
  stage: 1 | 2;
  clearRate: number | null;
  dateLabel: string;
}): { title: string; text: string } {
  const title = roastTitle(input);
  const rate = input.clearRate == null ? '計測中' : `${(input.clearRate * 100).toFixed(1)}%`;
  const detail = input.won
    ? `【${input.prefectureName}】${title}\n${input.dateLabel}の鬼ムズを ${formatClock(input.elapsedMs)} でクリア！`
    : `【${input.prefectureName}】${title}\n残り${input.remaining}枚で撃沈…`;
  const text = [
    '鬼ムズ！47都道府県 3マッチ',
    detail,
    `本日のクリア率 ${rate}`,
    '99%が第2ステージで詰む!?',
    '#鬼ムズ47 #都道府県3マッチ',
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
