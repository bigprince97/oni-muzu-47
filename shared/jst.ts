/** Calendar date in Asia/Tokyo, `YYYY-MM-DD`. The daily puzzle rolls over at 00:00 JST. */
export function jstDateString(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

/** `12月11日（金）` for a `YYYY-MM-DD` JST date. */
export function formatJstDateLabel(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map((part) => Number(part));
  if (!year || !month || !day) return dateStr;
  const noonJst = new Date(`${dateStr}T12:00:00+09:00`);
  const weekday = WEEKDAYS[noonJst.getUTCDay()] ?? '';
  return `${month}月${day}日（${weekday}）`;
}
