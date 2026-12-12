import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { visibleBoardTiles } from '../game/board-view.ts';
import { TILE_SIZE, isBlocked, type StackId, type Tile } from '../game/logic.ts';
import { TileGlyph, iconName } from '../game/icons.tsx';
import { prefersReducedMotion } from '../game/tile-fly.ts';
import { REVEAL_MS, newlyPlayableIds } from '../game/tile-reveal.ts';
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
  revealing,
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
  revealing: boolean;
  left: number;
  top: number;
  size: number;
  onPick: (id: string) => void;
}) {
  const { lang, t } = useI18n();
  const name = iconName(tile.type, lang);
  const under = depth > 0;
  const className = [
    'tile',
    blocked ? 'blocked' : 'free',
    thick ? 'deck' : '',
    under ? 'stack-under' : '',
    hinted ? 'hint' : '',
    shaking ? 'shake' : '',
    revealing ? 'reveal' : '',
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
      data-reveal={revealing ? '1' : '0'}
      data-stack={tile.stack}
      data-depth={depth}
      aria-hidden={under ? true : undefined}
      tabIndex={under ? -1 : 0}
      aria-label={under ? undefined : blocked ? t('tileLocked', { name }) : name}
      style={{ left: left + nudge, top: top + nudge, width: size, height: size, zIndex: tile.z + 1 }}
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
  const blockedKey = useMemo(() => [...blocked].sort().join('\n'), [blocked]);
  const [motion, setMotion] = useState<{ primed: boolean; blockedKey: string; revealing: ReadonlySet<string> }>({
    primed: false,
    blockedKey: '',
    revealing: new Set(),
  });
  let revealing = motion.revealing;
  if (!motion.primed || motion.blockedKey !== blockedKey) {
    const previous = motion.primed ? new Set(motion.blockedKey.split('\n').filter((id) => id.length > 0)) : null;
    const fresh = prefersReducedMotion() ? [] : newlyPlayableIds(previous, blocked, tiles);
    const next = new Set<string>();
    for (const id of motion.revealing) {
      const tile = tiles.find((entry) => entry.id === id);
      if (tile && !tile.removed && !blocked.has(id)) next.add(id);
    }
    for (const id of fresh) next.add(id);
    revealing = next;
    setMotion({ primed: true, blockedKey, revealing: next });
  }
  const revealTimers = useRef(new Map<string, number>());
  useEffect(() => {
    const timers = revealTimers.current;
    for (const [id, timer] of timers) {
      if (!revealing.has(id)) {
        window.clearTimeout(timer);
        timers.delete(id);
      }
    }
    for (const id of revealing) {
      if (timers.has(id)) continue;
      const timer = window.setTimeout(() => {
        timers.delete(id);
        setMotion((current) => {
          if (!current.revealing.has(id)) return current;
          const next = new Set(current.revealing);
          next.delete(id);
          return { ...current, revealing: next };
        });
      }, REVEAL_MS);
      timers.set(id, timer);
    }
  }, [revealing]);
  useEffect(() => {
    const timers = revealTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);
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
        <div
          className={`board ${shuffling ? 'shuffling' : ''}`}
          style={{ width, height, ['--reveal-ms' as string]: `${REVEAL_MS}ms` }}
        >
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
                revealing={revealing.has(tile.id)}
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
