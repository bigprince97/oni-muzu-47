import type { TrayItem } from './logic.ts';
import { arrangeTray, type TrayGhost } from './tray-clear.ts';

/** Board-to-tray flight. Short enough that the tap still feels instant. */
export const FLY_MS = 200;

export type FlyRect = { left: number; top: number; width: number; height: number };

export type TileFly = {
  id: string;
  uid: string;
  type: number;
  from: FlyRect;
  /** Tray slot to land in. Null when the card is flying to the holding row. */
  slot: number | null;
  holdId: string | null;
  startedAt: number;
};

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function visibleFlies(flies: readonly TileFly[], now: number): TileFly[] {
  return flies.filter((fly) => now - fly.startedAt < FLY_MS);
}

/** Where the new card sits after it joins its pair and neighbors shift right. */
export function destinationSlot(
  presentation: readonly TrayItem[],
  uid: string,
  ghosts: readonly TrayGhost[],
  previous: ReadonlyMap<string, number>,
  now: number,
): number {
  const placed = arrangeTray(presentation, ghosts, now, previous);
  const slot = placed.slotOf.get(uid);
  if (slot != null) return slot;
  const index = presentation.findIndex((item) => item.uid === uid);
  return index >= 0 ? index : 0;
}

export function clearDelayForFly(flying: boolean): number {
  return flying ? FLY_MS : 0;
}
