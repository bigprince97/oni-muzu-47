import ramen from '../assets/tiles/01-ramen.webp';
import sushi from '../assets/tiles/02-sushi.webp';
import onigiri from '../assets/tiles/03-onigiri.webp';
import takoyaki from '../assets/tiles/04-takoyaki.webp';
import taiyaki from '../assets/tiles/05-taiyaki.webp';
import parfait from '../assets/tiles/06-parfait.webp';
import curry from '../assets/tiles/07-curry.webp';
import dango from '../assets/tiles/08-dango.webp';
import tempura from '../assets/tiles/09-tempura.webp';
import omurice from '../assets/tiles/10-omurice.webp';
import gyoza from '../assets/tiles/11-gyoza.webp';
import melonpan from '../assets/tiles/12-melonpan.webp';
import yakitori from '../assets/tiles/13-yakitori.webp';
import kakigori from '../assets/tiles/14-kakigori.webp';
import purin from '../assets/tiles/15-purin.webp';
import daifuku from '../assets/tiles/16-daifuku.webp';
import { foodLabel, type Lang } from '../i18n.ts';

export type IconDef = {
  id: string;
  name: string;
  src: string;
};

export const ICONS: IconDef[] = [
  { id: 'ramen', name: 'ラーメン', src: ramen },
  { id: 'sushi', name: 'サーモン寿司', src: sushi },
  { id: 'onigiri', name: 'おにぎり', src: onigiri },
  { id: 'takoyaki', name: 'たこ焼き', src: takoyaki },
  { id: 'taiyaki', name: 'たい焼き', src: taiyaki },
  { id: 'parfait', name: '抹茶パフェ', src: parfait },
  { id: 'curry', name: 'カレーライス', src: curry },
  { id: 'dango', name: '三色だんご', src: dango },
  { id: 'tempura', name: 'えび天ぷら', src: tempura },
  { id: 'omurice', name: 'オムライス', src: omurice },
  { id: 'gyoza', name: '餃子', src: gyoza },
  { id: 'melonpan', name: 'メロンパン', src: melonpan },
  { id: 'yakitori', name: '焼き鳥', src: yakitori },
  { id: 'kakigori', name: 'いちごかき氷', src: kakigori },
  { id: 'purin', name: 'プリン', src: purin },
  { id: 'daifuku', name: 'いちご大福', src: daifuku },
];

/** Decode every food tile once so newly uncovered cards do not hitch on first paint. */
export function preloadTileImages(): void {
  if (typeof Image === 'undefined') return;
  for (const icon of ICONS) {
    const image = new Image();
    image.decoding = 'async';
    image.src = icon.src;
    if (typeof image.decode === 'function') void image.decode().catch(() => undefined);
  }
}

export function iconName(type: number, lang: Lang = 'ja'): string {
  const icon = ICONS[type];
  return icon ? foodLabel(lang, icon.id) : foodLabel(lang, '');
}

export function TileGlyph({ type }: { type: number }) {
  const icon = ICONS[type] ?? ICONS[0];
  return <img className="tile-img" src={icon.src} alt="" draggable={false} />;
}

export function DarumaMascot() {
  return (
    <svg viewBox="0 0 160 150" className="mascot" aria-hidden="true">
      <ellipse cx="80" cy="138" rx="46" ry="8" fill="rgba(80,40,20,.15)" />
      <circle cx="80" cy="78" r="52" fill="#e23b2f" stroke="#2a2118" strokeWidth="3" />
      <ellipse cx="80" cy="90" rx="32" ry="26" fill="#fffdf8" stroke="#2a2118" strokeWidth="2.5" />
      <path d="M52 74 Q62 60 74 74" stroke="#2a2118" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M86 74 Q98 60 108 74" stroke="#2a2118" strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx="66" cy="90" r="5" fill="#2a2118" />
      <circle cx="96" cy="90" r="5.5" fill="none" stroke="#2a2118" strokeWidth="2.4" />
      <path d="M70 104 Q80 112 90 104" stroke="#e23b2f" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M36 84 H50" stroke="#f2c14d" strokeWidth="6" strokeLinecap="round" />
      <path d="M110 84 H124" stroke="#f2c14d" strokeWidth="6" strokeLinecap="round" />
      <path d="M118 36 C128 28 138 36 132 48" stroke="#7ec8e8" strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx="130" cy="52" r="4" fill="#7ec8e8" />
    </svg>
  );
}
