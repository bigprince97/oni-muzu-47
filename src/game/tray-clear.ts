import type { TrayItem } from './logic.ts';

/** How long the matched trio sits still so the three faces can be read. */
export const CLEAR_HOLD_MS = 120;
/** Pop, flash, then shrink away after the hold. */
export const CLEAR_FADE_MS = 260;
export const CLEAR_TOTAL_MS = CLEAR_HOLD_MS + CLEAR_FADE_MS;

export type TrayGhost = {
  uid: string;
  type: number;
  slot: number;
  startedAt: number;
  /** Fixed CSS delay so a later render does not restart the clear animation. */
  delayMs?: number;
  /** Horizontal thud in px. Omitted when reduced motion is on. */
  shakePx?: number;
};

export function isGhostVisible(ghost: TrayGhost, now: number): boolean {
  return now - ghost.startedAt < CLEAR_TOTAL_MS;
}

export function visibleGhosts(ghosts: readonly TrayGhost[], now: number): TrayGhost[] {
  return ghosts.filter((ghost) => isGhostVisible(ghost, now));
}

/**
 * Place tray tiles into the 7 slots.
 * Ghosts keep the slots they cleared from until they finish, so survivors do not slide onto them.
 * A new tile picked during the clear uses a free slot. If the row is full, the oldest ghost
 * gives up its cell and floats above it instead of covering the new tile.
 * Once every ghost is gone, tiles pack to the left.
 */
export function arrangeTray(
  items: readonly TrayItem[],
  ghosts: readonly TrayGhost[],
  now: number,
  previous: ReadonlyMap<string, number>,
): { slotOf: Map<string, number>; reserved: Set<number>; raised: Set<string> } {
  const active = visibleGhosts(ghosts, now);
  const reserved = new Set(active.map((ghost) => ghost.slot));
  const raised = new Set<string>();
  const release = (list: readonly TrayGhost[]) => {
    for (const ghost of list) {
      if (items.length <= 7 - reserved.size) return;
      if (!reserved.has(ghost.slot)) continue;
      reserved.delete(ghost.slot);
      raised.add(ghost.uid);
    }
  };
  const byAge = (list: readonly TrayGhost[]) => [...list].sort((a, b) => a.startedAt - b.startedAt || a.slot - b.slot);
  release(byAge(active.filter((ghost) => now - ghost.startedAt >= CLEAR_HOLD_MS)));
  release(byAge(active.filter((ghost) => !raised.has(ghost.uid))));

  const slotOf = new Map<string, number>();
  if (reserved.size === 0) {
    items.forEach((item, index) => slotOf.set(item.uid, index));
    return { slotOf, reserved, raised };
  }

  const used = new Set(reserved);
  for (const item of items) {
    const slot = previous.get(item.uid);
    if (slot == null || slot < 0 || slot > 6 || used.has(slot)) continue;
    slotOf.set(item.uid, slot);
    used.add(slot);
  }
  let cursor = 0;
  for (const item of items) {
    if (slotOf.has(item.uid)) continue;
    while (cursor < 7 && used.has(cursor)) cursor += 1;
    const slot = Math.min(cursor, 6);
    slotOf.set(item.uid, slot);
    used.add(slot);
    cursor = slot + 1;
  }
  return { slotOf, reserved, raised };
}

/** Slots the matched tiles occupy in the pre-clear row, including tiles picked during an older clear. */
export function ghostsForMatch(
  presentation: readonly TrayItem[],
  matched: readonly TrayItem[],
  existing: readonly TrayGhost[],
  previous: ReadonlyMap<string, number>,
  now: number,
): TrayGhost[] {
  const placed = arrangeTray(presentation, existing, now, previous);
  return matched.map((item) => ({
    uid: item.uid,
    type: item.type,
    slot: placed.slotOf.get(item.uid) ?? presentation.findIndex((entry) => entry.uid === item.uid),
    startedAt: now,
  }));
}
