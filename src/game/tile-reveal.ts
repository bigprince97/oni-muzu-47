/** Fade the cover, pop the tile, and fade its playable shadow. Paint only — taps are not delayed. */
export const REVEAL_MS = 220;

export type RevealTile = { id: string; removed: boolean };

/**
 * Tiles that were covered and are now playable.
 * A null previous set is the first board (load, resume, or a fresh mount) and reveals nothing.
 * Removed tiles are not revealed: they left the board instead of becoming playable.
 */
export function newlyPlayableIds(
  previousBlocked: ReadonlySet<string> | null,
  nextBlocked: ReadonlySet<string>,
  tiles: readonly RevealTile[],
): string[] {
  if (previousBlocked == null) return [];
  const alive = new Set<string>();
  for (const tile of tiles) {
    if (!tile.removed) alive.add(tile.id);
  }
  const ids: string[] = [];
  for (const id of previousBlocked) {
    if (!nextBlocked.has(id) && alive.has(id)) ids.push(id);
  }
  return ids;
}
