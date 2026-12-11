import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { visibleBoardTiles, stackRemaining } from '../game/board-view.ts';
import { TILE_SIZE, isBlocked, type StackId, type Tile } from '../game/logic.ts';
import { TileGlyph, iconName } from '../game/icons.tsx';
import { useI18n } from '../i18n.ts';

type Bounds = { minX: number; minY: number; w: number; h: number };

const BLIND = new Set<StackId>(['left', 'right', 'bottomL', 'bottomR']);

function boundsOf(tiles: readonly Tile[]): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const tile of tiles) {
    minX = Math.min(minX, tile.x);
    minY = Math.min(minY, tile.y);
    maxX = Math.max(maxX, tile.x + TILE_SIZE);
    maxY = Math.max(maxY, tile.y + TILE_SIZE);
  }
  return { minX, minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
}

function blockedIds(tiles: readonly Tile[]): Set<string> {
  const blocked = new Set<string>();
  for (const tile of tiles) {
    if (!tile.removed && isBlocked(tile, tiles)) blocked.add(tile.id);
  }
  return blocked;
}

const BoardTile = memo(function BoardTile({
  tile,
  blocked,
  badge,
  hinted,
  shaking,
  left,
  top,
  size,
  onPick,
}: {
  tile: Tile;
  blocked: boolean;
  badge: number;
  hinted: boolean;
  shaking: boolean;
  left: number;
  top: number;
  size: number;
  onPick: (id: string) => void;
}) {
  const { lang, t } = useI18n();
  const name = iconName(tile.type, lang);
  const className = [
    'tile',
    blocked ? 'blocked' : 'free',
    badge > 1 ? 'deck' : '',
    hinted ? 'hint' : '',
    shaking ? 'shake' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button
      id={`tile-${tile.id}`}
      type="button"
      className={className}
      data-testid="tile"
      data-type={tile.type}
      data-free={blocked ? '0' : '1'}
      data-stack={tile.stack}
      aria-label={blocked ? t('tileLocked', { name }) : name}
      style={{ left, top, width: size, height: size, zIndex: tile.z + 1 }}
      onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        onPick(tile.id);
      }}
    >
      <TileGlyph type={tile.type} />
      {badge > 1 ? <span className="stack-badge">{badge}</span> : null}
    </button>
  );
});

export function Board({
  tiles,
  shuffling,
  hint,
  shakeId,
  onPick,
}: {
  tiles: readonly Tile[];
  shuffling: boolean;
  hint: boolean;
  shakeId: string | null;
  onPick: (id: string) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const stablePick = useCallback((id: string) => {
    onPickRef.current(id);
  }, []);
  const bounds = useMemo(() => boundsOf(tiles), [tiles]);
  const [unit, setUnit] = useState(20);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const measure = () => {
      const next = Math.min(element.clientWidth / bounds.w, element.clientHeight / bounds.h);
      if (next > 0) setUnit(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [bounds.w, bounds.h]);

  const blocked = useMemo(() => blockedIds(tiles), [tiles]);
  const visible = useMemo(() => visibleBoardTiles(tiles), [tiles]);
  const badges = useMemo(() => {
    const counts = new Map<StackId, number>();
    for (const stack of BLIND) counts.set(stack, stackRemaining(tiles, stack));
    return counts;
  }, [tiles]);

  const width = bounds.w * unit;
  const height = bounds.h * unit;
  const size = TILE_SIZE * unit;

  return (
    <div className="table-wrap" ref={viewport} data-testid="board">
      <div className="table">
        <div className={`board ${shuffling ? 'shuffling' : ''}`} style={{ width, height }}>
          {visible.map((tile) => {
            const covered = blocked.has(tile.id);
            const count = BLIND.has(tile.stack) ? (badges.get(tile.stack) ?? 0) : 0;
            const isTop = count > 1 && !covered;
            return (
              <BoardTile
                key={tile.id}
                tile={tile}
                blocked={covered}
                badge={isTop ? count : 0}
                hinted={hint && !covered && tile.type === 0}
                shaking={shakeId === tile.id}
                left={(tile.x - bounds.minX) * unit}
                top={(tile.y - bounds.minY) * unit}
                size={size}
                onPick={stablePick}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
