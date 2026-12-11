import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { TILE_SIZE, isBlocked, type Tile } from '../game/logic.ts';
import { TileGlyph, iconName } from '../game/icons.tsx';

type Bounds = { minX: number; minY: number; w: number; h: number };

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

function primaryPointer(event: PointerEvent<HTMLButtonElement>): boolean {
  return event.pointerType !== 'mouse' || event.button === 0;
}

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

  const ordered = useMemo(
    () => tiles.filter((tile) => !tile.removed).sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x),
    [tiles],
  );
  const piles = useMemo(() => {
    const counts = new Map<string, number>();
    const tops = new Map<string, Tile>();
    for (const tile of tiles) {
      if (tile.removed || tile.stack === 'center') continue;
      counts.set(tile.stack, (counts.get(tile.stack) ?? 0) + 1);
      const top = tops.get(tile.stack);
      if (!top || tile.z > top.z) tops.set(tile.stack, tile);
    }
    return { counts, tops };
  }, [tiles]);

  const width = bounds.w * unit;
  const height = bounds.h * unit;

  return (
    <div className="table-wrap" ref={viewport} data-testid="board">
      <div className="table">
        <div className={`board ${shuffling ? 'shuffling' : ''}`} style={{ width, height }}>
          {ordered.map((tile) => {
            const blocked = isBlocked(tile, tiles);
            const count = piles.counts.get(tile.stack) ?? 0;
            const showBadge = piles.tops.get(tile.stack)?.id === tile.id && count > 1;
            const className = [
              'tile',
              blocked ? 'blocked' : 'free',
              showBadge ? 'deck' : '',
              hint && !blocked && tile.type === 0 ? 'hint' : '',
              shakeId === tile.id ? 'shake' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={tile.id}
                id={`tile-${tile.id}`}
                type="button"
                className={className}
                data-testid="tile"
                data-type={tile.type}
                data-free={blocked ? '0' : '1'}
                data-stack={tile.stack}
                aria-label={`${iconName(tile.type)}${blocked ? '、まだ取れない' : ''}`}
                style={{
                  left: (tile.x - bounds.minX) * unit,
                  top: (tile.y - bounds.minY) * unit,
                  width: TILE_SIZE * unit,
                  height: TILE_SIZE * unit,
                  zIndex: tile.z + 1,
                }}
                onPointerDown={(event) => {
                  if (!primaryPointer(event)) return;
                  onPick(tile.id);
                }}
              >
                <TileGlyph type={tile.type} />
                {showBadge ? <span className="stack-badge">{count}</span> : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
