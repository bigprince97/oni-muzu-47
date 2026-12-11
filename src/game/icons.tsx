import type { ReactNode } from 'react';

const ink = '#2a2118';

export type IconDef = {
  id: string;
  name: string;
  color: string;
  plate: string;
  render: () => ReactNode;
};

function Plate({ fill }: { fill: string }) {
  return <rect x="2" y="2" width="60" height="60" rx="16" fill={fill} />;
}

export const ICONS: IconDef[] = [
  {
    id: 'onigiri',
    name: 'おにぎり',
    color: '#fffdf8',
    plate: '#fff6ea',
    render: () => (
      <>
        <Plate fill="#fff6ea" />
        <path d="M32 9 L55 53 H9 Z" fill="#fffdf8" stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M17 36 H47 L43 50 H21 Z" fill="#1f7a45" stroke="#145232" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="32" cy="29" r="4.4" fill="#e23b4a" />
        <circle cx="30.6" cy="27.6" r="1.3" fill="#fff" />
      </>
    ),
  },
  {
    id: 'sushi',
    name: 'サーモン寿司',
    color: '#ff7a2f',
    plate: '#fff1e6',
    render: () => (
      <>
        <Plate fill="#fff1e6" />
        <ellipse cx="32" cy="42" rx="22" ry="11" fill="#fffdf8" stroke={ink} strokeWidth="2.2" />
        <path d="M11 31 Q32 14 53 31 Q32 42 11 31 Z" fill="#ff7a2f" stroke="#c44e12" strokeWidth="2.1" />
        <path d="M18 28 Q26 23 32 28" stroke="#fff7ef" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <path d="M34 27 Q42 22 48 28" stroke="#fff7ef" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'ramen',
    name: 'ラーメン',
    color: '#f0c14d',
    plate: '#fff7d6',
    render: () => (
      <>
        <Plate fill="#fff7d6" />
        <path d="M10 30 H54 L49 54 H15 Z" fill="#f2c14d" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
        <ellipse cx="32" cy="31" rx="20" ry="7" fill="#ffe08a" stroke={ink} strokeWidth="2" />
        <path d="M18 34 Q26 39 34 34 T50 35" stroke="#c9842a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <path d="M16 40 Q26 45 36 39" stroke="#e7b15a" strokeWidth="2" fill="none" />
        <circle cx="43" cy="36" r="4.6" fill="#ff8fb8" stroke="#fff" strokeWidth="1.5" />
        <circle cx="43" cy="36" r="1.5" fill="#fff" />
        <path d="M22 20 L17 8" stroke={ink} strokeWidth="2.3" strokeLinecap="round" />
        <path d="M29 18 L26 7" stroke="#8a5a32" strokeWidth="2.3" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'takoyaki',
    name: 'たこ焼き',
    color: '#d97a3a',
    plate: '#fff0e6',
    render: () => (
      <>
        <Plate fill="#fff0e6" />
        <path d="M8 36 H56 L50 55 H14 Z" fill="#6b3a22" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="22" cy="32" r="9" fill="#e08948" stroke={ink} strokeWidth="2" />
        <circle cx="36" cy="27" r="9.5" fill="#f0944e" stroke={ink} strokeWidth="2" />
        <circle cx="47" cy="36" r="8" fill="#d06a30" stroke={ink} strokeWidth="2" />
        <path d="M15 30 Q28 24 40 32 T54 28" stroke="#4a2414" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <path d="M16 35 Q30 30 44 37" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M30 18 L32 11" stroke="#2f8a45" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M40 16 L43 9" stroke="#2f8a45" strokeWidth="2.2" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'taiyaki',
    name: 'たい焼き',
    color: '#c56b34',
    plate: '#fff3e4',
    render: () => (
      <>
        <Plate fill="#fff3e4" />
        <path
          d="M8 34 C8 22 22 14 34 18 C46 10 62 22 56 34 C62 46 46 56 34 50 C20 58 8 48 8 34 Z"
          fill="#c56b34"
          stroke={ink}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <circle cx="46" cy="32" r="2.3" fill={ink} />
        <path d="M50 27 L58 20" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
        <path d="M16 32 Q24 28 30 34" stroke="#f6d2a8" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <path d="M18 40 Q26 36 32 42" stroke="#f6d2a8" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'matcha',
    name: '抹茶',
    color: '#1f8a4c',
    plate: '#e5f6e8',
    render: () => (
      <>
        <Plate fill="#e5f6e8" />
        <path d="M14 28 H50 L45 54 H19 Z" fill="#1f8a4c" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
        <ellipse cx="32" cy="29" rx="18" ry="8" fill="#e7f8d8" stroke={ink} strokeWidth="2" />
        <ellipse cx="32" cy="29" rx="8" ry="3.4" fill="#7dce6a" />
        <path d="M50 34 H58" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'dango',
    name: '三色だんご',
    color: '#ff8fb8',
    plate: '#fff0f5',
    render: () => (
      <>
        <Plate fill="#fff0f5" />
        <path d="M32 8 V58" stroke="#c9854a" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="32" cy="16" r="9" fill="#ff8fb8" stroke={ink} strokeWidth="2" />
        <circle cx="32" cy="33" r="9" fill="#fffdf8" stroke={ink} strokeWidth="2" />
        <circle cx="32" cy="50" r="9" fill="#6fce86" stroke={ink} strokeWidth="2" />
      </>
    ),
  },
  {
    id: 'pudding',
    name: 'プリン',
    color: '#ffd56a',
    plate: '#fff8e4',
    render: () => (
      <>
        <Plate fill="#fff8e4" />
        <path d="M16 26 H48 L44 54 H20 Z" fill="#ffd56a" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M16 26 H48 C46 18 40 16 36 22 C34 16 26 16 22 22 C20 18 18 22 16 26 Z" fill="#c47b2a" stroke={ink} strokeWidth="2" />
        <ellipse cx="32" cy="40" rx="7" ry="3.2" fill="#ffe9a8" />
        <path d="M40 30 C44 34 44 40 40 42" stroke="#e0a24a" strokeWidth="2" fill="none" />
      </>
    ),
  },
  {
    id: 'melonpan',
    name: 'メロンパン',
    color: '#f3c07a',
    plate: '#fff6e8',
    render: () => (
      <>
        <Plate fill="#fff6e8" />
        <circle cx="32" cy="34" r="20" fill="#f3c07a" stroke={ink} strokeWidth="2.2" />
        <circle cx="32" cy="36" r="11" fill="#ffe3b8" />
        <path d="M20 26 Q32 22 44 27" stroke="#a86b32" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M18 34 H46" stroke="#a86b32" strokeWidth="2" strokeLinecap="round" />
        <path d="M20 42 Q32 46 44 40" stroke="#a86b32" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M26 18 V50" stroke="#a86b32" strokeWidth="2" strokeLinecap="round" />
        <path d="M38 18 V50" stroke="#a86b32" strokeWidth="2" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'maneki',
    name: '招き猫',
    color: '#fff',
    plate: '#fff5f5',
    render: () => (
      <>
        <Plate fill="#fff5f5" />
        <ellipse cx="30" cy="46" rx="15" ry="11" fill="#fff" stroke={ink} strokeWidth="2.2" />
        <circle cx="28" cy="28" r="12" fill="#fff" stroke={ink} strokeWidth="2.2" />
        <path d="M18 24 L20 12 L28 22 Z" fill="#fff" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
        <path d="M30 20 L36 11 L40 24 Z" fill="#fff" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
        <path d="M21 18 L24 15 L27 20" fill="#ffb7c8" />
        <ellipse cx="48" cy="30" rx="6" ry="8" fill="#fff" stroke={ink} strokeWidth="2" transform="rotate(-18 48 30)" />
        <circle cx="24" cy="28" r="1.5" fill={ink} />
        <circle cx="32" cy="28" r="1.5" fill={ink} />
        <path d="M26 32 L28 34 L31 32" stroke={ink} strokeWidth="1.4" fill="none" strokeLinejoin="round" />
        <path d="M18 38 H40" stroke="#e23b2f" strokeWidth="4" strokeLinecap="round" />
        <circle cx="30" cy="40" r="3.3" fill="#f2c14d" stroke={ink} strokeWidth="1.2" />
      </>
    ),
  },
  {
    id: 'daruma',
    name: 'だるま',
    color: '#e23b2f',
    plate: '#ffe8e4',
    render: () => (
      <>
        <Plate fill="#ffe8e4" />
        <circle cx="32" cy="34" r="20" fill="#e23b2f" stroke={ink} strokeWidth="2.2" />
        <ellipse cx="32" cy="38" rx="12" ry="10" fill="#fffdf8" stroke={ink} strokeWidth="1.8" />
        <path d="M21 33 Q26 27 31 33" stroke={ink} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <path d="M33 33 Q38 27 43 33" stroke={ink} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <circle cx="27" cy="39" r="2.1" fill={ink} />
        <circle cx="37" cy="39" r="2.5" fill="none" stroke={ink} strokeWidth="1.7" />
        <path d="M28 45 Q32 47 36 45" stroke="#e23b2f" strokeWidth="1.6" fill="none" />
        <path d="M14 36 H20" stroke="#f2c14d" strokeWidth="3" strokeLinecap="round" />
        <path d="M44 36 H50" stroke="#f2c14d" strokeWidth="3" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'fuji',
    name: '富士山',
    color: '#4d7fe0',
    plate: '#e7f2ff',
    render: () => (
      <>
        <Plate fill="#e7f2ff" />
        <circle cx="50" cy="16" r="5" fill="#ffd56a" />
        <path d="M8 52 L32 12 L56 52 Z" fill="#4d7fe0" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M23 30 L32 14 L41 30 L36 27 L32 33 L27 26 Z" fill="#fff" stroke="#d9e6f8" strokeWidth="1" />
        <path d="M8 52 H56" stroke="#2f9a55" strokeWidth="5" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'sakura',
    name: 'さくら',
    color: '#ff7aa8',
    plate: '#ffe8f2',
    render: () => (
      <>
        <Plate fill="#ffe8f2" />
        {[0, 72, 144, 216, 288].map((angle) => (
          <ellipse
            key={angle}
            cx="32"
            cy="16"
            rx="7"
            ry="12"
            fill="#ff7aa8"
            stroke="#d4537c"
            strokeWidth="1.5"
            transform={`rotate(${angle} 32 34)`}
          />
        ))}
        <circle cx="32" cy="34" r="4.2" fill="#ffe27a" stroke="#e2b13a" strokeWidth="1.2" />
      </>
    ),
  },
  {
    id: 'neko',
    name: 'ねこ',
    color: '#f5a04a',
    plate: '#fff1e6',
    render: () => (
      <>
        <Plate fill="#fff1e6" />
        <circle cx="32" cy="36" r="18" fill="#f5a04a" stroke={ink} strokeWidth="2.2" />
        <path d="M16 30 L10 12 L28 24 Z" fill="#f5a04a" stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />
        <path d="M48 30 L54 12 L36 24 Z" fill="#f5a04a" stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />
        <path d="M16 24 L20 16 L26 24" fill="#ffd0b0" />
        <path d="M48 24 L44 16 L38 24" fill="#ffd0b0" />
        <path d="M22 32 Q25 38 23 42" stroke="#c47a32" strokeWidth="2" fill="none" />
        <path d="M42 32 Q39 38 41 42" stroke="#c47a32" strokeWidth="2" fill="none" />
        <ellipse cx="26" cy="36" rx="3" ry="3.5" fill={ink} />
        <ellipse cx="38" cy="36" rx="3" ry="3.5" fill={ink} />
        <path d="M30 42 H34" stroke="#ff8fa8" strokeWidth="2" strokeLinecap="round" />
        <path d="M6 40 H16 M6 45 H14 M48 40 H58 M50 45 H58" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'shiba',
    name: '柴犬',
    color: '#e39a4a',
    plate: '#fff4e8',
    render: () => (
      <>
        <Plate fill="#fff4e8" />
        <path d="M14 32 L18 10 L32 24 Z" fill="#e39a4a" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
        <path d="M50 32 L46 10 L32 24 Z" fill="#e39a4a" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
        <ellipse cx="32" cy="36" rx="18" ry="16" fill="#e39a4a" stroke={ink} strokeWidth="2.2" />
        <ellipse cx="32" cy="44" rx="10" ry="8" fill="#fffdf8" stroke={ink} strokeWidth="1.7" />
        <ellipse cx="32" cy="40" rx="3.3" ry="2.5" fill={ink} />
        <circle cx="25" cy="33" r="2.2" fill={ink} />
        <circle cx="39" cy="33" r="2.2" fill={ink} />
        <path d="M30 46 Q32 52 35 48" fill="#ff8fa3" stroke="#e56b86" strokeWidth="1" />
      </>
    ),
  },
  {
    id: 'chochin',
    name: '提灯',
    color: '#e23b2f',
    plate: '#ffecec',
    render: () => (
      <>
        <Plate fill="#ffecec" />
        <rect x="24" y="7" width="16" height="6" rx="2" fill={ink} />
        <path d="M18 16 H46 L42 48 H22 Z" fill="#e23b2f" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M19 24 H45 M19 32 H45 M20 40 H44" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
        <rect x="26" y="48" width="12" height="5" rx="1.5" fill={ink} />
        <path d="M32 53 V59" stroke="#f2c14d" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="32" cy="60" r="2.2" fill="#f2c14d" />
      </>
    ),
  },
];

export function iconName(type: number): string {
  return ICONS[type]?.name ?? 'タイル';
}

export function iconColor(type: number): string {
  return ICONS[type]?.color ?? '#ffd56a';
}

export function TileGlyph({ type }: { type: number }) {
  const icon = ICONS[type] ?? ICONS[0];
  return (
    <svg viewBox="0 0 64 64" className="glyph" aria-hidden="true">
      {icon.render()}
    </svg>
  );
}

export function DarumaMascot() {
  return (
    <svg viewBox="0 0 160 150" className="mascot" aria-hidden="true">
      <ellipse cx="80" cy="138" rx="46" ry="8" fill="rgba(80,40,20,.15)" />
      <circle cx="80" cy="78" r="52" fill="#e23b2f" stroke={ink} strokeWidth="3" />
      <ellipse cx="80" cy="90" rx="32" ry="26" fill="#fffdf8" stroke={ink} strokeWidth="2.5" />
      <path d="M52 74 Q62 60 74 74" stroke={ink} strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M86 74 Q98 60 108 74" stroke={ink} strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx="66" cy="90" r="5" fill={ink} />
      <circle cx="96" cy="90" r="5.5" fill="none" stroke={ink} strokeWidth="2.4" />
      <path d="M70 104 Q80 112 90 104" stroke="#e23b2f" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M36 84 H50" stroke="#f2c14d" strokeWidth="6" strokeLinecap="round" />
      <path d="M110 84 H124" stroke="#f2c14d" strokeWidth="6" strokeLinecap="round" />
      <path d="M118 36 C128 28 138 36 132 48" stroke="#7ec8e8" strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx="130" cy="52" r="4" fill="#7ec8e8" />
    </svg>
  );
}
