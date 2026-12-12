import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { visibleBoardTiles } from '../game/board-view.ts';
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
  depth,
  thick,
  hinted,
  shaking,
  left,
  top,
  size,
  onPick,
}: {
  tile: Tile;
  blocked: boolean;
  depth: number;
  thick: boolean;
  hinted: boolean;
  shaking: boolean;
  left: number;
  top: number;
  size: number;
  onPick: (id: string) => void;
}) {
  const { lang, t } = useI18n();
  const name = iconName(tile.type, lang);
  const under = depth > 0;
  // A card that was covered and is now free gets a one-off reveal. Cards free from the start do not.
  // The class is dropped when the pop ends so a later shake or shuffle cannot replay it.
  const wasBlocked = useRef(blocked);
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (blocked) setRevealed(false);
    else if (wasBlocked.current) setRevealed(true);
    wasBlocked.current = blocked;
  }, [blocked]);
  const className = [
    'tile',
    blocked ? 'blocked' : 'free',
    revealed ? 'revealed' : '',
    thick ? 'deck' : '',
    under ? 'stack-under' : '',
    hinted ? 'hint' : '',
    shaking ? 'shake' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const nudge = depth * Math.max(3, size * 0.07);
  return (
    <button
      id={`tile-${tile.id}`}
      type="button"
      className={className}
      data-testid="tile"
      data-type={tile.type}
      data-free={blocked ? '0' : '1'}
      data-stack={tile.stack}
      data-depth={depth}
      aria-hidden={under ? true : undefined}
      tabIndex={under ? -1 : 0}
      aria-label={under ? undefined : blocked ? t('tileLocked', { name }) : name}
      style={{ left: left + nudge, top: top + nudge, width: size, height: size, zIndex: tile.z + 1 }}
      onAnimationEnd={(event) => {
        if (event.animationName === 'reveal-pop') setRevealed(false);
      }}
      onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
        if (under) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        onPick(tile.id);
      }}
    >
      <TileGlyph type={tile.type} />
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
  const depthOf = useMemo(() => {
    const ranks = new Map<string, number>();
    for (const stack of BLIND) {
      const pile = visible.filter((tile) => tile.stack === stack).sort((a, b) => b.z - a.z);
      pile.forEach((tile, index) => ranks.set(tile.id, index));
    }
    return ranks;
  }, [visible]);

  const width = bounds.w * unit;
  const height = bounds.h * unit;
  const size = TILE_SIZE * unit;

  return (
    <div className="table-wrap" ref={viewport} data-testid="board">
      <div className="table">
        <div className={`board ${shuffling ? 'shuffling' : ''}`} style={{ width, height }}>
          {visible.map((tile) => {
            const covered = blocked.has(tile.id);
            return (
              <BoardTile
                key={tile.id}
                tile={tile}
                blocked={covered}
                depth={depthOf.get(tile.id) ?? 0}
                thick={BLIND.has(tile.stack) && (depthOf.get(tile.id) ?? 0) === 0 && visible.some((other) => other.stack === tile.stack && other.id !== tile.id)}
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
