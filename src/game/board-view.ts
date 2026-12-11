import type { StackId, Tile } from './logic.ts';

const BLIND_STACKS = new Set<StackId>(['left', 'right', 'bottomL', 'bottomR']);

/** Top cards of a blind pile kept in the DOM: the playable face, plus two offset edges for thickness. */
export const BLIND_STACK_DOM_DEPTH = 3;

/**
 * Tiles actually mounted on the board.
 * Blind stacks only keep their top three remaining cards. The rest stay in game state.
 */
export function visibleBoardTiles(tiles: readonly Tile[]): Tile[] {
  const byStack = new Map<StackId, Tile[]>();
  const visible: Tile[] = [];
  for (const tile of tiles) {
    if (tile.removed) continue;
    if (!BLIND_STACKS.has(tile.stack)) {
      visible.push(tile);
      continue;
    }
    const pile = byStack.get(tile.stack);
    if (pile) pile.push(tile);
    else byStack.set(tile.stack, [tile]);
  }
  for (const pile of byStack.values()) {
    pile.sort((a, b) => b.z - a.z);
    visible.push(...pile.slice(0, BLIND_STACK_DOM_DEPTH));
  }
  visible.sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
  return visible;
}

export function stackRemaining(tiles: readonly Tile[], stack: StackId): number {
  let count = 0;
  for (const tile of tiles) {
    if (!tile.removed && tile.stack === stack) count += 1;
  }
  return count;
}
